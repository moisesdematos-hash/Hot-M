import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!id || !UUID_REGEX.test(id)) {
      return NextResponse.json({ error: 'Identificador de criador inválido.' }, { status: 400 });
    }

    const supabase = await createServerSupabaseClient();
    const db = getAdminOrFallbackClient(supabase);

    const { data: profile, error: profErr } = await db
      .from('user_profiles')
      .select('id, full_name, created_at')
      .eq('id', id)
      .single();

    if (profErr || !profile) {
      return NextResponse.json({ error: 'Criador não encontrado.' }, { status: 404 });
    }

    const { data: products } = await db
      .from('products')
      .select(
        `
        id,
        title,
        slug,
        description,
        product_type,
        cover_image_url,
        created_at,
        product_offers (
          id,
          is_default,
          is_active,
          offer_prices (currency, amount_minor, is_active)
        )
      `
      )
      .eq('creator_id', id)
      .eq('status', 'PUBLISHED')
      .order('created_at', { ascending: false })
      .limit(50);

    const formattedProducts = (products || []).map((p: Record<string, unknown>) => {
      const offers = (p.product_offers as Array<{
        is_default?: boolean;
        is_active?: boolean;
        offer_prices?: Array<{ currency: string; amount_minor: number; is_active: boolean }>;
      }>) || [];
      const activeOffer = offers.find((o) => o.is_default && o.is_active) || offers.find((o) => o.is_active) || offers[0];
      const aoaPrice = activeOffer?.offer_prices?.find((pr) => pr.currency === 'AOA' && pr.is_active);
      return {
        id: String(p.id),
        title: String(p.title || 'Produto'),
        slug: String(p.slug || ''),
        description: String(p.description || ''),
        productType: String(p.product_type || 'DIGITAL_DOWNLOAD'),
        coverImageUrl: (p.cover_image_url as string | null) || null,
        priceAoaMinor: aoaPrice ? Number(aoaPrice.amount_minor) : 0,
      };
    });

    return NextResponse.json({
      success: true,
      creator: {
        id: profile.id,
        fullName: profile.full_name || 'Criador Oficial HOT-M',
        memberSince: profile.created_at,
      },
      products: formattedProducts,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao carregar loja do criador.' },
      { status: 500 }
    );
  }
}
