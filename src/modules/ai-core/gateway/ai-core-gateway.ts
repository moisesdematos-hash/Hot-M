import type { SupabaseClient } from '@supabase/supabase-js';
import type { ReferenceCurrency } from '@/modules/analytics/product-economics-service';
import {
  createAiRequestContext,
  type TrustedAuthIdentity,
} from '@/modules/ai-core/context/request-context';
import {
  validateAiGatewayRequest,
  type AiGatewayRequest,
} from '@/modules/ai-core/validation/request-validator';
import {
  evaluateAiPolicy,
  type AiPolicyDecision,
} from '@/modules/ai-core/policies/ai-policy-engine';
import { runWithinObservedAiContext } from '@/modules/ai-core/observability/ai-usage-observer';
import { executeViaExistingProvider } from '@/modules/ai-core/execution/ai-execution-manager';
import { AiCoreError, normalizeAiError } from '@/modules/ai-core/errors/ai-core-errors';
import type { AiProviderId, AiUsageMetrics } from '@/modules/ai-core/providers/provider-contract';

export interface AiGatewayExecutionOptions {
  identity: TrustedAuthIdentity;
  requestId?: string;
  supabaseClient?: SupabaseClient;
  creditsConsumed?: number;
  referenceCurrency?: ReferenceCurrency;
}

export interface AiGatewayResponse {
  requestId: string;
  module: string;
  operation: string;
  content: string;
  modelUsed: string;
  providerUsed: AiProviderId;
  usage?: AiUsageMetrics;
  latencyMs: number;
  policyDecision: AiPolicyDecision;
}

/**
 * Ponto único de entrada do AI Core Gateway (Etapa 8.2 / Momento 2).
 * Fluxo: Validação → Identidade & Contexto Confiável → Política → Observabilidade 8.1 → Execução → Resposta Tipada.
 */
export class AiCoreGateway {
  static async execute(
    rawRequest: AiGatewayRequest | unknown,
    options: AiGatewayExecutionOptions
  ): Promise<AiGatewayResponse> {
    const tentativeRequestId = options?.requestId;

    try {
      // 1. Validação estrutural e de segurança do pedido
      const validatedRequest = validateAiGatewayRequest(rawRequest, tentativeRequestId);

      // 2. Construção do contexto com identidade selada (rejeita objetos planos não confiáveis)
      const context = createAiRequestContext({
        requestId: tentativeRequestId,
        identity: options?.identity,
        module: validatedRequest.module,
        operation: validatedRequest.operation,
        productId: validatedRequest.productId ?? null,
        projectId: validatedRequest.projectId ?? null,
        metadata: validatedRequest.metadata,
        supabaseClient: options?.supabaseClient,
        creditsConsumed: options?.creditsConsumed,
        referenceCurrency: options?.referenceCurrency,
      });

      // 3. Avaliação explícita de políticas e RBAC
      const policyDecision = evaluateAiPolicy(validatedRequest, context);
      if (!policyDecision.allowed) {
        throw new AiCoreError({
          code: policyDecision.denialCode || 'POLICY_VIOLATION',
          internalDiagnostics: policyDecision.reason,
          requestId: context.requestId,
        });
      }

      // 4. Execução dentro da cadeia única de observabilidade da Etapa 8.1
      const providerResult = await runWithinObservedAiContext(context, () =>
        executeViaExistingProvider(
          {
            messages: validatedRequest.messages,
            temperature: validatedRequest.temperature,
            maxTokens: policyDecision.appliedLimits?.maxTokens ?? validatedRequest.maxTokens,
            jsonMode: validatedRequest.jsonMode,
            preferredModel: validatedRequest.preferredModel,
            timeoutMs: policyDecision.appliedLimits?.timeoutMs ?? validatedRequest.timeoutMs,
            preferLongFormCloud: validatedRequest.preferLongFormCloud,
            signal: validatedRequest.signal,
          },
          context.requestId
        )
      );

      return {
        requestId: context.requestId,
        module: context.module,
        operation: context.operation,
        content: providerResult.content,
        modelUsed: providerResult.modelUsed,
        providerUsed: providerResult.providerUsed,
        usage: providerResult.usage,
        latencyMs: providerResult.latencyMs,
        policyDecision,
      };
    } catch (err: unknown) {
      throw normalizeAiError(err, tentativeRequestId);
    }
  }
}
