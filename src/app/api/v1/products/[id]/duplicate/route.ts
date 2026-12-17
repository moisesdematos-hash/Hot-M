import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const supabase = await createServerSupabaseClient();
    const session = await new AuthService(supabase).getCurrentSession();

    if (!session) {
      return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
    }

    const db = getAdminOrFallbackClient(supabase);
    const { data: source, error: srcErr } = await db
      .from('products')
      .select('*')
      .eq('id', id)
      .single();

    if (srcErr || !source) {
      return NextResponse.json({ error: 'Produto original não encontrado.' }, { status: 404 });
    }

    const isAdmin = session.roles.some((r) => r === 'ADMIN' || r === 'SUPER_ADMIN');
    if (source.creator_id !== session.id && !isAdmin) {
      return NextResponse.json({ error: 'Acesso negado para duplicar este produto.' }, { status: 403 });
    }

    const suffix = Math.random().toString(36).slice(2, 7);
    const baseSlug = String(source.slug || 'produto').slice(0, 48);
    const newSlug = `${baseSlug}-copia-${suffix}`;

    const { data: cloned, error: insertErr } = await db
      .from('products')
      .insert({
        creator_id: source.creator_id,
        title: `${source.title} (Cópia)`,
        slug: newSlug,
        description: source.description,
        product_type: source.product_type,
        status: 'DRAFT',
        cover_image_url: source.cover_image_url,
        asset_file_url: source.asset_file_url,
      })
      .select()
      .single();

    if (insertErr || !cloned) {
      return NextResponse.json(
        { error: insertErr?.message || 'Não foi possível duplicar o produto.' },
        { status: 400 }
      );
    }

    // Clonar ofertas e preços associados (best-effort)
    const { data: sourceOffers } = await db
      .from('product_offers')
      .select('id, name, is_default, is_active, offer_prices (currency, amount_minor, is_active)')
      .eq('product_id', id);

    for (const offer of sourceOffers || []) {
      const { data: newOffer } = await db
        .from('product_offers')
        .insert({
          product_id: cloned.id,
          name: offer.name,
          is_default: offer.is_default,
          is_active: offer.is_active,
        })
        .select('id')
        .single();

      const offerPrices = (offer as { offer_prices?: Array<{ currency: string; amount_minor: number; is_active: boolean }> }).offer_prices || [];
      if (newOffer?.id && offerPrices.length > 0) {
        await db.from('offer_prices').insert(
          offerPrices.map((pr) => ({
            offer_id: newOffer.id,
            currency: pr.currency,
            amount_minor: pr.amount_minor,
            is_active: pr.is_active,
          }))
        );
      }
    }

    return NextResponse.json({
      success: true,
      product: cloned,
      message: `📋 "${source.title}" duplicado em rascunho com sucesso!`,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao duplicar produto.' },
      { status: 500 }
    );
  }
}
