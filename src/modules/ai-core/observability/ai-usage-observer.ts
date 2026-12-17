import {
  getActiveAiUsageContext,
  runWithAiUsageContext,
} from '@/modules/analytics/ai-usage-tracker';
import type { AiRequestContext } from '@/modules/ai-core/context/request-context';
import { AiCoreError } from '@/modules/ai-core/errors/ai-core-errors';

/**
 * Integra o AI Core Gateway com a observabilidade homologada da Etapa 8.1:
 * - Preserva o único AsyncLocalStorage existente (`ai-usage-tracker.ts`).
 * - Bloqueia reutilização de contexto incompatível (identidade ou escopo produto/projeto divergentes).
 * - Evita criação de contexto duplicado quando a rota já iniciou `runWithAiUsageContext`.
 * - Nunca emite eventos manualmente (evita duplicação com o observer registado em `groq-client.ts`).
 */
export async function runWithinObservedAiContext<T>(
  context: AiRequestContext,
  fn: () => Promise<T>
): Promise<T> {
  const active = getActiveAiUsageContext();

  if (active) {
    if (active.userId !== context.identity.userId) {
      throw new AiCoreError({
        code: 'AUTHORIZATION_ERROR',
        internalDiagnostics: 'CONTEXT_IDENTITY_MISMATCH: Contexto 8.1 ativo pertence a outro utilizador.',
        requestId: context.requestId,
      });
    }

    if (
      (context.productId && active.productId && active.productId !== context.productId) ||
      (context.projectId && active.projectId && active.projectId !== context.projectId)
    ) {
      throw new AiCoreError({
        code: 'AUTHORIZATION_ERROR',
        internalDiagnostics: 'CONTEXT_SCOPE_MISMATCH: Contexto 8.1 ativo possui productId/projectId incompatível.',
        requestId: context.requestId,
      });
    }

    // Reutiliza o contexto ativo compatível sem duplicar AsyncLocalStorage nem créditos
    return fn();
  }

  if (!context.supabaseClient) {
    return fn();
  }

  return runWithAiUsageContext(
    {
      client: context.supabaseClient,
      userId: context.identity.userId,
      productId: context.productId,
      projectId: context.projectId,
      operationType: 'CHAT_COMPLETION',
      creditsConsumed: context.creditsConsumed ?? 0,
      referenceCurrency: context.referenceCurrency || 'AOA',
      metadata: {
        ...context.metadata,
        gatewayRequestId: context.requestId,
        module: context.module,
        operation: context.operation,
      },
    },
    fn
  );
}
