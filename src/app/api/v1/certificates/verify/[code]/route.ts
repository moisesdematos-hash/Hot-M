import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { CertificateService } from '@/modules/certificates/certificate-service';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await params;
    const supabase = await createServerSupabaseClient();
    const service = new CertificateService(supabase);
    const certificate = await service.verifyByCode(code);

    if (!certificate) {
      return NextResponse.json(
        { error: 'Certificado não encontrado ou código inválido.' },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, certificate });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao verificar certificado';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
