import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { createAdminSupabaseClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';

const claimFreeSchema = z.object({
  productId: z.string().uuid('ID do produto inválido'),
});

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) {
      return NextResponse.json(
        { error: 'Faça login ou crie a sua conta gratuita em 10 segundos para baixar este material.' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const parsed = claimFreeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Produto inválido' }, { status: 400 });
    }

    const { productId } = parsed.data;
    const admin = createAdminSupabaseClient();

    const { data: product } = await admin
      .from('products')
      .select('id, title, slug, offers(id, prices(id, amount_minor, currency))')
      .eq('id', productId)
      .maybeSingle();

    if (!product) {
      return NextResponse.json({ error: 'Produto gratuito não encontrado' }, { status: 404 });
    }

    type OfferShape = { id: string; prices?: Array<{ id: string; amount_minor: number; currency: string }> };
    const offers = (product.offers as unknown as OfferShape[]) || [];
    const firstOffer = offers[0];
    const firstPrice = firstOffer?.prices?.[0];
    const isActuallyFree =
      Number(firstPrice?.amount_minor ?? -1) === 0 ||
      product.title.toLowerCase().includes('[grátis]') ||
      product.slug.startsWith('gratis-');

    if (!isActuallyFree) {
      return NextResponse.json({ error: 'Este produto não é gratuito.' }, { status: 400 });
    }

    // Idempotent check: already has entitlement?
    const { data: existingEnt } = await admin
      .from('entitlements')
      .select('id')
      .eq('buyer_id', session.id)
      .eq('product_id', productId)
      .eq('is_active', true)
      .maybeSingle();

    if (!existingEnt) {
      const { data: order, error: ordErr } = await admin
        .from('orders')
        .insert({
          buyer_id: session.id,
          currency: firstPrice?.currency || 'AOA',
          total_amount_minor: 0,
          status: 'PAID',
        })
        .select('id')
        .single();

      if (ordErr || !order) {
        return NextResponse.json(
          { error: `Não foi possível registar o acesso gratuito: ${ordErr?.message || 'Erro'}` },
          { status: 400 }
        );
      }

      if (firstOffer && firstPrice) {
        await admin.from('order_items').insert({
          order_id: order.id,
          product_id: productId,
          offer_id: firstOffer.id,
          price_id: firstPrice.id,
          unit_amount_minor: 0,
          quantity: 1,
        });
      }

      await admin.from('entitlements').insert({
        buyer_id: session.id,
        product_id: productId,
        order_id: order.id,
        is_active: true,
      });
    }

    // Suggest a relevant high-converting Upsell bundle
    const isRecipeLead = product.slug.includes('receita') || product.title.toLowerCase().includes('receita');
    const upsell = isRecipeLead
      ? {
          title: 'Oferta Especial Pós-Download: Coleção Completa 10 Países (60% OFF)',
          slug: 'combo-gastronomia-mundial-10-paises',
          productId: 'd0000001-0000-0000-0000-000000000001',
          priceLabel: '49.000 Kz (em vez de 123.000 Kz)',
        }
      : {
          title: 'Oferta Especial Pós-Download: Pacote Empreendedor Digital Angola Pro (55% OFF)',
          slug: 'combo-empreendedor-digital-angola-pro',
          productId: 'd0000001-0000-0000-0000-000000000002',
          priceLabel: '79.000 Kz (5 produtos + 2 SaaS)',
        };

    return NextResponse.json({
      success: true,
      message: `🎁 "${product.title}" já foi liberado gratuitamente na sua Biblioteca!`,
      libraryUrl: '/library',
      upsell,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao liberar material gratuito';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
