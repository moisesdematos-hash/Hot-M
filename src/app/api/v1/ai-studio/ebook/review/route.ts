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
import {
  MarketPresetEnum,
  WhiteboardService,
} from '@/modules/ai-studio/whiteboard-service';
import { AiCreditsService } from '@/modules/ai-studio/ai-credits-service';

export const maxDuration = 60;

const EBOOK_REVIEW_ALLOWED_ROLES = new Set(['CREATOR', 'ADMIN', 'SUPER_ADMIN']);
const IDEMPOTENCY_KEY_REGEX = /^[A-Za-z0-9._:-]{8,160}$/;

const optionalUuidSchema = z.preprocess(
  (v) => (v === '' ? null : v),
  z.string().uuid().nullable().optional()
);

const reviewSchema = z.object({
  bookTitle: z.string().trim().min(2).max(200),
  chapterTitle: z.string().trim().min(2).max(240),
  content: z.string().min(50).max(50000),
  language: z.enum(['pt-AO', 'pt-PT', 'en', 'fr', 'es']).optional().default('pt-AO'),
  marketPreset: MarketPresetEnum.optional().default('ANGOLA_AOA'),
  productId: optionalUuidSchema,
  projectId: optionalUuidSchema,
  studioProjectId: optionalUuidSchema,
});

