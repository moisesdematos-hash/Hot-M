import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { AutomationEngine } from '@/modules/automations/automation-engine';

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get('authorization');
  const isVercelCron = request.headers.get('x-vercel-cron') === '1';

  if (cronSecret && !isVercelCron && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
  }

  try {
    const supabase = await createServerSupabaseClient();
    const adminDb = getAdminOrFallbackClient(supabase);
    const engine = new AutomationEngine(adminDb);

    const { data: creators } = await adminDb
      .from('automation_rules')
      .select('creator_id')
      .limit(100);

    let processedCreators = 0;
    for (const row of creators ?? []) {
      await engine.runAllEnabled(String(row.creator_id));
      processedCreators += 1;
    }

    return NextResponse.json({
      success: true,
      processedCreators,
      executedAt: new Date().toISOString(),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro no cron de automações';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
