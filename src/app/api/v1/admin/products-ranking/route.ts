import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';

export async function GET() {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

    const isAdmin = session.roles.some((r) => ['ADMIN', 'SUPER_ADMIN', 'FINANCE'].includes(r));
    if (!isAdmin) {
      return NextResponse.json({ error: 'Acesso negado: Requer privilégios de Admin' }, { status: 403 });
    }

    const adminDb = getAdminOrFallbackClient(supabase);
    const { data: products, error } = await adminDb
      .from('products')
      .select('id, title, slug, product_type, status, cover_image_url, description, created_at, user_profiles(full_name, email)')
      .order('created_at', { ascending: false });

    if (error) {
      return NextResponse.json({ error: `Erro ao carregar produtos: ${error.message}` }, { status: 500 });
    }

    const productIds = (products || []).map((p) => p.id);
    const salesMap = new Map<string, { paid: number; refunded: number; revenueMinor: bigint; paid30d: number }>();
    const ratingMap = new Map<string, { sum: number; count: number }>();
    const affMap = new Map<string, number>();

    if (productIds.length > 0) {
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

      const [itemsRes, reviewsRes, affRes] = await Promise.all([
        adminDb
          .from('order_items')
          .select('product_id, unit_amount_minor, quantity, orders!inner(status, created_at)')
          .in('product_id', productIds),
        adminDb
          .from('product_reviews')
          .select('product_id, rating')
          .in('product_id', productIds),
        adminDb
          .from('affiliate_programs')
          .select('product_id, commission_percentage')
          .in('product_id', productIds)
          .eq('is_active', true),
      ]);

      for (const item of itemsRes.data || []) {
        const ord = Array.isArray(item.orders) ? item.orders[0] : item.orders;
        if (!ord) continue;
        const cur = salesMap.get(item.product_id) || {
          paid: 0,
          refunded: 0,
          revenueMinor: 0n,
          paid30d: 0,
        };
        const qty = Number(item.quantity || 1);
        const amount = BigInt(Number(item.unit_amount_minor || 0)) * BigInt(qty);

        if (ord.status === 'PAID') {
          cur.paid += qty;
          cur.revenueMinor += amount;
          if (ord.created_at && ord.created_at >= thirtyDaysAgo) {
            cur.paid30d += qty;
          }
        } else if (ord.status === 'REFUNDED') {
          cur.refunded += qty;
        }
        salesMap.set(item.product_id, cur);
      }

      for (const rev of reviewsRes.data || []) {
        const cur = ratingMap.get(rev.product_id) || { sum: 0, count: 0 };
        cur.sum += Number(rev.rating || 0);
        cur.count += 1;
        ratingMap.set(rev.product_id, cur);
      }

      for (const af of affRes.data || []) {
        affMap.set(af.product_id, Number(af.commission_percentage || 0));
      }
    }

    const ranked = (products || [])
      .map((p) => {
        const stats = salesMap.get(p.id) || { paid: 0, refunded: 0, revenueMinor: 0n, paid30d: 0 };
        const rev = ratingMap.get(p.id);
        const avgRating = rev && rev.count > 0 ? Number((rev.sum / rev.count).toFixed(1)) : 0;
        const affPct = affMap.get(p.id) || 0;
        const temperature = Math.min(
          150,
          stats.paid30d * 10 + stats.paid * 3 + Math.round(avgRating * 4) + (affPct > 0 ? 10 : 0)
        );
        const profile = p.user_profiles as unknown as { full_name?: string; email?: string } | null;

        let blueprintScore = 40;
        if (p.cover_image_url) blueprintScore += 30;
        if (p.description && p.description.length >= 60) blueprintScore += 30;

        return {
          id: p.id,
          title: p.title,
          slug: p.slug,
          productType: p.product_type,
          isSaas:
            p.product_type === 'SAAS' ||
            p.title.toLowerCase().includes('saas') ||
            p.slug.toLowerCase().includes('saas'),
          status: p.status,
          creatorName: profile?.full_name || 'Produtor HOT-M',
          creatorEmail: profile?.email || '',
          salesCount: stats.paid,
          refundCount: stats.refunded,
          revenueMajor: (Number(stats.revenueMinor) / 100).toFixed(2),
          temperature,
          rating: avgRating,
          reviewCount: rev?.count || 0,
          blueprintScore,
          affiliateCommissionPercent: affPct,
          createdAt: p.created_at,
        };
      })
      .sort((a, b) => {
        if (b.salesCount !== a.salesCount) return b.salesCount - a.salesCount;
        if (Number(b.revenueMajor) !== Number(a.revenueMajor)) {
          return Number(b.revenueMajor) - Number(a.revenueMajor);
        }
        return b.temperature - a.temperature;
      })
      .map((item, idx) => ({
        ...item,
        rank: idx + 1,
      }));

    return NextResponse.json({
      success: true,
      total: ranked.length,
      products: ranked,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao calcular ranking global';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
