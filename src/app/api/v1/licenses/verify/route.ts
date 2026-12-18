import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { LicenseService } from '@/modules/licenses/license-service';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body.licenseKey !== 'string' || !body.licenseKey.trim()) {
      return NextResponse.json(
        { valid: false, status: 'NOT_FOUND', reason: 'Campo licenseKey é obrigatório.' },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const supabase = await createServerSupabaseClient();
    const adminDb = getAdminOrFallbackClient(supabase);
    const service = new LicenseService(adminDb);

    const result = await service.verifyLicense({
      licenseKey: body.licenseKey,
      productId: typeof body.productId === 'string' ? body.productId : undefined,
      instanceId: typeof body.instanceId === 'string' ? body.instanceId : undefined,
      domain: typeof body.domain === 'string' ? body.domain : undefined,
      activate: Boolean(body.activate),
    });

    return NextResponse.json(result, {
      status: result.valid ? 200 : 403,
      headers: CORS_HEADERS,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao validar licença';
    return NextResponse.json(
      { valid: false, error: message },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
