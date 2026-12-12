import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { createAdminSupabaseClient } from '@/core/database/supabase-admin';
import { PricingEngine } from '@/modules/pricing/pricing-engine';
import { CurrencyCode } from '@/core/fintech/money';

const instantCheckoutSchema = z.object({
  productId: z.string().uuid('ID do produto inválido'),
  offerId: z.string().uuid().optional().nullable(),
  currency: z.enum(['AOA', 'USD', 'EUR']).optional().default('AOA'),
  couponCode: z.string().max(40).optional(),
});

// Preços oficiais server-side (INV-001) para os produtos da vitrine curada
const CURATED_CANONICAL_CATALOG: Record<
  string,
  {
    title: string;
    slug: string;
    description: string;
    productType: 'COURSE' | 'DIGITAL_DOWNLOAD';
    coverImageUrl: string;
    amountMinor: string;
    currency: CurrencyCode;
  }
> = {
  'a0000001-0000-0000-0000-000000000001': {
    title: 'Mestrado em Tráfego Pago & Vendas no Multicaixa Express',
    slug: 'mestrado-trafego-pago-multicaixa',
    description:
      'Aprenda a estruturar campanhas no Facebook, Instagram e TikTok Ads com conversão direta para pagamentos Multicaixa Express e referência ProxyPay em Angola.',
    productType: 'COURSE',
    coverImageUrl:
      'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=800&auto=format&fit=crop&q=80',
    amountMinor: '3500000',
    currency: 'AOA',
  },
  'a0000001-0000-0000-0000-000000000002': {
    title: 'Guia Definitivo de Importação da China para Angola',
    slug: 'guia-importacao-china-angola',
    description:
      'Manual prático e direto para importar mercadorias do Alibaba, Taobao e 1688 para Luanda com frete marítimo e aéreo seguro sem taxas abusivas.',
    productType: 'DIGITAL_DOWNLOAD',
    coverImageUrl:
      'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?w=800&auto=format&fit=crop&q=80',
    amountMinor: '1850000',
    currency: 'AOA',
  },
  'a0000001-0000-0000-0000-000000000003': {
    title: 'Finanças Pessoais & Investimentos em Títulos do Tesouro (BODIVA)',
    slug: 'financas-investimentos-bodiva',
    description:
      'Descubra como proteger suas economias da inflação e gerar renda passiva com Obrigações e Bilhetes do Tesouro na Bolsa de Dívida e Valores de Angola.',
    productType: 'COURSE',
    coverImageUrl:
      'https://images.unsplash.com/photo-1590283603385-17ffb3a7f29f?w=800&auto=format&fit=crop&q=80',
    amountMinor: '2500000',
    currency: 'AOA',
  },
  'a0000001-0000-0000-0000-000000000004': {
    title: 'Automação de Negócios e Atendimento com Inteligência Artificial (WhatsApp + IA)',
    slug: 'automacao-negocios-ia-whatsapp',
    description:
      'Crie assistentes virtuais de vendas 24/7 no WhatsApp para responder clientes angolanos, enviar tabelas de preços e fechar pedidos automaticamente.',
    productType: 'COURSE',
    coverImageUrl:
      'https://images.unsplash.com/photo-1677442136019-21780ecad995?w=800&auto=format&fit=crop&q=80',
    amountMinor: '4200000',
    currency: 'AOA',
  },
  'a0000001-0000-0000-0000-000000000005': {
    title: 'Inglês para Negócios e Entrevistas Internacionais',
    slug: 'ingles-para-negocios-entrevistas',
    description:
      'Desenvolva fluência corporativa, escreva emails formais de alta persuasão e passe em entrevistas de trabalho para trabalhar remotamente recebendo em moeda forte.',
    productType: 'COURSE',
    coverImageUrl:
      'https://images.unsplash.com/photo-1522202176988-66273c2fd55f?w=800&auto=format&fit=crop&q=80',
    amountMinor: '2800000',
    currency: 'AOA',
  },
};

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = instantCheckoutSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: 'Parâmetros de compra inválidos' }, { status: 400 });
    }

    const { productId, currency, couponCode } = parsed.data;
    const cleanCoupon = couponCode?.trim().toUpperCase() || undefined;
    let resolvedOfferId = parsed.data.offerId || null;

    const supabaseAdmin = createAdminSupabaseClient();
    const pricingEngine = new PricingEngine(supabaseAdmin);

    const buildQuoteWithCouponFallback = async (offerId: string) => {
      if (cleanCoupon) {
        try {
          const q = await pricingEngine.calculateQuote({
            offerId,
            currency,
            couponCode: cleanCoupon,
            orderBumpOfferIds: [],
          });
          return { quote: q, couponApplied: Boolean(q.appliedCoupon), couponWarning: null };
        } catch {
          const q = await pricingEngine.calculateQuote({
            offerId,
            currency,
            orderBumpOfferIds: [],
          });
          return {
            quote: q,
            couponApplied: false,
            couponWarning: `Cupom "${cleanCoupon}" inválido ou expirado (preço normal mantido).`,
          };
        }
      }
      const q = await pricingEngine.calculateQuote({
        offerId,
        currency,
        orderBumpOfferIds: [],
      });
      return { quote: q, couponApplied: false, couponWarning: null };
    };

    // 1. Se já temos offerId, tenta gerar cotação diretamente
    if (resolvedOfferId) {
      try {
        const resQuote = await buildQuoteWithCouponFallback(resolvedOfferId);
        return NextResponse.json({
          success: true,
          quoteId: resQuote.quote.quoteId,
          totalAmount: resQuote.quote.totalAmount,
          couponApplied: resQuote.couponApplied,
          couponWarning: resQuote.couponWarning,
        });
      } catch {
        resolvedOfferId = null;
      }
    }

    // 2. Verifica se o produto já existe no banco (com ou sem oferta)
    let { data: dbProduct } = await supabaseAdmin
      .from('products')
      .select('id, status, offers(id, is_active, is_default)')
      .eq('id', productId)
      .maybeSingle();

    const curated = CURATED_CANONICAL_CATALOG[productId];

    // 3. Se for produto da vitrine curada e ainda não estiver no banco, cria automaticamente sob o criador principal
    if (!dbProduct && curated) {
      const { data: firstCreator } = await supabaseAdmin
        .from('user_profiles')
        .select('id')
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle();

      if (!firstCreator) {
        return NextResponse.json(
          { error: 'Nenhum produtor cadastrado na plataforma ainda.' },
          { status: 400 }
        );
      }

      const { data: insertedProd, error: insertProdErr } = await supabaseAdmin
        .from('products')
        .upsert(
          {
            id: productId,
            creator_id: firstCreator.id,
            title: curated.title,
            slug: curated.slug,
            description: curated.description,
            product_type: curated.productType,
            status: 'PUBLISHED',
            cover_image_url: curated.coverImageUrl,
          },
          { onConflict: 'id' }
        )
        .select('id, status')
        .single();

      if (insertProdErr || !insertedProd) {
        throw new Error(`Falha ao preparar produto: ${insertProdErr?.message || 'Erro'}`);
      }

      dbProduct = { ...insertedProd, offers: [] };
    }

    if (!dbProduct) {
      // Fallback para leitura pública caso admin não localize
      const supabase = await createServerSupabaseClient();
      const { data: pubProd } = await supabase
        .from('products')
        .select('id, status, offers(id, is_active, is_default)')
        .eq('id', productId)
        .maybeSingle();

      if (!pubProd) {
        return NextResponse.json({ error: 'Produto não encontrado para checkout.' }, { status: 404 });
      }
      dbProduct = pubProd;
    }

    // 4. Garante que exista uma oferta ativa e um preço configurado
    const existingOffers =
      (dbProduct.offers as unknown as Array<{ id: string; is_active: boolean; is_default: boolean }>) || [];
    const activeOffer = existingOffers.find((o) => o.is_active && o.is_default) || existingOffers[0];

    if (activeOffer) {
      resolvedOfferId = activeOffer.id;
    } else {
      const { data: newOffer, error: offerErr } = await supabaseAdmin
        .from('offers')
        .insert({
          product_id: dbProduct.id,
          name: 'Oferta Principal HOT-M',
          is_default: true,
          is_active: true,
        })
        .select('id')
        .single();

      if (offerErr || !newOffer) {
        throw new Error(`Falha ao preparar oferta: ${offerErr?.message || 'Erro'}`);
      }
      resolvedOfferId = newOffer.id;
    }

    // Garante preço na moeda solicitada
    const { data: existingPrice } = await supabaseAdmin
      .from('prices')
      .select('id')
      .eq('offer_id', resolvedOfferId)
      .eq('currency', currency)
      .maybeSingle();

    if (!existingPrice) {
      const canonicalMinor = curated ? curated.amountMinor : '2500000';
      await supabaseAdmin.from('prices').insert({
        offer_id: resolvedOfferId,
        currency,
        amount_minor: canonicalMinor,
        is_active: true,
      });
    }

    // 5. Gera cotação oficial (INV-001) e retorna quoteId para redirecionar ao Checkout!
    if (!resolvedOfferId) {
      throw new Error('Não foi possível resolver a oferta do produto.');
    }

    const resQuote = await buildQuoteWithCouponFallback(resolvedOfferId);

    return NextResponse.json({
      success: true,
      quoteId: resQuote.quote.quoteId,
      totalAmount: resQuote.quote.totalAmount,
      couponApplied: resQuote.couponApplied,
      couponWarning: resQuote.couponWarning,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao iniciar checkout instantâneo';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
