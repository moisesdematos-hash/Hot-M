import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { createAdminSupabaseClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';

export const dynamic = 'force-dynamic';

const ADMIN_ROLES = new Set(['ADMIN', 'SUPER_ADMIN']);

export async function POST() {
  try {
    const supabase = await createServerSupabaseClient();
    const [{ data: authData }, session] = await Promise.all([
      supabase.auth.getUser(),
      new AuthService(supabase).getCurrentSession(),
    ]);

    const authenticatedUserId = authData?.user?.id ?? null;
    if (!authenticatedUserId || !session || session.id !== authenticatedUserId) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const isAdmin = session.roles.some((r) => ADMIN_ROLES.has(r));
    if (!isAdmin) {
      return NextResponse.json(
        { error: 'Acesso negado. Apenas Administradores podem reconciliar contas legadas do Ledger.' },
        { status: 403 }
      );
    }

    const admin = createAdminSupabaseClient();
    const { data, error } = await admin.rpc('reconcile_legacy_ledger_accounts_atomic');

    if (error) {
      return NextResponse.json(
        { error: `Falha ao reconciliar contas legadas: ${error.message}` },
        { status: 500 }
      );
    }

    const row = (Array.isArray(data) ? data[0] : data) as
      | { reclassified_accounts?: number; total_moved_minor?: number | string }
      | null;

    return NextResponse.json(
      {
        success: true,
        reclassifiedAccounts: Number(row?.reclassified_accounts ?? 0),
        totalMovedMinor: Number(row?.total_moved_minor ?? 0),
        executedBy: authenticatedUserId,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao executar reconciliação do Ledger';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
