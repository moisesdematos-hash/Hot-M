import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { AuthService } from '@/modules/auth/auth-service';

export interface RecoveryOrderItem {
  orderId: string;
  productTitle: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string | null;
  amountFormatted: string;
  currency: string;
  entity: string;
  reference: string;
  expiresAt: string | null;
  createdAt: string;
  whatsappMessage: string;
  whatsappUrl: string;
}

export async function GET() {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    // 1. Fetch creator's products
    const { data: myProducts } = await supabase
      .from('products')
      .select('id, title')
      .eq('creator_id', session.id);

    const productIds = (myProducts || []).map((p) => p.id);
    if (productIds.length === 0) {
      return NextResponse.json({ success: true, items: [], totalPendingMajor: '0 Kz' });
    }

    // 2. Fetch order_items for creator's products whose orders are still PENDING_PAYMENT
    const { data: orderItems } = await supabase
      .from('order_items')
      .select(`
        order_id,
        products (id, title),
        orders!inner (
          id,
          buyer_id,
          status,
          total_amount_minor,
          currency,
          created_at,
          user_profiles (full_name, email, phone_number),
          payment_attempts (instructions, expires_at, status)
        )
      `)
      .in('product_id', productIds)
      .eq('orders.status', 'PENDING_PAYMENT')
      .order('created_at', { ascending: false })
      .limit(50);

    let totalMinor = 0n;
    const seenOrderIds = new Set<string>();
    const items: RecoveryOrderItem[] = [];

    for (const row of orderItems || []) {
      const order = row.orders as unknown as {
        id: string;
        status: string;
        total_amount_minor: string | number;
        currency: string;
        created_at: string;
        user_profiles?: { full_name?: string; email?: string; phone_number?: string | null } | null;
        payment_attempts?: Array<{
          instructions?: { entity?: string; reference?: string } | null;
          expires_at?: string | null;
          status?: string;
        }>;
      } | null;

      if (!order || seenOrderIds.has(order.id)) continue;
      seenOrderIds.add(order.id);

      const prod = row.products as unknown as { title?: string } | null;
      const productTitle = prod?.title || 'Produto HOT-M';
      const buyerName = order.user_profiles?.full_name || 'Cliente';
      const buyerEmail = order.user_profiles?.email || '';
      const buyerPhone = order.user_profiles?.phone_number || null;
      const attempt = order.payment_attempts?.[0];
      const entity = attempt?.instructions?.entity || '99999';
      const reference = attempt?.instructions?.reference || 'N/D';
      const amountMinor = BigInt(order.total_amount_minor || 0);
      totalMinor += amountMinor;

      const major = Number(amountMinor) / 100;
      const currency = order.currency || 'AOA';
      const amountFormatted = `${major.toLocaleString('pt-AO')} ${currency === 'AOA' ? 'Kz' : currency}`;

      const formattedRef = reference.replace(/(\d{3})(?=\d)/g, '$1 ');
      const whatsappMessage = `Olá ${buyerName}! 👋 Notei que gerou a referência Multicaixa para "${productTitle}" (${amountFormatted}) mas ainda não concluiu o pagamento.\n\n💳 Entidade: ${entity}\n🔢 Referência: ${formattedRef}\n💰 Valor: ${amountFormatted}\n\nAssim que pagar no Multicaixa Express ou ATM, o seu acesso é liberado na hora! Precisa de alguma ajuda?`;

      const cleanPhone = (buyerPhone || '').replace(/\D/g, '');
      const whatsappUrl = cleanPhone
        ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(whatsappMessage)}`
        : `https://wa.me/?text=${encodeURIComponent(whatsappMessage)}`;

      items.push({
        orderId: order.id,
        productTitle,
        buyerName,
        buyerEmail,
        buyerPhone,
        amountFormatted,
        currency,
        entity,
        reference,
        expiresAt: attempt?.expires_at || null,
        createdAt: order.created_at,
        whatsappMessage,
        whatsappUrl,
      });
    }

    const totalMajor = (Number(totalMinor) / 100).toLocaleString('pt-AO');

    return NextResponse.json({
      success: true,
      items,
      totalPendingMajor: `${totalMajor} Kz`,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao carregar pedidos pendentes';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
