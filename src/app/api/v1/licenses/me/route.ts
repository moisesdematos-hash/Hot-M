import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import { LicenseService } from '@/modules/licenses/license-service';

export async function GET() {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const adminDb = getAdminOrFallbackClient(supabase);
    const service = new LicenseService(adminDb);
    const licenses = await service.listBuyerLicenses(session.id, session.email);

    return NextResponse.json({ success: true, licenses });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao listar licenças do comprador';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
