import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import { AffiliateService } from '@/modules/affiliates/affiliate-service';

export async function GET() {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession().catch(() => null);

    const db = getAdminOrFallbackClient(supabase);
    const affiliateService = new AffiliateService(db);
    const programs = await affiliateService.getAvailablePrograms();

    let creatorProducts: Array<{
      id: string;
      title: string;
      slug: string;
      status: string;
      coverImageUrl: string | null;
      affiliateProgram: {
        id: string;
        isActive: boolean;
        commissionPercentage: number;
        cookieDurationDays: number;
      } | null;
    }> = [];

    if (session?.id) {
      const { data: myProds } = await db
        .from('products')
        .select(
          'id, title, slug, status, cover_image_url, affiliate_programs(id, is_active, commission_percentage, cookie_duration_days)'
        )
        .eq('creator_id', session.id)
        .order('created_at', { ascending: false })
        .limit(50);

      creatorProducts = (myProds || []).map((p) => {
        const rawProg = Array.isArray(p.affiliate_programs)
          ? p.affiliate_programs[0]
          : p.affiliate_programs;
        const ap = rawProg as
          | {
              id: string;
              is_active: boolean;
              commission_percentage: number;
              cookie_duration_days: number;
            }
          | null
          | undefined;
        return {
          id: p.id,
          title: p.title,
          slug: p.slug,
          status: p.status,
          coverImageUrl: p.cover_image_url,
          affiliateProgram: ap
            ? {
                id: ap.id,
                isActive: ap.is_active,
                commissionPercentage: ap.commission_percentage,
                cookieDurationDays: ap.cookie_duration_days,
              }
            : null,
        };
      });
    }

    return NextResponse.json({
      success: true,
      currentUserId: session?.id || null,
      programs,
      creatorProducts,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao listar programas de afiliados';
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

    const body = await request.json();
    const { productId, isActive, commissionPercentage, cookieDurationDays } = body;

    if (!productId || commissionPercentage === undefined) {
      return NextResponse.json(
        { error: 'Campos productId e commissionPercentage são obrigatórios' },
        { status: 400 }
      );
    }

    const affiliateService = new AffiliateService(supabase);
    const program = await affiliateService.configureProgram(session.id, productId, {
      isActive: Boolean(isActive),
      commissionPercentage: Number(commissionPercentage),
      cookieDurationDays: cookieDurationDays ? Number(cookieDurationDays) : 30,
    });

    return NextResponse.json({
      success: true,
      program,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao configurar programa';
    const status = message.includes('FORBIDDEN') ? 403 : message.includes('NOT_FOUND') ? 404 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
