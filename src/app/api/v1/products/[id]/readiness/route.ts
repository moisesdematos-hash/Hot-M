import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import { CommercialReadinessService } from '@/modules/products/commercial-readiness';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const db = getAdminOrFallbackClient(supabase);
    const service = new CommercialReadinessService(db);
    const report = await service.evaluate(id, {
      userId: session.id,
      roles: session.roles,
    });

    return NextResponse.json({ success: true, readiness: report });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao validar prontidão comercial';
    const status = message.includes('PRODUCT_NOT_FOUND')
      ? 404
      : message.includes('FORBIDDEN')
      ? 403
      : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
