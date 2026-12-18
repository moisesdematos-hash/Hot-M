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

const EBOOK_CHAPTER_ALLOWED_ROLES = new Set(['CREATOR', 'ADMIN', 'SUPER_ADMIN']);
const IDEMPOTENCY_KEY_REGEX = /^[A-Za-z0-9._:-]{8,160}$/;

const optionalUuidSchema = z.preprocess(
  (v) => (v === '' ? null : v),
  z.string().uuid().nullable().optional()
);

const chapterRequestSchema = z.object({
  bookTitle: z.string().trim().min(2).max(200),
  topic: z.string().trim().min(2).max(240),
  targetAudience: z.string().max(240).optional(),
  chapterNumber: z.number().int().min(1).max(20),
  totalChapters: z.number().int().min(1).max(20),
  chapterTitle: z.string().trim().min(2).max(240),
  chapterFocus: z.string().max(600).optional(),
  minWordsPerChapter: z.number().int().min(1500).max(12000).optional().default(1500),
  language: z.enum(['pt-AO', 'pt-PT', 'en', 'fr', 'es']).optional().default('pt-AO'),
  tone: z.string().max(120).optional(),
  marketPreset: MarketPresetEnum.optional().default('ANGOLA_AOA'),
  previousChaptersSummary: z.string().max(4000).optional(),
  producerKnowledge: z.string().max(12000).optional(),
  regenerationDirective: z.string().max(1200).optional(),
  existingContent: z.string().max(45000).optional(),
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
  chapterNumber: number;
  creditsConsumed: number;
  executionState: { failureCode: string | null; passIndex: number };
}) {
  return async (llmOpts: GroqChatOptions): Promise<{ content: string } | null> => {
    const currentPass = ++params.executionState.passIndex;
    try {
      const gatewayResult = await AiCoreGateway.execute(
        {
          module: 'ebook-studio',
          operation: 'EBOOK_CHAPTER',
          messages: llmOpts.messages,
          temperature: llmOpts.temperature,
          maxTokens: llmOpts.maxTokens,
          preferLongFormCloud: llmOpts.preferLongFormCloud,
          productId: params.productId,
          projectId: params.projectId,
          metadata: {
            route: 'ebook/chapter',
            bookTitle: params.bookTitle,
            chapterNumber: params.chapterNumber,
            pass: currentPass,
          },
        },
        {
          identity: params.identity,
          supabaseClient: params.db,
          creditsConsumed: currentPass === 1 ? params.creditsConsumed : 0,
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

    const isAllowedRole = identity.roles.some((r) => EBOOK_CHAPTER_ALLOWED_ROLES.has(r));
    if (!isAllowedRole) {
      return NextResponse.json(
        {
          error: 'Acesso negado. Apenas criadores ou administradores podem gerar capítulos de e-book.',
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
        { error: 'Corpo JSON inválido para gerar capítulo.', code: 'VALIDATION_ERROR' },
        { status: 400 }
      );
    }

    const parsed = chapterRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dados inválidos para gerar capítulo', details: parsed.error.format() },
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

    // Chave de idempotência (opcional para compatibilidade retroactiva; validada quando enviada)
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

    const idempotencyKey = trimmedHeaderKey || `chap_${randomUUID()}`;
    const requestHash = AiCreditsService.computeRequestHash({
      op: 'EBOOK_CHAPTER_V1',
      userId: authenticatedUserId,
      bookTitle: parsed.data.bookTitle,
      topic: parsed.data.topic,
      chapterNumber: parsed.data.chapterNumber,
      totalChapters: parsed.data.totalChapters,
      chapterTitle: parsed.data.chapterTitle,
      chapterFocus: parsed.data.chapterFocus ?? null,
      minWordsPerChapter: parsed.data.minWordsPerChapter,
      language: parsed.data.language,
      marketPreset: parsed.data.marketPreset,
      productId: resolvedProductId,
      projectId: resolvedProjectId,
    });

    const creditCheck = await AiCreditsService.consumeCredits({
      supabase: db,
      userId: authenticatedUserId,
      roles: [...identity.roles],
      operation: 'EBOOK_CHAPTER',
      idempotencyKey,
      requestHash,
      productId: resolvedProductId,
      projectId: resolvedProjectId,
      metadata: {
        bookTitle: parsed.data.bookTitle,
        chapterNumber: parsed.data.chapterNumber,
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
          error: creditCheck.error || 'Operação de capítulo já existe num estado não reexecutável.',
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

    const executionState = { failureCode: null as string | null, passIndex: 0 };
    let result: Awaited<ReturnType<typeof WhiteboardService.generateEbookChapter>>;

    try {
      result = await WhiteboardService.generateEbookChapter({
        bookTitle: parsed.data.bookTitle,
        topic: parsed.data.topic,
        targetAudience: parsed.data.targetAudience,
        chapterNumber: parsed.data.chapterNumber,
        totalChapters: parsed.data.totalChapters,
        chapterTitle: parsed.data.chapterTitle,
        chapterFocus: parsed.data.chapterFocus,
        minWordsPerChapter: parsed.data.minWordsPerChapter,
        language: parsed.data.language,
        tone: parsed.data.tone,
        marketPreset: parsed.data.marketPreset,
        previousChaptersSummary: parsed.data.previousChaptersSummary,
        producerKnowledge: [parsed.data.producerKnowledge, parsed.data.regenerationDirective]
          .filter(Boolean)
          .join('\n\n') || undefined,
        existingContent: parsed.data.existingContent,
        strictAi: true,
        executeLlm: buildGatewayExecutor({
          identity,
          db,
          productId: resolvedProductId,
          projectId: resolvedProjectId,
          bookTitle: parsed.data.bookTitle,
          chapterNumber: parsed.data.chapterNumber,
          creditsConsumed: creditCheck.cost ?? 0,
          executionState,
        }),
      });
    } catch (execErr: unknown) {
      const normalized = execErr instanceof AiCoreError ? execErr : normalizeAiError(execErr);
      if (isBillable && operationId) {
        const classification = AiCreditsService.classifyExecutionFailure({
          errorCode: normalized.code,
          dispatchedToProvider: executionState.passIndex > 0,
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
            operation: 'EBOOK_CHAPTER',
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

    if (result.generatedBy !== 'GROQ_AI' || !result.content.trim()) {
      let finalRemainingCredits = creditCheck.remainingCredits;
      let creditsCompensated = false;

      if (isBillable && operationId) {
        if (executionState.failureCode === 'PROVIDER_TIMEOUT') {
          // Timeout é resultado incerto -> UNKNOWN (NUNCA compensar automaticamente!)
          await AiCreditsService.transitionOperationState({
            supabase: db,
            operationId,
            userId: authenticatedUserId,
            nextStatus: 'UNKNOWN',
            errorCode: 'PROVIDER_TIMEOUT',
          });
        } else {
          // Indisponibilidade definitiva / resposta vazia -> FAILED + compensação atómica
          const failCode = executionState.failureCode || 'EBOOK_CHAPTER_NO_AI_DELIVERY';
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
            operation: 'EBOOK_CHAPTER',
            idempotencyKey,
            reason: `CHAPTER_FAILED_COMPENSATION:${failCode}`,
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
          error:
            'AI_RATE_LIMITED: A IA atingiu o limite temporário por minuto. A aguardar renovação automática da cota...',
          retryAfterSeconds: 15,
          creditsCompensated,
          remainingCredits: finalRemainingCredits,
        },
        { status: 503, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    if (isBillable && operationId) {
      await AiCreditsService.transitionOperationState({
        supabase: db,
        operationId,
        userId: authenticatedUserId,
        nextStatus: 'SUCCEEDED',
        resultPayload: result as unknown as Record<string, unknown>,
      });
    }

    return NextResponse.json(
      {
        success: true,
        remainingCredits: creditCheck.remainingCredits,
        creditsCompensated: false,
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
