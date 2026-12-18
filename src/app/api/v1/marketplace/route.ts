import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import {
  MAX_FIRST_PAGE_SPONSORED_SLOTS,
  selectFairFirstPageSponsoredIds,
  SponsorshipService,
} from '@/modules/marketing/sponsorship-service';

export interface MarketplaceProduct {
  id: string;
  rank?: number;
  title: string;
  slug: string;
  description: string;
  category: string;
  productType: 'COURSE' | 'DIGITAL_DOWNLOAD' | 'SAAS' | 'WEBSITE' | 'AI_AGENT' | 'SUBSCRIPTION';
  isSaas?: boolean;
  isBundle?: boolean;
  isFree?: boolean;
  isTemplate?: boolean;
  isAiAgent?: boolean;
  isNewLaunch?: boolean;
  coverImageUrl: string;
  creatorName: string;
  creatorAvatar?: string;
  temperature: number; // 0 a 150 graus Hotmart
  blueprintScore?: number; // 0 a 100% qualidade da ficha
  salesCount?: number;
  affiliateCommissionPercent?: number;
  affiliateProgramId?: string;
  rating: number;
  reviewCount: number;
  guaranteeDays: number;
  badge?: string;
  priceAmountMinor: string;
  priceFormatted: string;
  currency: string;
  offerId?: string;
  features: string[];
  modulesCount?: number;
  durationHours?: number;
  createdAt?: string;
  isCurated?: boolean;
  isSponsored?: boolean;
  isPermanentSponsored?: boolean;
  sponsorshipPriority?: number;
}

