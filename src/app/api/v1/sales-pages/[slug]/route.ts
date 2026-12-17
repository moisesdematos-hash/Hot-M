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

    const [customPageRes, reviewsRes, bundlesRes, courseRes] = await Promise.all([
      supabase
        .from('product_sales_pages')
        .select('*')
        .eq('product_id', product.id)
        .maybeSingle(),
      supabase
        .from('product_reviews')
        .select('id, author_name, rating, comment, created_at')
        .eq('product_id', product.id)
        .order('created_at', { ascending: false })
        .limit(12),
      supabase
        .from('product_bundles')
        .select('included_product:products!product_bundles_included_product_id_fkey(id, title, product_type)')
        .eq('bundle_product_id', product.id)
        .limit(20),
      product.product_type === 'COURSE'
        ? supabase
            .from('courses')
            .select('id, modules:course_modules(id, title, position, lessons:course_lessons(id, title, position))')
            .eq('product_id', product.id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    const customPage = customPageRes.data;
    const reviews = reviewsRes.data || [];

    const bundleItems = ((bundlesRes.data || []) as Array<{
      included_product?: { id?: string; title?: string; product_type?: string } | Array<{ id?: string; title?: string; product_type?: string }>;
    }>)
      .map((row) => (Array.isArray(row.included_product) ? row.included_product[0] : row.included_product))
      .filter((p): p is { id: string; title: string; product_type: string } => Boolean(p?.title));

    type RawCourse = {
      modules?: Array<{
        id: string;
        title: string;
        position?: number;
        lessons?: Array<{ id: string; title: string; position?: number }>;
      }>;
    } | null;
    const rawCourse = (courseRes as { data: RawCourse }).data;
    const courseModules = (rawCourse?.modules || [])
      .slice()
      .sort((a, b) => Number(a.position || 0) - Number(b.position || 0))
      .map((m) => ({
        id: m.id,
        title: m.title,
        lessons: (m.lessons || [])
          .slice()
          .sort((a, b) => Number(a.position || 0) - Number(b.position || 0))
          .map((l) => ({ id: l.id, title: l.title })),
      }));

    type OfferRow = {
      id: string;
      is_default: boolean;
      is_active: boolean;
      prices?: Array<{ amount_minor: string; currency: string }>;
    };
    const offers = (product.offers as unknown as OfferRow[]) || [];
    const activeOffer =
      offers.find((o) => o.is_active && o.is_default) || offers.find((o) => o.is_active);
    const priceObj = activeOffer?.prices?.[0];
    const hasValidPrice =
      Boolean(activeOffer) &&
      priceObj?.amount_minor !== null &&
      priceObj?.amount_minor !== undefined &&
      Number.isFinite(Number(priceObj.amount_minor)) &&
      Number(priceObj.amount_minor) >= 0;
    const amountMinor = hasValidPrice ? Number(priceObj!.amount_minor) : null;
    const currency = priceObj?.currency || 'AOA';
    const priceFormatted =
      amountMinor === null
        ? 'Preço pendente de configuração'
        : amountMinor === 0
        ? 'Grátis (0 Kz)'
        : `${(amountMinor / 100).toLocaleString('pt-AO')} ${currency === 'AOA' ? 'Kz' : currency}`;
    const creator = product.user_profiles as unknown as { full_name?: string } | null;

    const averageRating =
      reviews.length > 0
        ? Number(
            (
              reviews.reduce((acc, r) => acc + Number(r.rating || 5), 0) / reviews.length
            ).toFixed(1)
          )
        : null;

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
        isFree: amountMinor === 0,
        isPurchasable: hasValidPrice,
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
      reviews,
      reviewStats: {
        count: reviews.length,
        averageRating,
      },
      courseModules,
      bundleItems,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao carregar página de vendas';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
