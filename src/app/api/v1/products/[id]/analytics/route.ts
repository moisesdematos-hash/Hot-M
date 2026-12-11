import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { AuthService } from '@/modules/auth/auth-service';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: productId } = await context.params;
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

    const { data: product, error: prodErr } = await supabase
      .from('products')
      .select('id, title, slug, product_type, status, created_at, creator_id')
      .eq('id', productId)
      .maybeSingle();

    if (prodErr || !product) {
      return NextResponse.json({ error: 'Produto não encontrado' }, { status: 404 });
    }

    const isAdmin = session.roles.some((r) => ['ADMIN', 'SUPER_ADMIN', 'FINANCE'].includes(r));
    if (product.creator_id !== session.id && !isAdmin) {
      return NextResponse.json({ error: 'Acesso negado para este produto' }, { status: 403 });
    }

    // Fetch ALL order items for this product since creation
    const { data: items, error: itemsErr } = await supabase
      .from('order_items')
      .select('unit_amount_minor, quantity, created_at, orders!inner(id, status, currency, created_at)')
      .eq('product_id', productId)
      .order('created_at', { ascending: true });

    if (itemsErr) {
      return NextResponse.json({ error: `Erro ao calcular métricas: ${itemsErr.message}` }, { status: 500 });
    }

    let paidSales = 0;
    let totalInitiated = 0;
    let refundedSales = 0;
    let grossRevenueMinor = 0n;
    const timelineMap = new Map<string, { date: string; sales: number; revenueMinor: bigint }>();

    // Ensure creation date appears as starting anchor point
    const createdDay = (product.created_at || new Date().toISOString()).slice(0, 10);
    timelineMap.set(createdDay, { date: createdDay, sales: 0, revenueMinor: 0n });

    for (const row of items || []) {
      const ord = Array.isArray(row.orders) ? row.orders[0] : row.orders;
      if (!ord) continue;
      totalInitiated++;
      const qty = Number(row.quantity || 1);
      const amount = BigInt(Number(row.unit_amount_minor || 0)) * BigInt(qty);
      const day = (ord.created_at || row.created_at || createdDay).slice(0, 10);

      if (ord.status === 'PAID') {
        paidSales += qty;
        grossRevenueMinor += amount;
        const point = timelineMap.get(day) || { date: day, sales: 0, revenueMinor: 0n };
        point.sales += qty;
        point.revenueMinor += amount;
        timelineMap.set(day, point);
      } else if (ord.status === 'REFUNDED') {
        refundedSales += qty;
      }
    }

    // Add today as closing anchor point so chart spans creation -> today
    const today = new Date().toISOString().slice(0, 10);
    if (!timelineMap.has(today)) {
      timelineMap.set(today, { date: today, sales: 0, revenueMinor: 0n });
    }

    let runningSales = 0;
    let runningRevenue = 0n;
    const timeline = Array.from(timelineMap.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((pt) => {
        runningSales += pt.sales;
        runningRevenue += pt.revenueMinor;
        return {
          date: pt.date,
          dailySales: pt.sales,
          dailyRevenueMajor: Number(pt.revenueMinor) / 100,
          cumulativeSales: runningSales,
          cumulativeRevenueMajor: Number(runningRevenue) / 100,
        };
      });

    return NextResponse.json({
      success: true,
      analytics: {
        productId: product.id,
        title: product.title,
        createdAt: product.created_at,
        paidSales,
        totalInitiated,
        refundedSales,
        conversionPercent: totalInitiated > 0 ? Math.round((paidSales / totalInitiated) * 100) : 0,
        grossRevenueMajor: Number(grossRevenueMinor) / 100,
        timeline,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao obter histórico de vendas do produto';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