// Catálogo curado de alta conversão para o mercado angolano e internacional
const CURATED_SHOWCASE_PRODUCTS: MarketplaceProduct[] = [
  {
    id: 'a0000001-0000-0000-0000-000000000001',
    title: 'Mestrado em Tráfego Pago & Vendas no Multicaixa Express',
    slug: 'mestrado-trafego-pago-multicaixa',
    description: 'Aprenda a estruturar campanhas no Facebook, Instagram e TikTok Ads com conversão direta para pagamentos Multicaixa Express e referência ProxyPay em Angola.',
    category: 'MARKETING',
    productType: 'COURSE',
    coverImageUrl: 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=800&auto=format&fit=crop&q=80',
    creatorName: 'Manuel dos Santos',
    temperature: 150,
    rating: 4.9,
    reviewCount: 428,
    guaranteeDays: 7,
    badge: '🔥 MAIS VENDIDO (150°)',
    priceAmountMinor: '3500000',
    priceFormatted: '35.000 Kz',
    currency: 'AOA',
    features: [
      'Configuração passo a passo do Pixel com Multicaixa',
      'Funis de WhatsApp com alta taxa de conversão',
      'Modelos prontos de anúncios para Luanda e províncias',
      'Acesso vitalício + Certificado de Conclusão',
    ],
    modulesCount: 8,
    durationHours: 24,
    isCurated: true,
  },
  {
    id: 'a0000001-0000-0000-0000-000000000002',
    title: 'Guia Definitivo de Importação da China para Angola',
    slug: 'guia-importacao-china-angola',
    description: 'Manual prático e direto para importar mercadorias do Alibaba, Taobao e 1688 para Luanda com frete marítimo e aéreo seguro sem taxas abusivas.',
    category: 'BUSINESS',
    productType: 'DIGITAL_DOWNLOAD',
    coverImageUrl: 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?w=800&auto=format&fit=crop&q=80',
    creatorName: 'Esperança Chitula',
    temperature: 120,
    rating: 4.8,
    reviewCount: 312,
    guaranteeDays: 14,
    badge: '⭐ DESTAQUE',
    priceAmountMinor: '1850000',
    priceFormatted: '18.500 Kz',
    currency: 'AOA',
    features: [
      'Lista de 40 fornecedores verificados em Guangzhou e Yiwu',
      'Planilha de cálculo de frete, desalfandegamento e lucro',
      'Como pagar em Yuan ou Dólar sem burocracia bancária',
      'Grupo exclusivo no Telegram para networking de importadores',
    ],
    modulesCount: 5,
    durationHours: 12,
    isCurated: true,
  },
  {
    id: 'a0000001-0000-0000-0000-000000000003',
    title: 'Finanças Pessoais & Investimentos em Títulos do Tesouro (BODIVA)',
    slug: 'financas-investimentos-bodiva',
    description: 'Descubra como proteger suas economias da inflação e gerar renda passiva com Obrigações e Bilhetes do Tesouro na Bolsa de Dívida e Valores de Angola.',
    category: 'FINANCE',
    productType: 'COURSE',
    coverImageUrl: 'https://images.unsplash.com/photo-1590283603385-17ffb3a7f29f?w=800&auto=format&fit=crop&q=80',
    creatorName: 'Dr. Afonso Viana, CFA',
    temperature: 140,
    rating: 4.95,
    reviewCount: 580,
    guaranteeDays: 7,
    badge: '💎 RECOMENDADO',
    priceAmountMinor: '4500000',
    priceFormatted: '45.000 Kz',
    currency: 'AOA',
    features: [
      'Como abrir conta de custódia num banco comercial em Angola',
      'Comparativo de rentabilidade BTs x OTs x Depósitos a Prazo',
      'Calculadora automática de juros líquidos e amortizações',
      'Sessões de mentoria gravadas com analistas de mercado',
    ],
    modulesCount: 6,
    durationHours: 18,
    isCurated: true,
  },
  {
    id: 'a0000001-0000-0000-0000-000000000004',
    title: 'Desenvolvedor Full Stack Moderno: Next.js, Node & IA',
    slug: 'desenvolvedor-fullstack-nextjs-ia',
    description: 'Do zero ao mercado internacional. Construa aplicações completas com TypeScript, bancos SQL e inteligência artificial para clientes no exterior.',
    category: 'TECH',
    productType: 'COURSE',
    coverImageUrl: 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?w=800&auto=format&fit=crop&q=80',
    creatorName: 'Kiluange Baptista',
    temperature: 95,
    rating: 4.9,
    reviewCount: 189,
    guaranteeDays: 7,
    badge: '🚀 NOVO LANÇAMENTO',
    priceAmountMinor: '5000000',
    priceFormatted: '50.000 Kz',
    currency: 'AOA',
    features: [
      'Projetos reais para portfólio no GitHub',
      'Preparação para entrevistas remotas em empresas globais',
      'Integração de APIs de pagamento e Webhooks',
      'Comunidade no Discord com mentores seniores',
    ],
    modulesCount: 12,
    durationHours: 60,
    isCurated: true,
  },
  {
    id: 'a0000001-0000-0000-0000-000000000005',
    title: 'E-book: Redação de Propostas e Licitações em Angola',
    slug: 'redacao-propostas-licitacoes-angola',
    description: 'Metodologia testada para empresas e consultores que desejam vencer concursos públicos e privados de prestação de serviços no país.',
    category: 'BUSINESS',
    productType: 'DIGITAL_DOWNLOAD',
    coverImageUrl: 'https://images.unsplash.com/photo-1450133064473-71024230f91b?w=800&auto=format&fit=crop&q=80',
    creatorName: 'Dra. Neusa Gonçalves',
    temperature: 80,
    rating: 4.7,
    reviewCount: 94,
    guaranteeDays: 7,
    badge: '📚 E-BOOK',
    priceAmountMinor: '1200000',
    priceFormatted: '12.000 Kz',
    currency: 'AOA',
    features: [
      'Modelos editáveis de propostas técnicas e financeiras em Word',
      'Checklist de documentação jurídica e fiscal obrigatória',
      'Técnicas de precificação estratégica de serviços',
    ],
    modulesCount: 4,
    durationHours: 6,
    isCurated: true,
  },
  {
    id: 'a0000001-0000-0000-0000-000000000006',
    title: 'Inglês para Negócios & Entrevistas Internacionais',
    slug: 'ingles-para-negocios-entrevistas',
    description: 'Desenvolva fluência corporativa, escreva emails formais de alta persuasão e passe em entrevistas de trabalho para trabalhar remotamente recebendo em moeda forte.',
    category: 'EDUCATION',
    productType: 'COURSE',
    coverImageUrl: 'https://images.unsplash.com/photo-1522202176988-66273c2fd55f?w=800&auto=format&fit=crop&q=80',
    creatorName: 'Teacher Wilson Matamba',
    temperature: 110,
    rating: 4.85,
    reviewCount: 240,
    guaranteeDays: 7,
    badge: '⭐ POPULAR',
    priceAmountMinor: '2800000',
    priceFormatted: '28.000 Kz',
    currency: 'AOA',
    features: [
      'Simulações reais de entrevistas com feedback individual',
      'Vocabulário executivo para reuniões e negociações',
      'Áudios para treino diário de pronúncia e escuta',
      'Certificado de fluência empresarial',
    ],
    modulesCount: 10,
    durationHours: 35,
    isCurated: true,
  },
];

