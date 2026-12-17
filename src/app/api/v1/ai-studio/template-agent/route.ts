import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import {
  AiCoreError,
  AiCoreGateway,
  createTrustedAuthIdentity,
  normalizeAiError,
  type TrustedAuthIdentity,
} from '@/modules/ai-core';
import type { GroqChatOptions } from '@/core/ai/groq-client';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AiCreditsService } from '@/modules/ai-studio/ai-credits-service';
import {
  TemplateAgentBuilderService,
  type SellableTemplateFormat,
} from '@/modules/ai-studio/template-agent-builder';

export const maxDuration = 60;

const TEMPLATE_AGENT_ALLOWED_ROLES = new Set(['CREATOR', 'ADMIN', 'SUPER_ADMIN']);
const IDEMPOTENCY_KEY_REGEX = /^[A-Za-z0-9._:-]{8,160}$/;

const optionalUuidSchema = z.preprocess(
  (v) => (v === '' ? null : v),
  z.string().uuid().nullable().optional()
);

const builderSchema = z.object({
  kind: z.enum(['TEMPLATE', 'AI_AGENT']),
  title: z.string().trim().min(2, 'Nome obrigatório').max(180),
  niche: z.string().trim().min(2, 'Nicho obrigatório').max(180),
  format: z
    .enum(['NOTION_WORKSPACE', 'SPREADSHEET_CSV', 'LANDING_PAGE_HTML', 'OPERATIONAL_KIT'])
    .optional()
    .default('NOTION_WORKSPACE'),
  channel: z.string().max(120).optional(),
  targetAudience: z.string().max(240).optional(),
  language: z.enum(['pt-AO', 'pt-PT', 'en', 'fr', 'es']).optional().default('pt-AO'),
  productId: optionalUuidSchema,
  projectId: optionalUuidSchema,
  studioProjectId: optionalUuidSchema,
});

