import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';

const ALLOWED_PLACEMENTS = new Set(['HOTPLACE_HERO', 'LIBRARY_BANNER', 'DASHBOARD_PARTNER']);

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const rawPlacement = (searchParams.get('placement') || 'HOTPLACE_HERO').toUpperCase();
    const placement = ALLOWED_PLACEMENTS.has(rawPlacement) ? rawPlacement : 'HOTPLACE_HERO';

    const supabase = await createServerSupabaseClient();
    const db = getAdminOrFallbackClient(supabase);
    const nowIso = new Date().toISOString();

    const { data, error } = await db
      .from('hotm_ad_banners')
      .select(
        'id, sponsor_name, title, subtitle, badge_text, cta_label, target_url, image_url, bg_theme, placement, priority, starts_at, expires_at'
      )
      .eq('placement', placement)
      .eq('status', 'ACTIVE')
      .lte('starts_at', nowIso)
      .order('priority', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(6);

    if (error) {
      // Se a tabela ainda não foi migrada em produção, degrada com segurança sem erro 500
      return NextResponse.json({ success: true, ads: [], migrationPending: true });
    }

    const activeAds = (data || []).filter(
      (ad: { expires_at?: string | null }) => !ad.expires_at || new Date(ad.expires_at).getTime() > Date.now()
    );

    return NextResponse.json(
      { success: true, ads: activeAds },
      { headers: { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60' } }
    );
  } catch {
    return NextResponse.json({ success: true, ads: [] });
  }
}
