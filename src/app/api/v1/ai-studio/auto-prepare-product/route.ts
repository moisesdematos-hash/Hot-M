import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { inferTopicDefaults } from '@/modules/ai-studio/topic-defaults';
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
import { SalesPageService } from '@/modules/sales-pages/sales-page-service';
import { WhiteboardService } from '@/modules/ai-studio/whiteboard-service';
import { renderPublishedEbookHtml } from '@/modules/ai-studio/ebook-visuals';
import {
  TemplateAgentBuilderService,
  type SellableTemplateFormat,
} from '@/modules/ai-studio/template-agent-builder';
import { AiCreditsService } from '@/modules/ai-studio/ai-credits-service';
import { CommercialReadinessService } from '@/modules/products/commercial-readiness';

export const maxDuration = 60;

const AUTO_PREPARE_ALLOWED_ROLES = new Set(['CREATOR', 'ADMIN', 'SUPER_ADMIN']);
const IDEMPOTENCY_KEY_REGEX = /^[A-Za-z0-9._:-]{8,160}$/;
const ASSISTANT_PREPARE_MAX_TOKENS = 4096;

const autoPrepareSchema = z.object({
  productId: z.string().uuid('ID do produto inválido'),
  force: z.boolean().optional().default(false),
  enableAffiliate: z.boolean().optional().default(false),
  affiliateCommissionPercentage: z.number().int().min(1).max(75).optional().default(30),
});

function inferTemplateFormat(title: string): SellableTemplateFormat {
  const lower = title.toLowerCase();
  if (lower.includes('planilha') || lower.includes('excel') || lower.includes('caixa')) {
    return 'SPREADSHEET_CSV';
  }
  if (lower.includes('página') || lower.includes('pagina') || lower.includes('funil')) {
    return 'LANDING_PAGE_HTML';
  }
  if (lower.includes('notion')) {
    return 'NOTION_WORKSPACE';
  }
  return 'OPERATIONAL_KIT';
}

interface AutoPrepareExecutionState {
  callIndex: number;
  anyAiSuccess: boolean;
  sawTimeout: boolean;
  lastFailureCode: string | null;
}

