import { NextResponse } from 'next/server';
import { z } from 'zod';
import { inferTopicDefaults } from '@/modules/ai-studio/topic-defaults';

export const maxDuration = 60;
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { createAdminSupabaseClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import { SalesPageService } from '@/modules/sales-pages/sales-page-service';
import { WhiteboardService } from '@/modules/ai-studio/whiteboard-service';
import { renderPublishedEbookHtml } from '@/modules/ai-studio/ebook-visuals';
import {
  TemplateAgentBuilderService,
  type SellableTemplateFormat,
} from '@/modules/ai-studio/template-agent-builder';
import { AiCreditsService } from '@/modules/ai-studio/ai-credits-service';

const autoPrepareSchema = z.object({
  productId: z.string().uuid('ID do produto inválido'),
  force: z.boolean().optional().default(false),
  enableAffiliate: z.boolean().optional().default(true),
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

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

    const body = await request.json();
    const parsed = autoPrepareSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'ID do produto inválido' }, { status: 400 });
    }

    const { productId, force, enableAffiliate } = parsed.data;

    const { data: product } = await supabase
      .from('products')
      .select('id, title, slug, description, creator_id, product_type, cover_image_url, asset_file_url')
      .eq('id', productId)
      .maybeSingle();

    if (!product) return NextResponse.json({ error: 'Produto não encontrado' }, { status: 404 });

    const isAdmin = session.roles.some((r) => ['ADMIN', 'SUPER_ADMIN'].includes(r));
    if (product.creator_id !== session.id && !isAdmin) {
      return NextResponse.json({ error: 'Acesso negado para este produto' }, { status: 403 });
    }

    const admin = createAdminSupabaseClient();

    // Skip quickly in batch mode if already prepared with both asset & published sales page
    if (!force && product.asset_file_url) {
      const { data: existingPage } = await supabase
        .from('sales_pages')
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

    const creditCheck = await AiCreditsService.consumeCredits({
      supabase: admin,
      userId: session.id,
      roles: session.roles,
      operation: 'AUTO_PREPARE',
      metadata: { productId },
    });
    if (!creditCheck.allowed) {
      return NextResponse.json(
        { error: creditCheck.error || 'Créditos IA insuficientes', remainingCredits: creditCheck.remainingCredits },
        { status: 402 }
      );
    }

    // 1. Generate & Publish High-Converting Sales Page (/p/[slug])
    const salesCopy = await SalesPageService.generateAiSalesCopy({
      title: product.title,
      description: product.description,
    });
    const salesPageService = new SalesPageService(supabase);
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

    let htmlDoc = '';
    let deliverableKind: 'AI_AGENT' | 'TEMPLATE' | 'EBOOK' = 'EBOOK';

    if (isAiAgent) {
      deliverableKind = 'AI_AGENT';
      const agentPkg = await TemplateAgentBuilderService.generateSellableAgentBlueprint({
        agentName: product.title,
        niche: product.description?.slice(0, 120) || product.title,
        channel: 'WhatsApp Business + Web + HOT-M',
      });
      htmlDoc = TemplateAgentBuilderService.renderBuilderDeliverableHtml(agentPkg);
    } else if (isTemplate) {
      deliverableKind = 'TEMPLATE';
      const tplPkg = await TemplateAgentBuilderService.generateSellableTemplate({
        title: product.title,
        niche: product.description?.slice(0, 120) || product.title,
        format: inferTemplateFormat(product.title),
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
      });

      // Write all chapters deeply in parallel so 1-Click e-books match E-book Builder quality within timeout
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
            });
            return {
              ...ch,
              content: written.content || ch.content,
              keyTakeaways: written.keyTakeaways.length > 0 ? written.keyTakeaways : ch.keyTakeaways,
              wordCount: written.wordCount,
            };
          } catch {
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

    if (!uploadErr) {
      await admin
        .from('products')
        .update({
          asset_file_url: assetPath,
          status: 'PUBLISHED',
          updated_at: new Date().toISOString(),
        })
        .eq('id', productId);
    }

    // 3. Optionally activate Affiliate Program (30% commission, 30-day cookie) if not yet enabled
    if (enableAffiliate) {
      try {
        const { data: existingAff } = await admin
          .from('affiliate_programs')
          .select('id')
          .eq('product_id', productId)
          .maybeSingle();

        if (!existingAff) {
          await admin.from('affiliate_programs').insert({
            product_id: productId,
            commission_percent: 30,
            cookie_duration_days: 30,
            is_active: true,
          });
        }
      } catch {
        // Non-blocking if affiliate_programs schema differs
      }
    }

    return NextResponse.json({
      success: true,
      skipped: false,
      deliverableKind,
      salesPageUrl: `/p/${product.slug}`,
      assetPath: uploadErr ? null : assetPath,
      message: `⚡ "${product.title}" preparado (${deliverableKind})! Página /p/${product.slug} publicada e entrega vinculada.`,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao preparar produto automaticamente';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