function buildGatewayExecutor(params: {
  identity: TrustedAuthIdentity;
  db: SupabaseClient;
  productId: string | null;
  projectId: string | null;
  bookTitle: string;
  creditsConsumed: number;
  executionState: { failureCode: string | null };
}) {
  return async (llmOpts: GroqChatOptions): Promise<{ content: string } | null> => {
    try {
      const gatewayResult = await AiCoreGateway.execute(
        {
          module: 'ebook-studio',
          operation: 'EBOOK_REVIEW',
          messages: llmOpts.messages,
          temperature: llmOpts.temperature,
          maxTokens: llmOpts.maxTokens,
          preferLongFormCloud: llmOpts.preferLongFormCloud,
          productId: params.productId,
          projectId: params.projectId,
          metadata: { route: 'ebook/review', bookTitle: params.bookTitle },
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
      // Fallback editorial local permitido APENAS em indisponibilidade ou timeout do fornecedor
      if (normalized.code === 'PROVIDER_UNAVAILABLE' || normalized.code === 'PROVIDER_TIMEOUT') {
        return null;
      }
      // Erros de segurança, autorização, política, validação ou internos NUNCA acionam fallback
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

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: 'Corpo JSON inválido para revisão editorial', code: 'VALIDATION_ERROR' },
        { status: 400 }
      );
    }

    const parsed = reviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dados inválidos para revisão editorial', details: parsed.error.format() },
        { status: 400 }
      );
    }

    // RBAC obrigatório ANTES de qualquer consumo de créditos (R-M01)
    const hasAllowedRole = identity.roles.some((r) => EBOOK_REVIEW_ALLOWED_ROLES.has(r));
    if (!hasAllowedRole) {
      return NextResponse.json(
        {
          error: 'Sem permissão para executar revisão editorial.',
          code: 'AUTHORIZATION_ERROR',
        },
        { status: 403 }
      );
    }

    const db = getAdminOrFallbackClient(supabase);
    const resolvedProductId = parsed.data.productId ?? null;
    const resolvedProjectId = parsed.data.projectId ?? parsed.data.studioProjectId ?? null;

    // Verificação de ownership de productId/projectId para não-administradores ANTES do consumo de créditos (R-M03)
    const isAdmin = identity.roles.some((r) => r === 'ADMIN' || r === 'SUPER_ADMIN');
    if (!isAdmin && resolvedProductId) {
      const { data: prod } = await db
        .from('products')
        .select('id, creator_id')
        .eq('id', resolvedProductId)
        .maybeSingle();

      if (!prod || prod.creator_id !== authenticatedUserId) {
        return NextResponse.json(
          {
            error: 'Sem permissão para associar revisão editorial a este produto.',
            code: 'AUTHORIZATION_ERROR',
          },
          { status: 403 }
        );
      }
    }

    if (!isAdmin && resolvedProjectId) {
      const { data: proj } = await db
        .from('whiteboard_projects')
        .select('id, user_id')
        .eq('id', resolvedProjectId)
        .maybeSingle();

      if (!proj || proj.user_id !== authenticatedUserId) {
        return NextResponse.json(
          {
            error: 'Sem permissão para associar revisão editorial a este projeto.',
            code: 'AUTHORIZATION_ERROR',
          },
          { status: 403 }
        );
      }
    }

    // Chave de idempotência (cabeçalho opcional para compatibilidade retroactiva; se enviado, deve ser válido)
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
    const idempotencyKey = trimmedHeaderKey || `rev_${randomUUID()}`;
    const requestHash = AiCreditsService.computeRequestHash({
      op: 'EBOOK_REVIEW_V1',
      userId: authenticatedUserId,
      bookTitle: parsed.data.bookTitle,
      chapterTitle: parsed.data.chapterTitle,
      content: parsed.data.content,
      language: parsed.data.language,
      marketPreset: parsed.data.marketPreset,
      productId: resolvedProductId,
      projectId: resolvedProjectId,
    });

    const creditCheck = await AiCreditsService.consumeCredits({
      supabase: db,
      userId: authenticatedUserId,
      roles: [...identity.roles],
      operation: 'REVIEW_OR_EXPAND',
      idempotencyKey,
      requestHash,
      productId: resolvedProductId,
      projectId: resolvedProjectId,
      metadata: {
        bookTitle: parsed.data.bookTitle,
        chapterTitle: parsed.data.chapterTitle,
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

    if (creditCheck.executionAction === 'RETURN_CACHED_RESULT' && creditCheck.resultPayload && typeof creditCheck.resultPayload === 'object') {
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
          error: creditCheck.error || 'Operação de revisão editorial já existe num estado não reexecutável.',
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
            error: creditCheck.error || 'Créditos IA insuficientes para revisão editorial',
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

    const executionState = { failureCode: null as string | null };
    let result: Awaited<ReturnType<typeof WhiteboardService.reviewAndPolishChapter>>;

    try {
      result = await WhiteboardService.reviewAndPolishChapter({
        bookTitle: parsed.data.bookTitle,
        chapterTitle: parsed.data.chapterTitle,
        content: parsed.data.content,
        language: parsed.data.language,
        marketPreset: parsed.data.marketPreset,
        executeLlm: buildGatewayExecutor({
          identity,
          db,
          productId: resolvedProductId,
          projectId: resolvedProjectId,
          bookTitle: parsed.data.bookTitle,
          creditsConsumed: creditCheck.cost ?? 0,
          executionState,
        }),
      });
    } catch (execErr: unknown) {
      const normalized = execErr instanceof AiCoreError ? execErr : normalizeAiError(execErr);
      if (isBillable && operationId) {
        const classification = AiCreditsService.classifyExecutionFailure({
          errorCode: normalized.code,
          dispatchedToProvider: true,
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
            operation: 'REVIEW_OR_EXPAND',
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
      if (result.generatedBy === 'GROQ_AI') {
        await AiCreditsService.transitionOperationState({
          supabase: db,
          operationId,
          userId: authenticatedUserId,
          nextStatus: 'SUCCEEDED',
          resultPayload: result as unknown as Record<string, unknown>,
        });
      } else if (executionState.failureCode === 'PROVIDER_TIMEOUT') {
        // Timeout é resultado incerto -> UNKNOWN (NUNCA compensar automaticamente!)
        await AiCreditsService.transitionOperationState({
          supabase: db,
          operationId,
          userId: authenticatedUserId,
          nextStatus: 'UNKNOWN',
          errorCode: 'PROVIDER_TIMEOUT',
        });
      } else {
        // Fallback editorial por PROVIDER_UNAVAILABLE ou resposta curta/inválida -> FAILED + compensação atómica
        const failCode = executionState.failureCode || 'EDITORIAL_FALLBACK_NO_AI_DELIVERY';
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
          operation: 'REVIEW_OR_EXPAND',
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
        remainingCredits: finalRemainingCredits,
        creditsCompensated,
        ...result,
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
