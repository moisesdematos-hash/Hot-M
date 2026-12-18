import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import { createOfferSchema } from '@/modules/pricing/schemas';

export async function GET(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const productId = searchParams.get('productId');
    if (!productId) {
      return NextResponse.json({ error: 'productId obrigatório' }, { status: 400 });
    }

    const adminDb = getAdminOrFallbackClient(supabase);
    let { data: offers, error } = await adminDb
      .from('offers')
      .select('id, name, is_default, is_active, created_at, prices(id, currency, amount_minor, is_active)')
      .eq('product_id', productId)
      .order('created_at', { ascending: false });

    if (error) {
      const fallbackRes = await supabase
        .from('offers')
        .select('id, name, is_default, is_active, created_at, prices(id, currency, amount_minor, is_active)')
        .eq('product_id', productId)
        .order('created_at', { ascending: false });
      offers = fallbackRes.data;
      error = fallbackRes.error;
    }

    if (error) {
      return NextResponse.json({ error: 'Erro ao listar ofertas' }, { status: 500 });
    }

    return NextResponse.json({ success: true, offers: offers || [] });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao listar ofertas';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const json = await request.json();
    const parsed = createOfferSchema.safeParse(json);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dados inválidos', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const { productId, name, isDefault, prices } = parsed.data;

    const adminDb = getAdminOrFallbackClient(supabase);
    let db = adminDb;

    // Verificar se o produto pertence ao criador (ou se é ADMIN), com fallback seguro para o cliente autenticado
    // caso SUPABASE_SERVICE_ROLE_KEY na Vercel esteja inválido ou desactualizado.
    let { data: product, error: prodError } = await db
      .from('products')
      .select('creator_id')
      .eq('id', productId)
      .maybeSingle();

    if (prodError || !product) {
      const userCheck = await supabase
        .from('products')
        .select('creator_id')
        .eq('id', productId)
        .maybeSingle();

      if (!userCheck.error && userCheck.data) {
        product = userCheck.data;
        prodError = null;
        db = supabase;
      }
    }

    if (prodError || !product) {
      return NextResponse.json(
        {
          error: prodError
            ? `Produto não encontrado (${prodError.message})`
            : 'Produto não encontrado',
        },
        { status: 404 }
      );
    }

    if (
      product.creator_id !== session.id &&
      !session.roles.includes('ADMIN') &&
      !session.roles.includes('SUPER_ADMIN')
    ) {
      return NextResponse.json({ error: 'Acesso negado para este produto' }, { status: 403 });
    }

    // Criar oferta usando o cliente validado (adminDb ou cliente autenticado com RLS de criador)
    const { data: offer, error: offerError } = await db
      .from('offers')
      .insert({
        product_id: productId,
        name,
        is_default: isDefault,
        is_active: true,
      })
      .select()
      .single();

    if (offerError || !offer) {
      return NextResponse.json(
        { error: `Falha ao criar oferta: ${offerError?.message || 'erro desconhecido'}` },
        { status: 500 }
      );
    }

    // Inserir preços da oferta
    const priceRecords = prices.map((p) => ({
      offer_id: offer.id,
      currency: p.currency,
      amount_minor: p.amountMinor,
      is_active: true,
    }));

    const { error: priceError } = await db.from('prices').insert(priceRecords);

    if (priceError) {
      return NextResponse.json(
        { error: `Falha ao cadastrar preços da oferta: ${priceError.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true, offer, prices: priceRecords }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao processar oferta';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
