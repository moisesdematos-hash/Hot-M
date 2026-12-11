import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { SalesPageService } from '@/modules/sales-pages/sales-page-service';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const supabase = await createServerSupabaseClient();

    const { data: product, error } = await supabase
      .from('products')
      .select(`
        id,
        title,
        slug,
        description,
        product_type,
        cover_image_url,
        user_profiles(full_name),
        offers(id, is_default, is_active, prices(amount_minor, currency))
      `)
      .eq('slug', slug)
      .maybeSingle();

    if (error || !product) {
      return NextResponse.json({ error: 'Página de vendas não encontrada.' }, { status: 404 });
    }

    const { data: customPage } = await supabase
      .from('product_sales_pages')
      .select('*')
      .eq('product_id', product.id)
      .maybeSingle();

    const { data: reviews } = await supabase
      .from('product_reviews')
      .select('id, author_name, rating, comment, created_at')
      .eq('product_id', product.id)
      .order('created_at', { ascending: false })
      .limit(6);

    type OfferRow = {
      id: string;
      is_default: boolean;
      is_active: boolean;
      prices?: Array<{ amount_minor: string; currency: string }>;
    };
    const offers = (product.offers as unknown as OfferRow[]) || [];
    const activeOffer = offers.find((o) => o.is_active && o.is_default) || offers[0];
    const priceObj = activeOffer?.prices?.[0];
    const amountMinor = priceObj?.amount_minor || '2500000';
    const currency = priceObj?.currency || 'AOA';
    const priceFormatted = `${(Number(amountMinor) / 100).toLocaleString('pt-AO')} ${currency === 'AOA' ? 'Kz' : currency}`;
    const creator = product.user_profiles as unknown as { full_name?: string } | null;

    const fallbackCopy = await SalesPageService.generateAiSalesCopy({
      title: product.title,
      description: product.description,
      groqApiKey: '',
    });

    return NextResponse.json({
      success: true,
      product: {
        id: product.id,
        title: product.title,
        slug: product.slug,
        description: product.description,
        productType: product.product_type,
        coverImageUrl:
          product.cover_image_url ||
          'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=1200&auto=format&fit=crop&q=80',
        creatorName: creator?.full_name || 'Produtor Oficial HOT-M',
        offerId: activeOffer?.id || null,
        priceFormatted,
        currency,
      },
      salesPage: customPage
        ? {
            headline: customPage.headline,
            subheadline: customPage.subheadline || fallbackCopy.subheadline,
            vslVideoUrl: customPage.vsl_video_url || '',
            ctaText: customPage.cta_text,
            accentColor: customPage.accent_color || '#ea580c',
            guaranteeDays: customPage.guarantee_days ?? 7,
            benefits: Array.isArray(customPage.benefits) ? customPage.benefits : fallbackCopy.benefits,
            faq: Array.isArray(customPage.faq) ? customPage.faq : fallbackCopy.faq,
          }
        : {
            ...fallbackCopy,
            vslVideoUrl: '',
          },
      reviews: reviews || [],
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao carregar página de vendas';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
