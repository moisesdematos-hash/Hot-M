import { createAdminSupabaseClient } from '@/core/database/supabase-admin';
import {
  hasAgentScope,
  type AgentApiScope,
  type AuthenticatedAgentPrincipal,
} from '@/core/security/agent-api-keys';
import { generateProductSlug } from '@/modules/products/schemas';
import { WhiteboardService } from '@/modules/ai-studio/whiteboard-service';
import { renderPublishedEbookHtml } from '@/modules/ai-studio/ebook-visuals';
import { AiStudioService } from '@/modules/ai-studio/ai-studio-service';
import {
  TemplateAgentBuilderService,
  type SellableTemplateFormat,
} from '@/modules/ai-studio/template-agent-builder';
import { SalesPageService } from '@/modules/sales-pages/sales-page-service';
import { AffiliateService } from '@/modules/affiliates/affiliate-service';
import { CouponService } from '@/modules/marketing/coupon-service';
import { LedgerService } from '@/modules/ledger/ledger-service';
import { AiCreditsService } from '@/modules/ai-studio/ai-credits-service';

export interface AutonomousToolSchema {
  name: string;
  description: string;
  requiredScope: AgentApiScope;
  inputSchema: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
  };
}

export const HOTM_AUTONOMOUS_TOOLS: AutonomousToolSchema[] = [
  {
    name: 'hotm_discover_marketplace',
    description:
      'Lista produtos publicados e programas de afiliados ativos na HOT-M (título, preço em Kwanzas, % de comissão de afiliados, URL de vendas e checkout). Ideal para pesquisar nichos ou escolher produtos para se afiliar.',
    requiredScope: 'marketplace:read',
    inputSchema: {
      type: 'object',
      properties: {
        search: {
          type: 'string',
          description: 'Filtro opcional de pesquisa por título ou nicho',
        },
        productType: {
          type: 'string',
          enum: ['ALL', 'COURSE', 'DIGITAL_DOWNLOAD'],
          description: 'Filtrar por formato do infoproduto',
        },
        limit: {
          type: 'number',
          description: 'Quantidade máxima de resultados (1 a 50, padrão 15)',
        },
      },
    },
  },
  {
    name: 'hotm_create_and_publish_ebook',
    description:
      'Cria e publica automaticamente um E-book completo na HOT-M: regista o produto e preço em Kwanzas (AOA), gera os capítulos ilustrados com fotos e gráficos SVG, publica a página de vendas /p/[slug] e ativa o programa de afiliados.',
    requiredScope: 'ai_studio:write',
    inputSchema: {
      type: 'object',
      required: ['title', 'priceKwanza'],
      properties: {
        title: {
          type: 'string',
          description: 'Título comercial do E-book (ex: Guia Completo de Investimentos em Angola)',
        },
        topic: {
          type: 'string',
          description: 'Tema detalhado ou instruções para a escrita dos capítulos',
        },
        description: {
          type: 'string',
          description: 'Descrição comercial opcional do produto',
        },
        priceKwanza: {
          type: 'number',
          description: 'Preço em Kwanzas (AOA), ex: 9500 para 9.500,00 Kz (use 0 para isca digital gratuita)',
        },
        chaptersCount: {
          type: 'number',
          description: 'Número de capítulos (3 a 8, padrão 4)',
        },
        targetAudience: {
          type: 'string',
          description: 'Público-alvo (ex: Empreendedores e estudantes em Angola e CPLP)',
        },
        commissionPercentage: {
          type: 'number',
          description: 'Percentagem de comissão para afiliados (0 a 80, padrão 30)',
        },
        coverImageUrl: {
          type: 'string',
          description: 'URL opcional da imagem de capa',
        },
      },
    },
  },
  {
    name: 'hotm_create_and_publish_course',
    description:
      'Cria e publica automaticamente um Curso Online completo no LMS da HOT-M: cria o produto e oferta em Kwanzas, gera módulos, aulas detalhadas, exercícios práticos, página de vendas /p/[slug] e programa de afiliados.',
    requiredScope: 'ai_studio:write',
    inputSchema: {
      type: 'object',
      required: ['title', 'priceKwanza'],
      properties: {
        title: {
          type: 'string',
          description: 'Título comercial do curso',
        },
        description: {
          type: 'string',
          description: 'Descrição do curso e promessa de transformação',
        },
        priceKwanza: {
          type: 'number',
          description: 'Preço em Kwanzas (AOA), ex: 25000 para 25.000,00 Kz',
        },
        modulesCount: {
          type: 'number',
          description: 'Quantidade de módulos (2 a 6, padrão 4)',
        },
        lessonsPerModule: {
          type: 'number',
          description: 'Quantidade de aulas por módulo (2 a 5, padrão 3)',
        },
        targetAudience: {
          type: 'string',
          description: 'Público-alvo do curso',
        },
        commissionPercentage: {
          type: 'number',
          description: 'Comissão para afiliados em % (0 a 80, padrão 30)',
        },
        coverImageUrl: {
          type: 'string',
          description: 'URL opcional de imagem de capa',
        },
      },
    },
  },
  {
    name: 'hotm_create_template_or_agent',
    description:
      'Cria e publica automaticamente um Template vendável (Planilha, Notion, Landing Page, Kit Operacional) ou um Pacote de Agente IA & Skills pronto para venda na HOT-M.',
    requiredScope: 'ai_studio:write',
    inputSchema: {
      type: 'object',
      required: ['kind', 'title', 'niche', 'priceKwanza'],
      properties: {
        kind: {
          type: 'string',
          enum: ['TEMPLATE', 'AI_AGENT'],
          description: 'TEMPLATE para modelos/planilhas ou AI_AGENT para pacote de agente/skills',
        },
        title: {
          type: 'string',
          description: 'Nome comercial do Template ou Agente',
        },
        niche: {
          type: 'string',
          description: 'Nicho ou problema que resolve (ex: Gestão de Clínicas e Farmácias em Luanda)',
        },
        priceKwanza: {
          type: 'number',
          description: 'Preço de venda em Kwanzas (AOA)',
        },
        format: {
          type: 'string',
          enum: ['NOTION_WORKSPACE', 'SPREADSHEET_CSV', 'LANDING_PAGE_HTML', 'OPERATIONAL_KIT'],
          description: 'Formato caso kind seja TEMPLATE',
        },
        commissionPercentage: {
          type: 'number',
          description: 'Comissão para afiliados em % (padrão 35)',
        },
      },
    },
  },
  {
    name: 'hotm_join_affiliate_program',
    description:
      'Afilia automaticamente a conta a um produto do Marketplace HOT-M (por programId ou productId) e devolve o link oficial de rastreio /r/[code] mais textos prontos para divulgação.',
    requiredScope: 'affiliates:write',
    inputSchema: {
      type: 'object',
      properties: {
        programId: {
          type: 'string',
          description: 'UUID do programa de afiliados (obtido em hotm_discover_marketplace)',
        },
        productId: {
          type: 'string',
          description: 'UUID do produto caso não informe programId',
        },
      },
    },
  },
  {
    name: 'hotm_create_flash_coupon',
    description:
      'Cria um cupom de desconto percentual num produto do produtor para campanhas autónomas de vendas e recuperação.',
    requiredScope: 'products:write',
    inputSchema: {
      type: 'object',
      required: ['productId', 'code', 'discountPercentage'],
      properties: {
        productId: {
          type: 'string',
          description: 'UUID do produto pertencente à conta',
        },
        code: {
          type: 'string',
          description: 'Código do cupom (ex: CLAUDE20, VIP15)',
        },
        discountPercentage: {
          type: 'number',
          description: 'Percentagem de desconto (1 a 90)',
        },
        maxUses: {
          type: 'number',
          description: 'Limite máximo de utilizações opcional',
        },
      },
    },
  },
  {
    name: 'hotm_get_account_overview',
    description:
      'Consulta em tempo real os produtos publicados da conta, saldo da carteira em Kwanzas (AOA) e USD, créditos restantes do AI Studio e links de afiliado ativos.',
    requiredScope: 'analytics:read',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
];

function getBaseSiteUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || 'https://hot-m.vercel.app').replace(/\/$/, '');
}

