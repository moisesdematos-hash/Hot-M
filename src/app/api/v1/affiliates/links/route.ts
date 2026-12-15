import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import { AffiliateService } from '@/modules/affiliates/affiliate-service';

export async function GET() {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const db = getAdminOrFallbackClient(supabase);
    const affiliateService = new AffiliateService(db);
    const links = await affiliateService.getUserAffiliateLinks(session.id);

    const earningsByCurrency: Record<string, number> = {};
    let totalConversions = 0;
    for (const l of links) {
      totalConversions += l.stats?.conversionsCount || 0;
      const cur = l.stats?.currency || 'AOA';
      const amt = parseFloat(l.stats?.totalEarningsAmount || '0') || 0;
      earningsByCurrency[cur] = (earningsByCurrency[cur] || 0) + amt;
    }

    return NextResponse.json({
      success: true,
      links,
      summary: {
        totalLinks: links.length,
        totalConversions,
        earningsByCurrency,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao listar links de afiliado';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
