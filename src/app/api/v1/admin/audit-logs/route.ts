import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import { AdminService } from '@/modules/admin/admin-service';

export async function GET(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const allowed = session.roles.some((r) =>
      ['ADMIN', 'SUPER_ADMIN', 'COMPLIANCE', 'FINANCE'].includes(r)
    );
    if (!allowed) {
      return NextResponse.json(
        { error: 'FORBIDDEN: Apenas equipa de auditoria e administração.' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const limit = Math.min(100, Math.max(10, parseInt(searchParams.get('limit') || '50', 10) || 50));

    const adminDb = getAdminOrFallbackClient(supabase);
    const adminService = new AdminService(adminDb);
    const logs = await adminService.listAuditLogs(session.id, limit);

    return NextResponse.json({
      success: true,
      logs,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao listar logs de auditoria';
    const status = message.includes('FORBIDDEN') ? 403 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