async function createPublishedProductWithOffer(params: {
  principal: AuthenticatedAgentPrincipal;
  title: string;
  description: string;
  productType: 'COURSE' | 'DIGITAL_DOWNLOAD';
  priceKwanza: number;
  coverImageUrl?: string;
  commissionPercentage: number;
}) {
  const admin = createAdminSupabaseClient();
  const slug = generateProductSlug(params.title);
  const defaultCover =
    params.coverImageUrl && params.coverImageUrl.startsWith('http')
      ? params.coverImageUrl
      : 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=900&auto=format&fit=crop&q=80';

  const { data: product, error: prodErr } = await admin
    .from('products')
    .insert({
      creator_id: params.principal.userId,
      title: params.title.trim(),
      slug,
      description: params.description.trim(),
      product_type: params.productType,
      status: 'PUBLISHED',
      cover_image_url: defaultCover,
    })
    .select('id, title, slug, description, cover_image_url')
    .single();

  if (prodErr || !product) {
    throw new Error(`PRODUCT_CREATE_FAILED: ${prodErr?.message || 'Erro ao criar produto'}`);
  }

  // Create default offer + price in AOA minor units (centimos)
  const amountMinor = Math.max(0, Math.round(Number(params.priceKwanza || 0) * 100)).toString();
  const { data: offer, error: offerErr } = await admin
    .from('offers')
    .insert({
      product_id: product.id,
      name: 'Oferta Oficial HOT-M',
      is_default: true,
      is_active: true,
    })
    .select('id')
    .single();

  if (!offerErr && offer) {
    await admin.from('prices').insert({
      offer_id: offer.id,
      currency: 'AOA',
      amount_minor: amountMinor,
      is_active: true,
    });
  }

  // Publish AI Sales Page (/p/[slug])
  try {
    const copy = await SalesPageService.generateAiSalesCopy({
      title: product.title,
      description: product.description,
    });
    const salesPageService = new SalesPageService(admin);
    await salesPageService.upsertSalesPage(product.id, params.principal.userId, {
      headline: copy.headline,
      subheadline: copy.subheadline,
      ctaText: 'Comprar Agora (Acesso Imediato)',
      accentColor: '#ea580c',
      guaranteeDays: 7,
      benefits: copy.benefits,
      faq: copy.faq,
      isPublished: true,
    });
  } catch {
    // Non-blocking sales page fallback
  }

  // Enable Affiliate Program if commissionPercentage > 0
  let affiliateProgramId: string | null = null;
  if (params.commissionPercentage > 0) {
    try {
      const affService = new AffiliateService(admin);
      const prog = await affService.configureProgram(params.principal.userId, product.id, {
        isActive: true,
        commissionPercentage: Math.min(80, Math.max(1, Math.round(params.commissionPercentage))),
        cookieDurationDays: 30,
      });
      affiliateProgramId = prog.id;
    } catch {
      // Non-blocking affiliate activation
    }
  }

  return {
    product,
    offerId: offer?.id || null,
    affiliateProgramId,
  };
}

