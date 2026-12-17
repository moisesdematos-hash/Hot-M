import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';

const createAdSchema = z.object({
  sponsorName: z.string().trim().min(2).max(120),
  title: z.string().trim().min(3).max(140),
  subtitle: z.string().trim().max(260).optional().default(''),
  badgeText: z.string().trim().min(2).max(60).optional().default('PATROCINADO'),
  ctaLabel: z.string().trim().min(2).max(50).optional().default('Saber Mais'),
  targetUrl: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .refine(
      (url) => url.startsWith('https://') || url.startsWith('http://') || url.startsWith('/'),
      'URL de destino deve começar com https://, http:// ou /'
    ),
  imageUrl: z.string().trim().max(500).optional().nullable(),
  bgTheme: z.enum(['ORANGE', 'EMERALD', 'INDIGO', 'AMBER', 'SLATE']).optional().default('ORANGE'),
  placement: z.enum(['HOTPLACE_HERO', 'LIBRARY_BANNER', 'DASHBOARD_PARTNER']).optional().default('HOTPLACE_HERO'),
  priceAoa: z.number().min(0).max(500_000_000).optional().default(0),
  priority: z.number().int().min(1).max(100).optional().default(10),
  durationDays: z.number().int().min(1).max(365).optional().default(30),
});

const patchAdSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(['ACTIVE', 'PAUSED', 'EXPIRED']).optional(),
  priority: z.number().int().min(1).max(100).optional(),
  title: z.string().trim().min(3).max(140).optional(),
  subtitle: z.string().trim().max(260).optional(),
  ctaLabel: z.string().trim().min(2).max(50).optional(),
  targetUrl: z.string().trim().min(1).max(500).optional(),
  priceAoa: z.number().min(0).max(500_000_000).optional(),
});

async function requireAdminSession() {
  const supabase = await createServerSupabaseClient();
  const session = await new AuthService(supabase).getCurrentSession();
  if (!session) {
    return { error: NextResponse.json({ error: 'Não autenticado' }, { status: 401 }) };
  }
  if (!session.roles.some((r) => r === 'ADMIN' || r === 'SUPER_ADMIN')) {
    return {
      error: NextResponse.json({ error: 'FORBIDDEN: Acesso restrito ao Admin' }, { status: 403 }),
    };
  }
  return { session, adminDb: getAdminOrFallbackClient(supabase) };
}

export async function GET() {
  try {
    const auth = await requireAdminSession();
    if ('error' in auth) return auth.error;

    const { data, error } = await auth.adminDb
      .from('hotm_ad_banners')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) {
      return NextResponse.json({
        success: true,
        migrationPending: true,
        ads: [],
        summary: {
          totalRevenueAoaMinor: 0,
          activeCount: 0,
          totalImpressions: 0,
          totalClicks: 0,
          avgCtrPercent: 0,
        },
        message: 'Aguardando aplicação da migration 20260402000000_hotm_native_ads_engine.sql no Supabase.',
      });
    }

    const ads = data || [];
    const totalRevenueAoaMinor = ads.reduce((acc, a) => acc + Number(a.price_aoa_minor || 0), 0);
    const totalImpressions = ads.reduce((acc, a) => acc + Number(a.impressions_count || 0), 0);
    const totalClicks = ads.reduce((acc, a) => acc + Number(a.clicks_count || 0), 0);
    const activeCount = ads.filter(
      (a) => a.status === 'ACTIVE' && (!a.expires_at || new Date(a.expires_at).getTime() > Date.now())
    ).length;
    const avgCtrPercent =
      totalImpressions > 0 ? Number(((totalClicks / totalImpressions) * 100).toFixed(2)) : 0;

    return NextResponse.json({
      success: true,
      migrationPending: false,
      ads,
      summary: {
        totalRevenueAoaMinor,
        activeCount,
        totalImpressions,
        totalClicks,
        avgCtrPercent,
      },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao listar campanhas de publicidade.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAdminSession();
    if ('error' in auth) return auth.error;

    const body = await request.json().catch(() => null);
    const parsed = createAdSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Dados inválidos para o anúncio.' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const startsAt = new Date();
    const expiresAt = new Date(startsAt.getTime() + d.durationDays * 24 * 60 * 60 * 1000);

    const { data, error } = await auth.adminDb
      .from('hotm_ad_banners')
      .insert({
        sponsor_name: d.sponsorName,
        title: d.title,
        subtitle: d.subtitle || null,
        badge_text: d.badgeText,
        cta_label: d.ctaLabel,
        target_url: d.targetUrl,
        image_url: d.imageUrl || null,
        bg_theme: d.bgTheme,
        placement: d.placement,
        price_aoa_minor: Math.round(d.priceAoa * 100),
        currency: 'AOA',
        status: 'ACTIVE',
        priority: d.priority,
        starts_at: startsAt.toISOString(),
        expires_at: expiresAt.toISOString(),
        created_by: auth.session.id,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ success: true, ad: data }, { status: 201 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao criar campanha de publicidade.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireAdminSession();
    if ('error' in auth) return auth.error;

    const body = await request.json().catch(() => null);
    const parsed = patchAdSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Dados inválidos para atualização.' }, { status: 400 });
    }

    const { id, ...rest } = parsed.data;
    const updatePayload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (rest.status !== undefined) updatePayload.status = rest.status;
    if (rest.priority !== undefined) updatePayload.priority = rest.priority;
    if (rest.title !== undefined) updatePayload.title = rest.title;
    if (rest.subtitle !== undefined) updatePayload.subtitle = rest.subtitle;
    if (rest.ctaLabel !== undefined) updatePayload.cta_label = rest.ctaLabel;
    if (rest.targetUrl !== undefined) updatePayload.target_url = rest.targetUrl;
    if (rest.priceAoa !== undefined) updatePayload.price_aoa_minor = Math.round(rest.priceAoa * 100);

    const { data, error } = await auth.adminDb
      .from('hotm_ad_banners')
      .update(updatePayload)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ success: true, ad: data });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao atualizar anúncio.' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireAdminSession();
    if ('error' in auth) return auth.error;

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Parâmetro id é obrigatório.' }, { status: 400 });
    }

    const { error } = await auth.adminDb.from('hotm_ad_banners').delete().eq('id', id);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao remover anúncio.' },
      { status: 500 }
    );
  }
}