function buildGatewayExecutor(params: {
  identity: TrustedAuthIdentity;
  db: SupabaseClient;
  productId: string | null;
  projectId: string | null;
  kind: 'TEMPLATE' | 'AI_AGENT';
  title: string;
  creditsConsumed: number;
  executionState: { failureCode: string | null; dispatched: boolean };
}) {
  return async (llmOpts: GroqChatOptions): Promise<{ content: string } | null> => {
    params.executionState.dispatched = true;
    try {
      const gatewayResult = await AiCoreGateway.execute(
        {
          module: 'ai-studio',
          operation: 'TEMPLATE_GENERATION',
          messages: llmOpts.messages,
          temperature: llmOpts.temperature,
          maxTokens: llmOpts.maxTokens,
          jsonMode: llmOpts.jsonMode,
          productId: params.productId,
          projectId: params.projectId,
          metadata: {
            route: 'template-agent',
            kind: params.kind,
            title: params.title,
          },
        },
        {
          identity: params.identity,
          supabaseClient: params.db,
          creditsConsumed: params.creditsConsumed,
        }
      );
      return { content: gatewayResult.content };
    } catch (gatewayErr: unknown) {
      const normalized = normalizeAiError(gatewayErr);
      params.executionState.failureCode = normalized.code;
      if (normalized.code === 'PROVIDER_UNAVAILABLE' || normalized.code === 'PROVIDER_TIMEOUT') {
        return null;
      }
      throw normalized;
    }
  };
}

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const [{ data: authData }, session] = await Promise.all([
      supabase.auth.getUser(),
      new AuthService(supabase).getCurrentSession(),
    ]);

    const authenticatedUserId = authData?.user?.id ?? null;
    if (!authenticatedUserId || !session || session.id !== authenticatedUserId) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const identity = createTrustedAuthIdentity({
      userId: authenticatedUserId,
      roles: session.roles,
      authSource: 'SUPABASE_AUTH',
    });

    const isAllowedRole = identity.roles.some((r) => TEMPLATE_AGENT_ALLOWED_ROLES.has(r));
    if (!isAllowedRole) {
      return NextResponse.json(
        {
          error: 'Acesso negado. Apenas criadores ou administradores podem gerar templates ou agentes IA.',
          code: 'AUTHORIZATION_ERROR',
        },
        { status: 403 }
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: 'Corpo JSON inválido para gerar ativo.', code: 'VALIDATION_ERROR' },
        { status: 400 }
      );
    }

    const parsed = builderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dados inválidos para gerar ativo', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const db = getAdminOrFallbackClient(supabase);
    const isAdmin = identity.roles.some((r) => r === 'ADMIN' || r === 'SUPER_ADMIN');
    const resolvedProductId = parsed.data.productId ?? null;
    const resolvedProjectId = parsed.data.projectId ?? parsed.data.studioProjectId ?? null;

    if (resolvedProductId && !isAdmin) {
      const { data: prod, error: prodErr } = await db
        .from('products')
        .select('id, creator_id')
        .eq('id', resolvedProductId)
        .maybeSingle();

      if (prodErr || !prod || prod.creator_id !== authenticatedUserId) {
        return NextResponse.json(
          { error: 'Acesso negado ao produto especificado.', code: 'AUTHORIZATION_ERROR' },
          { status: 403 }
        );
      }
    }

    if (resolvedProjectId && !isAdmin) {
      const { data: proj, error: projErr } = await db
        .from('ai_studio_projects')
        .select('id, user_id')
        .eq('id', resolvedProjectId)
        .maybeSingle();

      if (projErr || !proj || proj.user_id !== authenticatedUserId) {
        return NextResponse.json(
          { error: 'Acesso negado ao projecto do AI Studio especificado.', code: 'AUTHORIZATION_ERROR' },
          { status: 403 }
        );
      }
    }

    const rawHeaderKey = request.headers.get('x-idempotency-key');
    const trimmedHeaderKey = typeof rawHeaderKey === 'string' ? rawHeaderKey.trim() : '';
    if (
      rawHeaderKey !== null &&
      (!trimmedHeaderKey ||
        trimmedHeaderKey.toLowerCase().startsWith('ephemeral:') ||
        !IDEMPOTENCY_KEY_REGEX.test(trimmedHeaderKey))
    ) {
      return NextResponse.json(
        { error: 'Cabeçalho X-Idempotency-Key inválido (8 a 160 caracteres).', code: 'VALIDATION_ERROR' },
        { status: 400 }
      );
    }

    const idempotencyKey = trimmedHeaderKey || `tmpl_${randomUUID()}`;
    const requestHash = AiCreditsService.computeRequestHash({
      op: 'TEMPLATE_AGENT_V1',
      userId: authenticatedUserId,
      kind: parsed.data.kind,
      title: parsed.data.title,
      niche: parsed.data.niche,
      format: parsed.data.format,
      channel: parsed.data.channel ?? null,
      targetAudience: parsed.data.targetAudience ?? null,
      language: parsed.data.language,
      productId: resolvedProductId,
      projectId: resolvedProjectId,
    });

    const creditCheck = await AiCreditsService.consumeCredits({
      supabase: db,
      userId: authenticatedUserId,
      roles: [...identity.roles],
      operation: 'MARKETING_360', // 5 credits (unlimited for Admin)
      idempotencyKey,
      requestHash,
      productId: resolvedProductId,
      projectId: resolvedProjectId,
      metadata: {
        builderKind: parsed.data.kind,
        title: parsed.data.title,
        productId: resolvedProductId ?? undefined,
        projectId: resolvedProjectId ?? undefined,
      },
    });

    if (creditCheck.outcome === 'IDEMPOTENCY_CONFLICT') {
      return NextResponse.json(
        {
          error: 'Chave de idempotência já utilizada para um pedido diferente.',
          code: 'IDEMPOTENCY_CONFLICT',
        },
        { status: 409, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    if (
      creditCheck.executionAction === 'RETURN_CACHED_RESULT' &&
      creditCheck.resultPayload &&
      typeof creditCheck.resultPayload === 'object'
    ) {
      return NextResponse.json(
        {
          success: true,
          cachedReplay: true,
          remainingCredits: creditCheck.remainingCredits,
          ...(creditCheck.resultPayload as Record<string, unknown>),
        },
        { status: 200, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    if (
      creditCheck.executionAction === 'IN_PROGRESS_WAIT' ||
      creditCheck.executionAction === 'REQUIRE_RECONCILIATION' ||
      creditCheck.executionAction === 'BLOCKED_DEBITED' ||
      creditCheck.executionAction === 'BLOCKED_FAILED' ||
      creditCheck.executionAction === 'REJECTED_COMPENSATED'
    ) {
      return NextResponse.json(
        {
          error: creditCheck.error || 'Operação de geração já existe num estado não reexecutável.',
          code: creditCheck.executionAction,
          operationStatus: creditCheck.operationStatus ?? null,
          remainingCredits: creditCheck.remainingCredits,
        },
        { status: 409, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    if (!creditCheck.allowed) {
      if (creditCheck.outcome === 'INSUFFICIENT_CREDITS') {
        return NextResponse.json(
          {
            error: creditCheck.error || 'Créditos IA insuficientes',
            remainingCredits: creditCheck.remainingCredits,
          },
          { status: 402, headers: { 'Cache-Control': 'no-store' } }
        );
      }
      return NextResponse.json(
        {
          error: creditCheck.error || 'Não foi possível validar créditos IA neste momento.',
          code: creditCheck.outcome,
        },
        { status: 500, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const operationId = creditCheck.operationId ?? null;
    const isBillable = !creditCheck.isUnlimited && Boolean(operationId);

    if (isBillable && operationId) {
      await AiCreditsService.transitionOperationState({
        supabase: db,
        operationId,
        userId: authenticatedUserId,
        nextStatus: 'PROCESSING',
      });
    }

    const executionState = { failureCode: null as string | null, dispatched: false };
    const executeLlm = buildGatewayExecutor({
      identity,
      db,
      productId: resolvedProductId,
      projectId: resolvedProjectId,
      kind: parsed.data.kind,
      title: parsed.data.title,
      creditsConsumed: creditCheck.cost ?? 0,
      executionState,
    });

    let asset:
      | Awaited<ReturnType<typeof TemplateAgentBuilderService.generateSellableTemplate>>
      | Awaited<ReturnType<typeof TemplateAgentBuilderService.generateSellableAgentBlueprint>>;

    try {
      if (parsed.data.kind === 'TEMPLATE') {
        asset = await TemplateAgentBuilderService.generateSellableTemplate({
          title: parsed.data.title,
          niche: parsed.data.niche,
          format: parsed.data.format as SellableTemplateFormat,
          targetAudience: parsed.data.targetAudience,
          language: parsed.data.language,
          executeLlm,
        });
      } else {
        asset = await TemplateAgentBuilderService.generateSellableAgentBlueprint({
          agentName: parsed.data.title,
          niche: parsed.data.niche,
          channel: parsed.data.channel,
          targetAudience: parsed.data.targetAudience,
          language: parsed.data.language,
          executeLlm,
        });
      }
    } catch (execErr: unknown) {
      const normalized = execErr instanceof AiCoreError ? execErr : normalizeAiError(execErr);
      if (isBillable && operationId) {
        const classification = AiCreditsService.classifyExecutionFailure({
          errorCode: normalized.code,
          dispatchedToProvider: executionState.dispatched,
        });
        if (classification === 'DEFINITIVE_FAILED') {
          await AiCreditsService.transitionOperationState({
            supabase: db,
            operationId,
            userId: authenticatedUserId,
            nextStatus: 'FAILED',
            errorCode: normalized.code,
          });
          await AiCreditsService.compensateCredits({
            supabase: db,
            userId: authenticatedUserId,
            operation: 'MARKETING_360',
            idempotencyKey,
            reason: `EXECUTION_FAILED:${normalized.code}`,
          });
        } else {
          await AiCreditsService.transitionOperationState({
            supabase: db,
            operationId,
            userId: authenticatedUserId,
            nextStatus: 'UNKNOWN',
            errorCode: normalized.code,
          });
        }
      }
      throw normalized;
    }

    let finalRemainingCredits = creditCheck.remainingCredits;
    let creditsCompensated = false;

    if (isBillable && operationId) {
      if (asset.generatedBy === 'GROQ_AI') {
        await AiCreditsService.transitionOperationState({
          supabase: db,
          operationId,
          userId: authenticatedUserId,
          nextStatus: 'SUCCEEDED',
          resultPayload: { asset } as unknown as Record<string, unknown>,
        });
      } else if (executionState.failureCode === 'PROVIDER_TIMEOUT') {
        // Timeout -> UNKNOWN (NUNCA compensar automaticamente!)
        await AiCreditsService.transitionOperationState({
          supabase: db,
          operationId,
          userId: authenticatedUserId,
          nextStatus: 'UNKNOWN',
          errorCode: 'PROVIDER_TIMEOUT',
        });
      } else {
        // Fallback determinístico por PROVIDER_UNAVAILABLE ou JSON inválido -> FAILED + compensação atómica
        const failCode = executionState.failureCode || 'TEMPLATE_AGENT_FALLBACK_NO_AI_DELIVERY';
        await AiCreditsService.transitionOperationState({
          supabase: db,
          operationId,
          userId: authenticatedUserId,
          nextStatus: 'FAILED',
          errorCode: failCode,
        });
        const comp = await AiCreditsService.compensateCredits({
          supabase: db,
          userId: authenticatedUserId,
          operation: 'MARKETING_360',
          idempotencyKey,
          reason: `FALLBACK_COMPENSATION:${failCode}`,
        });
        if (comp.compensated || comp.alreadyCompensated) {
          creditsCompensated = true;
          if (typeof comp.remainingCredits === 'number') {
            finalRemainingCredits = comp.remainingCredits;
          }
        }
      }
    }

    return NextResponse.json(
      {
        success: true,
        asset,
        remainingCredits: finalRemainingCredits,
        creditsCompensated,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err: unknown) {
    const normalized = err instanceof AiCoreError ? err : normalizeAiError(err);
    const publicErr = normalized.toPublicError();
    const status =
      normalized.code === 'AUTHENTICATION_ERROR'
        ? 401
        : normalized.code === 'AUTHORIZATION_ERROR'
        ? 403
        : normalized.code === 'VALIDATION_ERROR' || normalized.code === 'POLICY_VIOLATION'
        ? 400
        : 500;
    return NextResponse.json({ error: publicErr.message, code: publicErr.code }, { status });
  }
}
