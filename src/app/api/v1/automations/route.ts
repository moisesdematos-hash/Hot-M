import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import { AutomationEngine, type AutomationKey } from '@/modules/automations/automation-engine';

const VALID_KEYS = new Set<AutomationKey>([
  'CART_RECOVERY',
  'POST_SALE_SEQUENCE',
  'LICENSE_EXPIRY_ALERTS',
  'AI_LAUNCH_KIT',
  'WEEKLY_DIGEST',
  'AI_SUPPORT_TRIAGE',
  'REALTIME_SALE_ALERT',
  'FLASH_DEALS',
  'AFFILIATE_TIERS',
  'LMS_AUTO_CERTIFICATE',
  'ANTI_ABUSE_RADAR',
  'ADS_AUTO_MANAGE',
]);

export async function GET() {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const adminDb = getAdminOrFallbackClient(supabase);
    const engine = new AutomationEngine(adminDb);

    const [rules, affiliateTiers, runsRes, dealsRes, productsRes] = await Promise.all([
      engine.getRules(session.id),
      engine.getAffiliateTiers(session.id),
      adminDb
        .from('automation_runs')
        .select('*')
        .eq('creator_id', session.id)
        .order('created_at', { ascending: false })
        .limit(25),
      adminDb
        .from('flash_deal_schedules')
        .select('*, products(title)')
        .eq('creator_id', session.id)
        .order('created_at', { ascending: false })
        .limit(20),
      adminDb
        .from('products')
        .select('id, title, slug, status, product_type')
        .eq('creator_id', session.id)
        .order('created_at', { ascending: false })
        .limit(50),
    ]);

    return NextResponse.json({
      success: true,
      rules,
      affiliateTiers,
      runs: runsRes.data ?? [],
      flashDeals: dealsRes.data ?? [],
      products: productsRes.data ?? [],
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao carregar automações';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const adminDb = getAdminOrFallbackClient(supabase);
    const engine = new AutomationEngine(adminDb);

    let rules = null;
    let affiliateTiers = null;

    if (body.rules && typeof body.rules === 'object') {
      rules = await engine.saveRules(session.id, body.rules);
    }
    if (body.affiliateTiers && typeof body.affiliateTiers === 'object') {
      affiliateTiers = await engine.saveAffiliateTiers(session.id, body.affiliateTiers);
    }

    return NextResponse.json({ success: true, rules, affiliateTiers });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao guardar definições de automação';
    return NextResponse.json({ error: message }, { status: 400 });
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

    const body = await request.json().catch(() => ({}));
    const adminDb = getAdminOrFallbackClient(supabase);
    const engine = new AutomationEngine(adminDb);

    // Agendar nova Promoção Relâmpago (#8)
    if (body.action === 'CREATE_FLASH_DEAL') {
      const productId = String(body.productId || '');
      const discountPercent = Number(body.discountPercent || 15);
      const couponCode = String(body.couponCode || 'FLASH15').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      const startsAt = String(body.startsAt || new Date().toISOString());
      const endsAt = String(body.endsAt || new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString());
      const title = String(body.title || `Promoção Relâmpago ${discountPercent}% OFF`).trim();

      if (!productId || !couponCode) {
        return NextResponse.json({ error: 'Selecione um produto e um código de cupão.' }, { status: 400 });
      }

      const { data: deal, error } = await adminDb
        .from('flash_deal_schedules')
        .insert({
          creator_id: session.id,
          product_id: productId,
          title,
          discount_percent: Math.max(1, Math.min(90, Math.round(discountPercent))),
          coupon_code: couponCode,
          starts_at: startsAt,
          ends_at: endsAt,
          status: 'SCHEDULED',
        })
        .select('*, products(title)')
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }

      // Sincroniza imediatamente caso startsAt já tenha chegado
      await engine.syncFlashDeals(session.id);
      return NextResponse.json({ success: true, flashDeal: deal }, { status: 201 });
    }

    const isAdmin = session.roles.some((r) => r === 'ADMIN' || r === 'SUPER_ADMIN');

    if (body.action === 'RUN_ALL') {
      const results = await engine.runAllEnabled(session.id, { isAdmin });
      return NextResponse.json({ success: true, results });
    }

    const key = String(body.automationKey || '') as AutomationKey;
    if (!VALID_KEYS.has(key)) {
      return NextResponse.json({ error: 'automationKey inválido.' }, { status: 400 });
    }

    if (key === 'ADS_AUTO_MANAGE' && !isAdmin) {
      return NextResponse.json(
        { error: 'Acesso negado: a gestão global de campanhas HOT-M Ads é exclusiva para Administradores.' },
        { status: 403 }
      );
    }

    const result = await engine.runOne(session.id, key, {
      productId: typeof body.productId === 'string' ? body.productId : undefined,
    });
    return NextResponse.json({ success: true, result });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao executar automação';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const flashDealId = searchParams.get('flashDealId');
    if (!flashDealId) {
      return NextResponse.json({ error: 'flashDealId obrigatório.' }, { status: 400 });
    }

    const adminDb = getAdminOrFallbackClient(supabase);
    await adminDb
      .from('flash_deal_schedules')
      .update({ status: 'CANCELED', updated_at: new Date().toISOString() })
      .eq('id', flashDealId)
      .eq('creator_id', session.id);

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao cancelar Flash Deal';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