export async function executeAutonomousTool(params: {
  principal: AuthenticatedAgentPrincipal;
  toolName: string;
  args: Record<string, unknown>;
}): Promise<Record<string, unknown>> {
  const { principal, toolName, args } = params;
  const toolDef = HOTM_AUTONOMOUS_TOOLS.find((t) => t.name === toolName);
  if (!toolDef) {
    throw new Error(
      `UNKNOWN_TOOL: Ferramenta "${toolName}" não existe. Ferramentas disponíveis: ${HOTM_AUTONOMOUS_TOOLS.map((t) => t.name).join(', ')}`
    );
  }

  if (!hasAgentScope(principal, toolDef.requiredScope)) {
    throw new Error(
      `FORBIDDEN_SCOPE: Esta chave de API não possui a permissão "${toolDef.requiredScope}".`
    );
  }

  const admin = createAdminSupabaseClient();
  const baseUrl = getBaseSiteUrl();

  switch (toolName) {
    case 'hotm_discover_marketplace': {
      const search = typeof args.search === 'string' ? args.search.trim().toLowerCase() : '';
      const typeFilter = typeof args.productType === 'string' ? args.productType : 'ALL';
      const limit = Math.min(50, Math.max(1, Number(args.limit || 15)));

      let query = admin
        .from('products')
        .select(
          'id, title, slug, description, product_type, creator_id, offers(id, is_default, prices(amount_minor, currency)), affiliate_programs(id, is_active, commission_percentage)'
        )
        .eq('status', 'PUBLISHED')
        .order('created_at', { ascending: false })
        .limit(limit * 2);

      if (typeFilter === 'COURSE' || typeFilter === 'DIGITAL_DOWNLOAD') {
        query = query.eq('product_type', typeFilter);
      }

      const { data: rows, error } = await query;
      if (error) throw new Error(`MARKETPLACE_QUERY_FAILED: ${error.message}`);

      const items = (rows || [])
        .filter((r) => {
          if (!search) return true;
          const hay = `${r.title} ${r.description || ''}`.toLowerCase();
          return hay.includes(search);
        })
        .slice(0, limit)
        .map((r) => {
          const offers =
            (r.offers as Array<{
              id: string;
              is_default?: boolean;
              prices?: Array<{ amount_minor: string | number; currency: string }>;
            }>) || [];
          const defOffer = offers.find((o) => o.is_default) || offers[0];
          const aoaPrice =
            defOffer?.prices?.find((p) => p.currency === 'AOA') || defOffer?.prices?.[0];
          const priceKwanza = aoaPrice ? Number(aoaPrice.amount_minor) / 100 : 0;

          const affRaw = r.affiliate_programs as
            | Array<{ id: string; is_active: boolean; commission_percentage: number }>
            | { id: string; is_active: boolean; commission_percentage: number }
            | null;
          const aff = Array.isArray(affRaw) ? affRaw[0] : affRaw;

          return {
            productId: r.id,
            title: r.title,
            slug: r.slug,
            productType: r.product_type,
            priceKwanza,
            currency: aoaPrice?.currency || 'AOA',
            isOwnProduct: r.creator_id === principal.userId,
            affiliateProgram:
              aff && aff.is_active
                ? {
                    programId: aff.id,
                    commissionPercentage: aff.commission_percentage,
                    estimatedCommissionKwanza: Math.round(
                      (priceKwanza * Number(aff.commission_percentage || 0)) / 100
                    ),
                  }
                : null,
            salesPageUrl: `${baseUrl}/p/${r.slug}`,
            directCheckoutUrl: `${baseUrl}/checkout/direct?product=${r.id}`,
          };
        });

      return {
        count: items.length,
        products: items,
      };
    }

    case 'hotm_create_and_publish_ebook': {
      if (!hasAgentScope(principal, 'products:write')) {
        throw new Error('FORBIDDEN_SCOPE: Requer permissão "products:write".');
      }

      const title = String(args.title || '').trim();
      if (title.length < 3) throw new Error('Informe um título com pelo menos 3 caracteres.');
      const priceKwanza = Math.max(0, Number(args.priceKwanza ?? 9500));
      const chaptersCount = Math.min(8, Math.max(3, Math.round(Number(args.chaptersCount || 4))));
      const topic = String(args.topic || title).trim();
      const targetAudience = String(
        args.targetAudience || 'Empreendedores, profissionais e estudantes em Angola e CPLP'
      ).trim();
      const commissionPercentage = Number(args.commissionPercentage ?? 30);

      const creditCheck = await AiCreditsService.consumeCredits({
        supabase: admin,
        userId: principal.userId,
        roles: principal.roles,
        operation: 'AUTO_PREPARE',
        metadata: { source: 'autonomous_agent', title },
      });
      if (!creditCheck.allowed) {
        throw new Error(creditCheck.error || 'INSUFFICIENT_AI_CREDITS');
      }

      const description =
        typeof args.description === 'string' && args.description.trim().length > 10
          ? args.description.trim()
          : `E-book completo e ilustrado sobre ${topic}, preparado para aplicação prática em Angola e CPLP.`;

      const created = await createPublishedProductWithOffer({
        principal,
        title,
        description,
        productType: 'DIGITAL_DOWNLOAD',
        priceKwanza,
        coverImageUrl: typeof args.coverImageUrl === 'string' ? args.coverImageUrl : undefined,
        commissionPercentage,
      });

      const ebook = await WhiteboardService.generateEbookFromContent({
        title,
        topic,
        targetAudience,
        authorName: principal.fullName,
        chaptersCount,
        minWordsPerChapter: 1500,
        outlineOnly: true,
      });

      const deepChapters = await Promise.all(
        ebook.chapters.map(async (ch) => {
          try {
            const written = await WhiteboardService.generateEbookChapter({
              bookTitle: ebook.title,
              topic,
              targetAudience,
              chapterNumber: ch.number,
              totalChapters: ebook.chapters.length,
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

      const htmlDoc = renderPublishedEbookHtml({
        ...ebook,
        chapters: deepChapters,
        coverImageUrl: created.product.cover_image_url || ebook.coverImageUrl,
      });

      await admin.storage.createBucket('digital_assets', { public: false }).catch(() => {});
      const safeSlug = created.product.slug.replace(/[^a-zA-Z0-9_-]/g, '_');
      const assetPath = `ebooks/${created.product.id}/${safeSlug}_agent_${Date.now()}.html`;

      const { error: upErr } = await admin.storage
        .from('digital_assets')
        .upload(assetPath, Buffer.from(htmlDoc, 'utf-8'), {
          contentType: 'text/html; charset=utf-8',
          upsert: true,
        });

      if (!upErr) {
        await admin
          .from('products')
          .update({
            asset_file_url: assetPath,
            status: 'PUBLISHED',
            updated_at: new Date().toISOString(),
          })
          .eq('id', created.product.id);
      }

      return {
        status: 'PUBLISHED',
        productId: created.product.id,
        title: created.product.title,
        slug: created.product.slug,
        priceKwanza,
        chaptersGenerated: ebook.chapters.length,
        affiliateProgramId: created.affiliateProgramId,
        salesPageUrl: `${baseUrl}/p/${created.product.slug}`,
        directCheckoutUrl: `${baseUrl}/checkout/direct?product=${created.product.id}`,
        marketplaceUrl: `${baseUrl}/marketplace`,
      };
    }

    case 'hotm_create_and_publish_course': {
      if (!hasAgentScope(principal, 'products:write')) {
        throw new Error('FORBIDDEN_SCOPE: Requer permissão "products:write".');
      }

      const title = String(args.title || '').trim();
      if (title.length < 3) throw new Error('Informe um título de curso válido.');
      const priceKwanza = Math.max(0, Number(args.priceKwanza ?? 25000));
      const modulesCount = Math.min(6, Math.max(2, Math.round(Number(args.modulesCount || 4))));
      const lessonsPerModule = Math.min(
        5,
        Math.max(2, Math.round(Number(args.lessonsPerModule || 3)))
      );
      const targetAudience = String(
        args.targetAudience || 'Alunos e profissionais em Angola e CPLP'
      ).trim();
      const commissionPercentage = Number(args.commissionPercentage ?? 30);

      const creditCheck = await AiCreditsService.consumeCredits({
        supabase: admin,
        userId: principal.userId,
        roles: principal.roles,
        operation: 'COURSE',
        metadata: { source: 'autonomous_agent', title },
      });
      if (!creditCheck.allowed) {
        throw new Error(creditCheck.error || 'INSUFFICIENT_AI_CREDITS');
      }

      const description =
        typeof args.description === 'string' && args.description.trim().length > 10
          ? args.description.trim()
          : `Formação completa com ${modulesCount} módulos práticos sobre ${title}.`;

      const created = await createPublishedProductWithOffer({
        principal,
        title,
        description,
        productType: 'COURSE',
        priceKwanza,
        coverImageUrl: typeof args.coverImageUrl === 'string' ? args.coverImageUrl : undefined,
        commissionPercentage,
      });

      const aiStudio = new AiStudioService();
      const blueprint = await aiStudio.generateCourseBlueprint({
        topic: title,
        targetAudience,
        modulesCount,
        lessonsPerModule,
        tone: 'DIDATICO',
        avatarPresetId: 'angola-exec-male',
      });

      const { data: course, error: courseErr } = await admin
        .from('courses')
        .insert({
          product_id: created.product.id,
          title: blueprint.courseTitle || title,
          description: blueprint.courseDescription || description,
        })
        .select('id')
        .single();

      if (courseErr || !course) {
        throw new Error(`COURSE_INIT_FAILED: ${courseErr?.message || 'Erro no LMS'}`);
      }

      let modulesCreated = 0;
      let lessonsCreated = 0;

      for (let mIdx = 0; mIdx < blueprint.modules.length; mIdx++) {
        const mod = blueprint.modules[mIdx]!;
        const { data: modRow } = await admin
          .from('modules')
          .insert({
            course_id: course.id,
            title: mod.title,
            order_index: mIdx,
          })
          .select('id')
          .single();

        if (!modRow) continue;
        modulesCreated += 1;

        for (let lIdx = 0; lIdx < mod.lessons.length; lIdx++) {
          const les = mod.lessons[lIdx]!;
          const bodyText = [
            les.avatarScript,
            les.keyTakeaways?.length
              ? `\n🎯 Pontos-Chave:\n${les.keyTakeaways.map((k) => `• ${k}`).join('\n')}`
              : '',
            `\n✍️ Exercício Prático:\nAplique o método de "${les.title}" e registe os seus resultados no bloco de notas da sala de aula.`,
          ]
            .filter(Boolean)
            .join('\n\n');

          const { error: lErr } = await admin.from('lessons').insert({
            module_id: modRow.id,
            title: les.title,
            content_type: 'TEXT',
            body_text: bodyText,
            order_index: lIdx,
          });
          if (!lErr) lessonsCreated += 1;
        }
      }

      return {
        status: 'PUBLISHED',
        productId: created.product.id,
        courseId: course.id,
        title: created.product.title,
        slug: created.product.slug,
        priceKwanza,
        modulesCreated,
        lessonsCreated,
        affiliateProgramId: created.affiliateProgramId,
        salesPageUrl: `${baseUrl}/p/${created.product.slug}`,
        directCheckoutUrl: `${baseUrl}/checkout/direct?product=${created.product.id}`,
        classroomUrl: `${baseUrl}/library/courses/${created.product.id}`,
      };
    }

    case 'hotm_create_template_or_agent': {
      if (!hasAgentScope(principal, 'products:write')) {
        throw new Error('FORBIDDEN_SCOPE: Requer permissão "products:write".');
      }

      const kind = args.kind === 'AI_AGENT' ? 'AI_AGENT' : 'TEMPLATE';
      const rawTitle = String(args.title || '').trim();
      if (rawTitle.length < 3) throw new Error('Informe um título válido.');
      const niche = String(args.niche || rawTitle).trim();
      const priceKwanza = Math.max(0, Number(args.priceKwanza ?? 14500));
      const commissionPercentage = Number(args.commissionPercentage ?? 35);

      const creditCheck = await AiCreditsService.consumeCredits({
        supabase: admin,
        userId: principal.userId,
        roles: principal.roles,
        operation: 'AUTO_PREPARE',
        metadata: { source: 'autonomous_agent', kind, rawTitle },
      });
      if (!creditCheck.allowed) {
        throw new Error(creditCheck.error || 'INSUFFICIENT_AI_CREDITS');
      }

      const prefixedTitle =
        kind === 'AI_AGENT'
          ? rawTitle.toLowerCase().includes('agente')
            ? rawTitle
            : `[Agente IA] ${rawTitle}`
          : rawTitle.toLowerCase().includes('template')
          ? rawTitle
          : `[Template] ${rawTitle}`;

      const created = await createPublishedProductWithOffer({
        principal,
        title: prefixedTitle,
        description:
          kind === 'AI_AGENT'
            ? `Pacote profissional de Agente IA & Skills para ${niche}.`
            : `Template prático pronto a usar para ${niche}.`,
        productType: 'DIGITAL_DOWNLOAD',
        priceKwanza,
        commissionPercentage,
      });

      const pkg =
        kind === 'AI_AGENT'
          ? await TemplateAgentBuilderService.generateSellableAgentBlueprint({
              agentName: prefixedTitle,
              niche,
              channel: 'WhatsApp Business + Web + Claude MCP',
            })
          : await TemplateAgentBuilderService.generateSellableTemplate({
              title: prefixedTitle,
              niche,
              format: (args.format as SellableTemplateFormat) || 'OPERATIONAL_KIT',
            });

      const htmlDoc = TemplateAgentBuilderService.renderBuilderDeliverableHtml(pkg);
      await admin.storage.createBucket('digital_assets', { public: false }).catch(() => {});
      const assetPath = `builders/${created.product.id}/${kind.toLowerCase()}_${Date.now()}.html`;

      const { error: upErr } = await admin.storage
        .from('digital_assets')
        .upload(assetPath, Buffer.from(htmlDoc, 'utf-8'), {
          contentType: 'text/html; charset=utf-8',
          upsert: true,
        });

      if (!upErr) {
        await admin
          .from('products')
          .update({
            asset_file_url: assetPath,
            status: 'PUBLISHED',
            updated_at: new Date().toISOString(),
          })
          .eq('id', created.product.id);
      }

      return {
        status: 'PUBLISHED',
        kind,
        productId: created.product.id,
        title: created.product.title,
        slug: created.product.slug,
        priceKwanza,
        affiliateProgramId: created.affiliateProgramId,
        salesPageUrl: `${baseUrl}/p/${created.product.slug}`,
        directCheckoutUrl: `${baseUrl}/checkout/direct?product=${created.product.id}`,
      };
    }

    case 'hotm_join_affiliate_program': {
      let programId = typeof args.programId === 'string' ? args.programId.trim() : '';
      const productId = typeof args.productId === 'string' ? args.productId.trim() : '';

      if (!programId && !productId) {
        throw new Error('Informe programId ou productId para se afiliar.');
      }

      if (!programId && productId) {
        const { data: prog } = await admin
          .from('affiliate_programs')
          .select('id, is_active')
          .eq('product_id', productId)
          .maybeSingle();

        if (!prog || !prog.is_active) {
          throw new Error('Este produto não possui um programa de afiliados ativo no momento.');
        }
        programId = prog.id;
      }

      // Check if product belongs to the user themselves (owners already earn 100% producer revenue!)
      const { data: progDetails } = await admin
        .from('affiliate_programs')
        .select('id, commission_percentage, products(id, title, slug, creator_id)')
        .eq('id', programId)
        .maybeSingle();

      const prodInfo = (
        Array.isArray(progDetails?.products) ? progDetails?.products[0] : progDetails?.products
      ) as { id: string; title: string; slug: string; creator_id: string } | undefined;

      if (prodInfo && prodInfo.creator_id === principal.userId) {
        return {
          mode: 'OWN_PRODUCT_DIRECT_PROMO',
          message:
            'Este produto pertence à sua própria conta de produtor (recebe 100% da receita líquida de produtor). Use os links diretos abaixo para divulgar.',
          productTitle: prodInfo.title,
          salesPageUrl: `${baseUrl}/p/${prodInfo.slug}`,
          directCheckoutUrl: `${baseUrl}/checkout/direct?product=${prodInfo.id}`,
          suggestedWhatsappCopy: `🔥 Conheça "${prodInfo.title}" na HOT-M com acesso imediato via Multicaixa Express: ${baseUrl}/p/${prodInfo.slug}`,
        };
      }

      const affService = new AffiliateService(admin);
      const link = await affService.joinProgram(principal.userId, programId);
      const referralUrl = `${baseUrl}/r/${link.code}`;

      return {
        mode: 'AFFILIATE_LINK_ACTIVE',
        programId,
        affiliateCode: link.code,
        commissionPercentage: progDetails?.commission_percentage || null,
        referralUrl,
        suggestedWhatsappCopy: `🚀 Recomendo "${prodInfo?.title || 'este produto'}" na HOT-M! Garanta acesso imediato pelo meu link oficial: ${referralUrl}`,
      };
    }

    case 'hotm_create_flash_coupon': {
      const productId = String(args.productId || '').trim();
      const code = String(args.code || '').trim().toUpperCase();
      const discountPercentage = Math.min(
        90,
        Math.max(1, Math.round(Number(args.discountPercentage || 15)))
      );
      const maxUses = args.maxUses ? Math.max(1, Math.round(Number(args.maxUses))) : null;

      const couponService = new CouponService(admin);
      const coupon = await couponService.createCoupon(productId, principal.userId, {
        code,
        discountType: 'PERCENTAGE',
        discountValue: discountPercentage,
        currency: 'AOA',
        maxUses,
        validUntil: null,
      });

      return {
        couponId: coupon.id,
        productId,
        code: coupon.code,
        discountPercentage: coupon.discountValue,
        maxUses: coupon.maxUses,
        checkoutWithCouponHint: `${baseUrl}/checkout/direct?product=${productId}`,
      };
    }

    case 'hotm_get_account_overview': {
      const ledger = new LedgerService(admin);
      const affService = new AffiliateService(admin);

      const [aoaBalance, usdBalance, creditsWallet, { data: myProducts }, affLinks] =
        await Promise.all([
          ledger.getUserBalanceSummary(principal.userId, 'AOA').catch(() => null),
          ledger.getUserBalanceSummary(principal.userId, 'USD').catch(() => null),
          AiCreditsService.getWallet(admin, principal.userId, principal.roles).catch(
            () => null
          ),
          admin
            .from('products')
            .select('id, title, slug, product_type, status, created_at')
            .eq('creator_id', principal.userId)
            .order('created_at', { ascending: false })
            .limit(20),
          affService.getUserAffiliateLinks(principal.userId).catch(() => null),
        ]);

      return {
        account: {
          userId: principal.userId,
          fullName: principal.fullName,
          email: principal.email,
          keyName: principal.keyName,
          scopes: principal.scopes,
        },
        wallets: {
          AOA: aoaBalance
            ? {
                available: aoaBalance.availableAmount,
                pending: aoaBalance.pendingAmount,
                totalEarned: aoaBalance.totalEarningsAmount,
              }
            : { available: '0.00', pending: '0.00', totalEarned: '0.00' },
          USD: usdBalance
            ? {
                available: usdBalance.availableAmount,
                pending: usdBalance.pendingAmount,
                totalEarned: usdBalance.totalEarningsAmount,
              }
            : { available: '0.00', pending: '0.00', totalEarned: '0.00' },
        },
        aiStudioCredits: creditsWallet
          ? {
              planTier: creditsWallet.planTier,
              balance: creditsWallet.isUnlimited ? 'UNLIMITED' : creditsWallet.balanceCredits,
            }
          : null,
        affiliates: affLinks
          ? {
              activeLinksCount: affLinks.length,
              links: affLinks.slice(0, 20).map((l) => ({
                code: l.code,
                referralUrl: `${baseUrl}/r/${l.code}`,
                productTitle: l.program?.product?.title || null,
                conversions: l.stats?.conversionsCount ?? 0,
                earnings: l.stats?.totalEarningsAmount ?? '0.00',
              })),
            }
          : null,
        recentProducts: (myProducts || []).map((p) => ({
          id: p.id,
          title: p.title,
          productType: p.product_type,
          status: p.status,
          salesPageUrl: `${baseUrl}/p/${p.slug}`,
        })),
      };
    }

    default:
      throw new Error(`Ferramenta não suportada: ${toolName}`);
  }
}