function buildGatewayExecutor(params: {
  identity: TrustedAuthIdentity;
  db: SupabaseClient;
  productId: string;
  stage: string;
  creditsConsumed: number;
  executionState: AutoPrepareExecutionState;
}) {
  return async (llmOpts: GroqChatOptions): Promise<{ content: string } | null> => {
    const currentCall = ++params.executionState.callIndex;
    const clampedMaxTokens =
      typeof llmOpts.maxTokens === 'number'
        ? Math.min(llmOpts.maxTokens, ASSISTANT_PREPARE_MAX_TOKENS)
        : undefined;

    try {
      const gatewayResult = await AiCoreGateway.execute(
        {
          module: 'ai-studio',
          operation: 'ASSISTANT_PREPARE',
          messages: llmOpts.messages,
          temperature: llmOpts.temperature,
          maxTokens: clampedMaxTokens,
          jsonMode: llmOpts.jsonMode,
          preferLongFormCloud: llmOpts.preferLongFormCloud,
          productId: params.productId,
          projectId: null,
          metadata: {
            route: 'ai-studio/auto-prepare-product',
            stage: params.stage,
            callIndex: currentCall,
          },
        },
        {
          identity: params.identity,
          supabaseClient: params.db,
          creditsConsumed: currentCall === 1 ? params.creditsConsumed : 0,
        }
      );
      params.executionState.anyAiSuccess = true;
      return { content: gatewayResult.content };
    } catch (gatewayErr: unknown) {
      const normalized = normalizeAiError(gatewayErr);
      params.executionState.lastFailureCode = normalized.code;
      if (normalized.code === 'PROVIDER_TIMEOUT') {
        params.executionState.sawTimeout = true;
        return null;
      }
      if (normalized.code === 'PROVIDER_UNAVAILABLE') {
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

    const isAllowedRole = identity.roles.some((r) => AUTO_PREPARE_ALLOWED_ROLES.has(r));
    if (!isAllowedRole) {
      return NextResponse.json(
        {
          error: 'Acesso negado. Apenas criadores ou administradores podem auto-preparar produtos.',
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
        { error: 'Corpo JSON inválido.', code: 'VALIDATION_ERROR' },
        { status: 400 }
      );
    }

    const parsed = autoPrepareSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'ID do produto inválido', code: 'VALIDATION_ERROR' }, { status: 400 });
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

    const { productId, force, enableAffiliate, affiliateCommissionPercentage } = parsed.data;
    const admin = getAdminOrFallbackClient(supabase);

    const { data: product } = await admin
      .from('products')
      .select('id, title, slug, description, creator_id, product_type, cover_image_url, asset_file_url')
      .eq('id', productId)
      .maybeSingle();

    if (!product) return NextResponse.json({ error: 'Produto não encontrado' }, { status: 404 });

    const isAdmin = identity.roles.some((r) => r === 'ADMIN' || r === 'SUPER_ADMIN');
    if (product.creator_id !== authenticatedUserId && !isAdmin) {
      return NextResponse.json(
        { error: 'Acesso negado para este produto', code: 'AUTHORIZATION_ERROR' },
        { status: 403 }
      );
    }

    // Skip quickly in batch mode if already prepared with both asset & published sales page (antes de debitar créditos)
    if (!force && product.asset_file_url) {
      const { data: existingPage } = await admin
        .from('product_sales_pages')
        .select('id, is_published')
        .eq('product_id', productId)
        .maybeSingle();

      if (existingPage?.is_published) {
        return NextResponse.json({
          success: true,
          skipped: true,
          salesPageUrl: `/p/${product.slug}`,
          assetPath: product.asset_file_url,
          message: `✅ "${product.title}" já estava preparado (página + entrega ativa).`,
        });
      }
    }

    const idempotencyKey = trimmedHeaderKey || `prep_${randomUUID()}`;
    const requestHash = AiCreditsService.computeRequestHash({
      op: 'AUTO_PREPARE_V1',
      userId: authenticatedUserId,
      productId,
      force,
      enableAffiliate,
      affiliateCommissionPercentage,
    });

    const creditCheck = await AiCreditsService.consumeCredits({
      supabase: admin,
      userId: authenticatedUserId,
      roles: [...identity.roles],
      operation: 'AUTO_PREPARE',
      idempotencyKey,
      requestHash,
      productId,
      metadata: { productId, force, enableAffiliate },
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
          error: creditCheck.error || 'Operação de preparação já existe num estado não reexecutável.',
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
        supabase: admin,
        operationId,
        userId: authenticatedUserId,
        nextStatus: 'PROCESSING',
      });
    }

    const compensateOnFailure = async (errorCode: string, reason: string) => {
      if (!isBillable || !operationId) return { compensated: false, remainingCredits: creditCheck.remainingCredits };
      await AiCreditsService.transitionOperationState({
        supabase: admin,
        operationId,
        userId: authenticatedUserId,
        nextStatus: 'FAILED',
        errorCode,
      });
      const comp = await AiCreditsService.compensateCredits({
        supabase: admin,
        userId: authenticatedUserId,
        operation: 'AUTO_PREPARE',
        idempotencyKey,
        reason,
      });
      return {
        compensated: Boolean(comp.compensated || comp.alreadyCompensated),
        remainingCredits: typeof comp.remainingCredits === 'number' ? comp.remainingCredits : creditCheck.remainingCredits,
      };
    };

    const executionState: AutoPrepareExecutionState = {
      callIndex: 0,
      anyAiSuccess: false,
      sawTimeout: false,
      lastFailureCode: null,
    };

    let htmlDoc = '';
    let deliverableKind: 'AI_AGENT' | 'TEMPLATE' | 'EBOOK' = 'EBOOK';

    try {
      // 1. Generate & Publish High-Converting Sales Page (/p/[slug]) via AiCoreGateway
      const salesCopy = await SalesPageService.generateAiSalesCopy(
        {
          title: product.title,
          description: product.description,
        },
        {
          executeLlm: buildGatewayExecutor({
            identity,
            db: admin,
            productId,
            stage: 'sales_page_copy',
            creditsConsumed: creditCheck.cost ?? 0,
            executionState,
          }),
        }
      );

      const salesPageService = new SalesPageService(admin);
      await salesPageService.upsertSalesPage(productId, product.creator_id, {
        headline: salesCopy.headline,
        subheadline: salesCopy.subheadline,
        ctaText: 'Comprar Agora (Acesso Imediato)',
        accentColor: '#ea580c',
        guaranteeDays: 7,
        benefits: salesCopy.benefits,
        faq: salesCopy.faq,
        isPublished: true,
      });

      // 2. Generate Type-Aware Official Deliverable (AI Agent / Template / Illustrated E-book)
      const lowerTitle = product.title.toLowerCase();
      const lowerSlug = (product.slug || '').toLowerCase();
      const isAiAgent =
        lowerTitle.includes('[agente') || lowerSlug.startsWith('agente-') || lowerTitle.includes('agente ia');
      const isTemplate =
        !isAiAgent &&
        (lowerTitle.includes('[template') ||
          lowerSlug.startsWith('template-') ||
          lowerTitle.includes('planilha') ||
          lowerTitle.includes('notion'));

      if (isAiAgent) {
        deliverableKind = 'AI_AGENT';
        const agentPkg = await TemplateAgentBuilderService.generateSellableAgentBlueprint({
          agentName: product.title,
          niche: product.description?.slice(0, 120) || product.title,
          channel: 'WhatsApp Business + Web + HOT-M',
          executeLlm: buildGatewayExecutor({
            identity,
            db: admin,
            productId,
            stage: 'deliverable_agent',
            creditsConsumed: creditCheck.cost ?? 0,
            executionState,
          }),
        });
        htmlDoc = TemplateAgentBuilderService.renderBuilderDeliverableHtml(agentPkg);
      } else if (isTemplate) {
        deliverableKind = 'TEMPLATE';
        const tplPkg = await TemplateAgentBuilderService.generateSellableTemplate({
          title: product.title,
          niche: product.description?.slice(0, 120) || product.title,
          format: inferTemplateFormat(product.title),
          executeLlm: buildGatewayExecutor({
            identity,
            db: admin,
            productId,
            stage: 'deliverable_template',
            creditsConsumed: creditCheck.cost ?? 0,
            executionState,
          }),
        });
        htmlDoc = TemplateAgentBuilderService.renderBuilderDeliverableHtml(tplPkg);
      } else {
        const defaults = inferTopicDefaults(product.title);
        const draftEbook = await WhiteboardService.generateEbookFromContent({
          title: product.title,
          topic: product.title,
          targetAudience: defaults.targetAudience,
          tone: defaults.tone,
          authorName: session.fullName || 'HOT-M Academy',
          chaptersCount: 4,
          minWordsPerChapter: 1500,
          outlineOnly: true,
          executeLlm: buildGatewayExecutor({
            identity,
            db: admin,
            productId,
            stage: 'deliverable_ebook_outline',
            creditsConsumed: creditCheck.cost ?? 0,
            executionState,
          }),
        });

        const enrichedChapters = await Promise.all(
          draftEbook.chapters.map(async (ch) => {
            try {
              const written = await WhiteboardService.generateEbookChapter({
                bookTitle: draftEbook.title,
                topic: product.title,
                targetAudience: defaults.targetAudience,
                tone: defaults.tone,
                chapterNumber: ch.number,
                totalChapters: draftEbook.chapters.length,
                chapterTitle: ch.title,
                chapterFocus: ch.focus || ch.title,
                minWordsPerChapter: 1500,
                executeLlm: buildGatewayExecutor({
                  identity,
                  db: admin,
                  productId,
                  stage: `deliverable_ebook_chapter_${ch.number}`,
                  creditsConsumed: creditCheck.cost ?? 0,
                  executionState,
                }),
              });
              return {
                ...ch,
                content: written.content || ch.content,
                keyTakeaways: written.keyTakeaways.length > 0 ? written.keyTakeaways : ch.keyTakeaways,
                wordCount: written.wordCount,
              };
            } catch (chErr: unknown) {
              if (
                chErr instanceof AiCoreError &&
                (chErr.code === 'AUTHENTICATION_ERROR' ||
                  chErr.code === 'AUTHORIZATION_ERROR' ||
                  chErr.code === 'POLICY_VIOLATION')
              ) {
                throw chErr;
              }
              return ch;
            }
          })
        );

        htmlDoc = renderPublishedEbookHtml({
          ...draftEbook,
          chapters: enrichedChapters,
          coverImageUrl: product.cover_image_url || draftEbook.coverImageUrl,
        });
      }
    } catch (execErr: unknown) {
      const normalized = execErr instanceof AiCoreError ? execErr : normalizeAiError(execErr);
      if (isBillable && operationId) {
        const classification = AiCreditsService.classifyExecutionFailure({
          errorCode: normalized.code,
          dispatchedToProvider: executionState.callIndex > 0,
        });
        if (classification === 'DEFINITIVE_FAILED') {
          await compensateOnFailure(normalized.code, `AUTO_PREPARE_FAILED:${normalized.code}`);
        } else {
          await AiCreditsService.transitionOperationState({
            supabase: admin,
            operationId,
            userId: authenticatedUserId,
            nextStatus: 'UNKNOWN',
            errorCode: normalized.code,
          });
        }
      }
      throw normalized;
    }

    await admin.storage.createBucket('digital_assets', { public: false }).catch(() => {});
    const safeSlug = (product.slug || 'produto').replace(/[^a-zA-Z0-9_-]/g, '_');
    const assetPath = `ebooks/${productId}/${safeSlug}_auto_${Date.now()}.html`;

    let { error: uploadErr } = await admin.storage
      .from('digital_assets')
      .upload(assetPath, Buffer.from(htmlDoc, 'utf-8'), {
        contentType: 'text/html; charset=utf-8',
        upsert: true,
      });

    if (uploadErr && /row-level security|permission|unauthorized|forbidden/i.test(uploadErr.message)) {
      const retry = await supabase.storage
        .from('digital_assets')
        .upload(assetPath, Buffer.from(htmlDoc, 'utf-8'), {
          contentType: 'text/html; charset=utf-8',
          upsert: true,
        });
      uploadErr = retry.error;
    }

    if (uploadErr) {
      const compRes = await compensateOnFailure('STORAGE_UPLOAD_FAILED', 'AUTO_PREPARE_STORAGE_UPLOAD_FAILED');
      return NextResponse.json(
        {
          error: `Falha ao guardar entregável no Storage: ${uploadErr.message}`,
          creditsCompensated: compRes.compensated,
          remainingCredits: compRes.remainingCredits,
        },
        { status: 500, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    // IA prepara o entregável, mas NÃO altera status para PUBLISHED automaticamente
    const { error: prodUpdateErr } = await admin
      .from('products')
      .update({
        asset_file_url: assetPath,
        updated_at: new Date().toISOString(),
      })
      .eq('id', productId);

    if (prodUpdateErr) {
      const compRes = await compensateOnFailure('PRODUCT_LINK_FAILED', 'AUTO_PREPARE_PRODUCT_LINK_FAILED');
      return NextResponse.json(
        {
          error: `Falha ao vincular entregável ao produto: ${prodUpdateErr.message}`,
          creditsCompensated: compRes.compensated,
          remainingCredits: compRes.remainingCredits,
        },
        { status: 500, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    // 3. Opcional: ativar Programa de Afiliados
    if (enableAffiliate) {
      const { data: existingAff, error: affFetchErr } = await admin
        .from('affiliate_programs')
        .select('id')
        .eq('product_id', productId)
        .maybeSingle();

      if (affFetchErr) {
        return NextResponse.json(
          { error: `Erro ao verificar programa de afiliados: ${affFetchErr.message}` },
          { status: 500, headers: { 'Cache-Control': 'no-store' } }
        );
      }

      if (!existingAff) {
        const { error: affInsErr } = await admin.from('affiliate_programs').insert({
          product_id: productId,
          commission_percentage: affiliateCommissionPercentage,
          cookie_duration_days: 30,
          is_active: true,
        });
        if (affInsErr) {
          return NextResponse.json(
            { error: `Falha ao ativar programa de afiliados: ${affInsErr.message}` },
            { status: 500, headers: { 'Cache-Control': 'no-store' } }
          );
        }
      }
    }

    const readinessService = new CommercialReadinessService(admin);
    const readiness = await readinessService.evaluate(productId, {
      userId: authenticatedUserId,
      roles: [...identity.roles],
    });

    const responsePayload = {
      skipped: false,
      deliverableKind,
      salesPageUrl: `/p/${product.slug}`,
      assetPath,
      readiness,
      message:
        readiness.status === 'PRONTO'
          ? `⚡ "${product.title}" preparado (${deliverableKind}) e PRONTO para publicação explícita no Hotplace!`
          : `⚡ "${product.title}" preparado (${deliverableKind}). Estado comercial: ${readiness.status} (complete os requisitos pendentes antes de publicar).`,
    };

    let finalRemainingCredits = creditCheck.remainingCredits;
    let creditsCompensated = false;

    if (isBillable && operationId) {
      if (executionState.anyAiSuccess) {
        await AiCreditsService.transitionOperationState({
          supabase: admin,
          operationId,
          userId: authenticatedUserId,
          nextStatus: 'SUCCEEDED',
          resultPayload: responsePayload as unknown as Record<string, unknown>,
        });
      } else if (executionState.sawTimeout) {
        // Timeout sem entrega IA confirmada -> UNKNOWN (NUNCA compensar automaticamente!)
        await AiCreditsService.transitionOperationState({
          supabase: admin,
          operationId,
          userId: authenticatedUserId,
          nextStatus: 'UNKNOWN',
          errorCode: 'PROVIDER_TIMEOUT',
        });
      } else {
        // Nenhuma chamada IA teve sucesso (ex.: PROVIDER_UNAVAILABLE em todas) -> FAILED + compensação atómica
        const compRes = await compensateOnFailure(
          executionState.lastFailureCode || 'AUTO_PREPARE_NO_AI_DELIVERY',
          'AUTO_PREPARE_FALLBACK_COMPENSATION'
        );
        creditsCompensated = compRes.compensated;
        finalRemainingCredits = compRes.remainingCredits;
      }
    }

    return NextResponse.json(
      {
        success: true,
        remainingCredits: finalRemainingCredits,
        creditsCompensated,
        ...responsePayload,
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