const PUBLIC_CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Cache-Control': 'no-store, max-age=0',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: PUBLIC_CORS_HEADERS });
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search')?.toLowerCase().trim() || '';
    const category = searchParams.get('category')?.toUpperCase().trim() || 'ALL';
    const productType = searchParams.get('type')?.toUpperCase().trim() || 'ALL';
    const sort = searchParams.get('sort')?.toLowerCase().trim() || 'trending';
    const refCode = searchParams.get('ref')?.trim() || '';
    const limitParam = Number(searchParams.get('limit') || 0);

    const supabase = await createServerSupabaseClient();
    const readDb = getAdminOrFallbackClient(supabase);

    // Buscar produtos reais cadastrados no Supabase com ofertas ativas
    let dbProducts: MarketplaceProduct[] = [];
    const sponsorshipService = new SponsorshipService(readDb);
    const activeSponsoredTiers = await sponsorshipService
      .listActiveSponsoredProductTiers()
      .catch(() => new Map<string, { planType: string; isPermanent: boolean; priority: number }>());
    const fairPage1SponsoredIds = selectFairFirstPageSponsoredIds(
      activeSponsoredTiers,
      MAX_FIRST_PAGE_SPONSORED_SLOTS
    );

    try {
      let { data, error } = await readDb
        .from('products')
        .select(`
          id,
          title,
          slug,
          description,
          product_type,
          status,
          cover_image_url,
          created_at,
          creator_id,
          offers(
            id,
            is_default,
            is_active,
            prices(amount_minor, currency)
          ),
          user_profiles(
            full_name
          )
        `)
        .eq('status', 'PUBLISHED')
        .order('created_at', { ascending: false });

      if (error || !data) {
        const fb = await supabase
          .from('products')
          .select(`
            id,
            title,
            slug,
            description,
            product_type,
            status,
            cover_image_url,
            created_at,
            creator_id,
            offers(
              id,
              is_default,
              is_active,
              prices(amount_minor, currency)
            ),
            user_profiles(
              full_name
            )
          `)
          .eq('status', 'PUBLISHED')
          .order('created_at', { ascending: false });
        data = fb.data;
        error = fb.error;
      }

      if (!error && data) {
        const productIds = data.map((p) => p.id);
        const salesAllMap = new Map<string, number>();
        const sales30dMap = new Map<string, number>();
        const ratingMap = new Map<string, { sum: number; count: number }>();
        const affMap = new Map<string, { percent: number; programId: string }>();

        if (productIds.length > 0) {
          const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

          const [itemsRes, reviewsRes, affRes] = await Promise.all([
            readDb
              .from('order_items')
              .select('product_id, quantity, orders!inner(status, created_at)')
              .in('product_id', productIds),
            readDb
              .from('product_reviews')
              .select('product_id, rating')
              .in('product_id', productIds),
            readDb
              .from('affiliate_programs')
              .select('id, product_id, commission_percentage, is_active')
              .in('product_id', productIds)
              .eq('is_active', true),
          ]);

          for (const row of itemsRes.data || []) {
            const ord = Array.isArray(row.orders) ? row.orders[0] : row.orders;
            if (!ord || ord.status !== 'PAID') continue;
            const qty = Number(row.quantity || 1);
            salesAllMap.set(row.product_id, (salesAllMap.get(row.product_id) || 0) + qty);
            if (ord.created_at && ord.created_at >= thirtyDaysAgo) {
              sales30dMap.set(row.product_id, (sales30dMap.get(row.product_id) || 0) + qty);
            }
          }

          for (const rev of reviewsRes.data || []) {
            const cur = ratingMap.get(rev.product_id) || { sum: 0, count: 0 };
            cur.sum += Number(rev.rating || 0);
            cur.count += 1;
            ratingMap.set(rev.product_id, cur);
          }

          for (const af of affRes.data || []) {
            affMap.set(af.product_id, {
              percent: Number(af.commission_percentage || 0),
              programId: af.id,
            });
          }
        }

        // Filtrar apenas produtos com oferta ativa e preço real explícito (ZERO fallback artificial de 25.000 Kz!)
        const commerciallyValidRows = data.filter((p) => {
          type OfferCheck = {
            id: string;
            is_default: boolean;
            is_active: boolean;
            prices?: Array<{ amount_minor: string | number | null; currency: string; is_active?: boolean }>;
          };
          const offers = (p.offers as unknown as OfferCheck[]) || [];
          const activeOffer =
            offers.find((o) => o.is_active && o.is_default) || offers.find((o) => o.is_active);
          const priceObj = activeOffer?.prices?.find((pr) => pr.is_active !== false) || activeOffer?.prices?.[0];
          if (!activeOffer || !priceObj || priceObj.amount_minor === null || priceObj.amount_minor === undefined) {
            return false;
          }
          const amt = Number(priceObj.amount_minor);
          return Number.isFinite(amt) && amt >= 0;
        });

        dbProducts = commerciallyValidRows.map((p) => {
          type OfferItem = { id: string; is_default: boolean; is_active: boolean; prices?: Array<{ amount_minor: string; currency: string; is_active?: boolean }> };
          const offers = (p.offers as unknown as OfferItem[]) || [];
          const activeOffer =
            offers.find((o) => o.is_active && o.is_default) || offers.find((o) => o.is_active);
          const priceObj = activeOffer?.prices?.find((pr) => pr.is_active !== false) || activeOffer?.prices?.[0];
          const rawAmountMinor = String(priceObj!.amount_minor);
          const currency = priceObj?.currency || 'AOA';
          const major = Number(rawAmountMinor) / 100;
          const isFree =
            Number(rawAmountMinor) === 0 ||
            p.title.toLowerCase().includes('[grátis]') ||
            p.slug.toLowerCase().startsWith('gratis-');
          const isBundle =
            p.title.toLowerCase().includes('[combo') || p.slug.toLowerCase().startsWith('combo-');
          const formatted = isFree
            ? 'GRÁTIS'
            : `${major.toLocaleString('pt-AO')} ${currency === 'AOA' ? 'Kz' : currency}`;
          const profile = p.user_profiles as unknown as { full_name?: string } | null;
          const sponsorTier = fairPage1SponsoredIds.has(p.id)
            ? activeSponsoredTiers.get(p.id)
            : undefined;
          const isSponsored = Boolean(sponsorTier);
          const isPermanentSponsored = Boolean(sponsorTier?.isPermanent);
          const sponsorshipPriority = sponsorTier?.priority ?? 0;
          const isSaas =
            p.product_type === 'SAAS' ||
            p.product_type === 'WEBSITE' ||
            p.product_type === 'SUBSCRIPTION' ||
            p.title.toLowerCase().includes('saas') ||
            p.slug.toLowerCase().includes('saas');
          const isTemplate =
            p.title.toLowerCase().includes('[template') ||
            p.slug.toLowerCase().startsWith('template-') ||
            p.title.toLowerCase().includes('template') ||
            p.title.toLowerCase().includes('planilha');
          const isAiAgent =
            p.product_type === 'AI_AGENT' ||
            p.title.toLowerCase().includes('[agente') ||
            p.slug.toLowerCase().startsWith('agente-') ||
            p.title.toLowerCase().includes('agente ia') ||
            p.title.toLowerCase().includes('skills');

          const salesCount = salesAllMap.get(p.id) || 0;
          const sales30d = sales30dMap.get(p.id) || 0;
          const revInfo = ratingMap.get(p.id);
          const avgRating = revInfo && revInfo.count > 0 ? Number((revInfo.sum / revInfo.count).toFixed(1)) : 5.0;
          const reviewCount = revInfo?.count || 0;
          const aff = affMap.get(p.id);

          // Hotmart-style Blueprint Completeness (0-100%)
          let blueprint = 40;
          if (p.cover_image_url) blueprint += 20;
          if (p.description && p.description.length >= 60) blueprint += 20;
          if (activeOffer) blueprint += 20;

          // Boost automático de lançamento para produtos novos (72h = +45°, 4-7 dias = +25°)
          const ageMs = p.created_at ? Date.now() - new Date(p.created_at).getTime() : Number.POSITIVE_INFINITY;
          const isFresh72h = Number.isFinite(ageMs) && ageMs >= 0 && ageMs <= 72 * 60 * 60 * 1000;
          const isNewLaunch = Number.isFinite(ageMs) && ageMs >= 0 && ageMs <= 7 * 24 * 60 * 60 * 1000;
          const launchBoost = isFresh72h ? 45 : isNewLaunch ? 25 : 0;

          // Hotmart-style Temperature (0° to 150°)
          const computedTemp = Math.min(
            150,
            Math.max(
              15,
              sales30d * 10 +
                salesCount * 3 +
                Math.round(avgRating * 4) +
                (aff ? 10 : 0) +
                (isSponsored ? 30 : 0) +
                launchBoost
            )
          );

          const inferredCategory =
            p.title.toLowerCase().includes('tráfego') || p.title.toLowerCase().includes('whatsapp') || p.title.toLowerCase().includes('viral')
              ? 'MARKETING'
              : p.title.toLowerCase().includes('finança') || p.title.toLowerCase().includes('bodiva') || p.title.toLowerCase().includes('contabilidade')
              ? 'FINANCE'
              : p.title.toLowerCase().includes('ia') || p.title.toLowerCase().includes('full stack') || p.title.toLowerCase().includes('excel') || isSaas
              ? 'TECH'
              : p.title.toLowerCase().includes('inglês')
              ? 'EDUCATION'
              : 'BUSINESS';

          return {
            id: p.id,
            title: p.title,
            slug: p.slug,
            description: p.description || 'Produto oficial HOT-M disponível com entrega instantânea.',
            category: inferredCategory,
            productType: (
              ['COURSE', 'DIGITAL_DOWNLOAD', 'SAAS', 'WEBSITE', 'AI_AGENT', 'SUBSCRIPTION'].includes(
                String(p.product_type)
              )
                ? p.product_type
                : 'DIGITAL_DOWNLOAD'
            ) as MarketplaceProduct['productType'],
            isSaas,
            isBundle,
            isFree,
            isTemplate,
            isAiAgent,
            isNewLaunch,
            coverImageUrl: p.cover_image_url || 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800&auto=format&fit=crop&q=80',
            creatorName: profile?.full_name || 'Produtor HOT-M',
            temperature: computedTemp,
            blueprintScore: blueprint,
            salesCount,
            affiliateCommissionPercent: aff?.percent,
            affiliateProgramId: aff?.programId,
            rating: avgRating,
            reviewCount,
            guaranteeDays: 7,
            badge: isPermanentSponsored
              ? '👑 1.ª PÁGINA PERMANENTE'
              : isSponsored
              ? '⭐ 1.ª PÁGINA PATROCINADO'
              : isFree
              ? '🎁 GRÁTIS (0 KZ)'
              : isBundle
              ? '📦 COMBO ECONOMIA'
              : isAiAgent
              ? '🤖 AGENTE IA & SKILLS'
              : isTemplate
              ? '🧩 TEMPLATE PRONTO'
              : isSaas
              ? isNewLaunch
                ? '🆕 NOVO SAAS'
                : '🚀 SAAS ASSINATURA'
              : isNewLaunch
              ? '🆕 NOVO LANÇAMENTO'
              : salesCount >= 5
              ? `🔥 MAIS QUENTE (${computedTemp}°)`
              : '✨ OFICIAL HOT-M',
            priceAmountMinor: rawAmountMinor,
            priceFormatted: formatted,
            currency,
            offerId: activeOffer?.id,
            createdAt: p.created_at,
            features: [
              'Acesso imediato pós-pagamento Multicaixa',
              'Garantia de 7 dias com devolução total',
              'Suporte direto do produtor na plataforma',
            ],
            isCurated: false,
            isSponsored,
            isPermanentSponsored,
            sponsorshipPriority,
          };
        });
      }
    } catch {
      // Fallback em caso de erro silencioso no supabase query
      dbProducts = [];
    }

    // Combinar produtos do banco com o catálogo curado sem duplicados (produtos reais substituem os de demonstração)
    const dbIds = new Set(dbProducts.map((p) => p.id));
    const dbSlugs = new Set(dbProducts.map((p) => p.slug));
    const remainingCurated = CURATED_SHOWCASE_PRODUCTS.filter(
      (c) => !dbIds.has(c.id) && !dbSlugs.has(c.slug)
    );
    let allProducts = [...dbProducts, ...remainingCurated];

    // 1. Filtrar por busca (search)
    if (search) {
      allProducts = allProducts.filter(
        (p) =>
          p.title.toLowerCase().includes(search) ||
          p.description.toLowerCase().includes(search) ||
          p.creatorName.toLowerCase().includes(search)
      );
    }

    // 2. Filtrar por categoria
    if (category && category !== 'ALL') {
      allProducts = allProducts.filter((p) => p.category === category);
    }

    // 3. Filtrar por tipo (suporta SAAS, BUNDLE, FREE, TEMPLATE e AI_AGENT!)
    if (productType && productType !== 'ALL') {
      if (productType === 'SAAS') {
        allProducts = allProducts.filter((p) => Boolean(p.isSaas));
      } else if (productType === 'BUNDLE') {
        allProducts = allProducts.filter((p) => Boolean(p.isBundle));
      } else if (productType === 'FREE') {
        allProducts = allProducts.filter((p) => Boolean(p.isFree));
      } else if (productType === 'TEMPLATE') {
        allProducts = allProducts.filter((p) => Boolean(p.isTemplate));
      } else if (productType === 'AI_AGENT') {
        allProducts = allProducts.filter((p) => Boolean(p.isAiAgent));
      } else if (productType === 'NEW') {
        allProducts = allProducts.filter((p) => Boolean(p.isNewLaunch));
      } else {
        allProducts = allProducts.filter((p) => p.productType === productType);
      }
    }

    // 4. Ordenação Hotmart (Patrocinados 1.ª Página por prioridade: Permanente > Semanas > Dias > Horas)
    allProducts.sort((a, b) => {
      if (sort !== 'bestsellers' && sort !== 'price_asc' && sort !== 'price_desc' && sort !== 'newest') {
        const prioDiff = (b.sponsorshipPriority || 0) - (a.sponsorshipPriority || 0);
        if (prioDiff !== 0) return prioDiff;
        if (a.isSponsored && !b.isSponsored) return -1;
        if (!a.isSponsored && b.isSponsored) return 1;
      }

      const aIsReal = !a.isCurated;
      const bIsReal = !b.isCurated;
      if (aIsReal && !bIsReal) return -1;
      if (!aIsReal && bIsReal) return 1;

      if (sort === 'bestsellers') {
        const diff = (b.salesCount || 0) - (a.salesCount || 0);
        if (diff !== 0) return diff;
        return b.temperature - a.temperature;
      } else if (sort === 'trending') {
        return b.temperature - a.temperature;
      } else if (sort === 'rating') {
        return b.rating - a.rating;
      } else if (sort === 'commission') {
        return (b.affiliateCommissionPercent || 0) - (a.affiliateCommissionPercent || 0);
      } else if (sort === 'newest') {
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      } else if (sort === 'price_asc') {
        return Number(a.priceAmountMinor) - Number(b.priceAmountMinor);
      } else if (sort === 'price_desc') {
        return Number(b.priceAmountMinor) - Number(a.priceAmountMinor);
      }
      return 0;
    });

    // Atribui posição exata no ranking (#1 até ao último produto) e URLs de checkout para parceiros/apps
    let finalProducts = allProducts.map((p, idx) => {
      const baseCheckout = `/checkout/direct?productId=${encodeURIComponent(p.id)}`;
      const checkoutUrl = refCode
        ? `${baseCheckout}&ref=${encodeURIComponent(refCode)}`
        : baseCheckout;
      return {
        ...p,
        rank: idx + 1,
        checkoutUrl,
      };
    });

    if (limitParam > 0 && Number.isFinite(limitParam)) {
      finalProducts = finalProducts.slice(0, Math.min(limitParam, 100));
    }

    return NextResponse.json(
      {
        success: true,
        apiVersion: 'v1',
        provider: 'HOT-M',
        affiliateRef: refCode || null,
        total: finalProducts.length,
        categories: [
          { key: 'ALL', label: 'Todos os Nichos' },
          { key: 'BUSINESS', label: 'Negócios & Empreendedorismo' },
          { key: 'MARKETING', label: 'Marketing & Vendas' },
          { key: 'FINANCE', label: 'Finanças & Investimentos' },
          { key: 'TECH', label: 'Tecnologia & IA' },
          { key: 'EDUCATION', label: 'Idiomas & Educação' },
        ],
        products: finalProducts,
      },
      { headers: PUBLIC_CORS_HEADERS }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao carregar o Hotplace';
    return NextResponse.json({ error: message }, { status: 500, headers: PUBLIC_CORS_HEADERS });
  }
}
