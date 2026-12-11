import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { AuthService } from '@/modules/auth/auth-service';
import { CertificateService } from '@/modules/certificates/certificate-service';

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const body = (await request.json()) as { productId?: string };
    if (!body.productId) {
      return NextResponse.json({ error: 'productId é obrigatório' }, { status: 400 });
    }

    const service = new CertificateService(supabase);
    const certificate = await service.issueOrGetCertificate(session.id, body.productId);

    return NextResponse.json({ success: true, certificate }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao emitir certificado';
    const status = message.includes('FORBIDDEN') ? 403 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
