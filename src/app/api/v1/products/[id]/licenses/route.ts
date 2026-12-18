import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import { LicenseService } from '@/modules/licenses/license-service';

async function verifyProductOwnership(productId: string) {
  const supabase = await createServerSupabaseClient();
  const authService = new AuthService(supabase);
  const session = await authService.getCurrentSession();

  if (!session) {
    return { error: NextResponse.json({ error: 'Não autenticado' }, { status: 401 }) };
  }

  const adminDb = getAdminOrFallbackClient(supabase);
  const { data: product } = await adminDb
    .from('products')
    .select('id, creator_id, title, product_type')
    .eq('id', productId)
    .maybeSingle();

  if (!product) {
    return { error: NextResponse.json({ error: 'Produto não encontrado' }, { status: 404 }) };
  }

  const isPrivileged = session.roles.includes('ADMIN') || session.roles.includes('SUPER_ADMIN');
  if (product.creator_id !== session.id && !isPrivileged) {
    return { error: NextResponse.json({ error: 'Sem permissão para gerir licenças deste produto' }, { status: 403 }) };
  }

  return { adminDb, product, session };
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: productId } = await context.params;
    const check = await verifyProductOwnership(productId);
    if ('error' in check) return check.error;

    const service = new LicenseService(check.adminDb);
    const licenses = await service.listProductLicenses(productId, check.product.creator_id);

    return NextResponse.json({
      success: true,
      product: {
        id: check.product.id,
        title: check.product.title,
        productType: check.product.product_type,
      },
      licenses,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao listar licenças';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: productId } = await context.params;
    const check = await verifyProductOwnership(productId);
    if ('error' in check) return check.error;

    const body = await request.json().catch(() => ({}));
    const service = new LicenseService(check.adminDb);

    const license = await service.createManualLicense({
      productId,
      creatorId: check.product.creator_id,
      buyerEmail: typeof body.buyerEmail === 'string' ? body.buyerEmail : null,
      planName: typeof body.planName === 'string' ? body.planName : undefined,
      maxActivations: typeof body.maxActivations === 'number' ? body.maxActivations : Number(body.maxActivations || 1),
      expiresInDays:
        body.expiresInDays !== undefined && body.expiresInDays !== null && body.expiresInDays !== ''
          ? Number(body.expiresInDays)
          : null,
    });

    return NextResponse.json({ success: true, license }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao emitir licença';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: productId } = await context.params;
    const check = await verifyProductOwnership(productId);
    if ('error' in check) return check.error;

    const body = await request.json().catch(() => ({}));
    const licenseId = typeof body.licenseId === 'string' ? body.licenseId : '';
    const action = typeof body.action === 'string' ? body.action : '';

    if (!licenseId) {
      return NextResponse.json({ error: 'licenseId é obrigatório.' }, { status: 400 });
    }

    const service = new LicenseService(check.adminDb);

    if (action === 'RESET_ACTIVATIONS') {
      const updated = await service.resetLicenseActivations({
        licenseId,
        productId,
        creatorId: check.product.creator_id,
      });
      return NextResponse.json({ success: true, license: updated });
    }

    const status = body.status as 'ACTIVE' | 'SUSPENDED' | 'REVOKED';
    if (!['ACTIVE', 'SUSPENDED', 'REVOKED'].includes(status)) {
      return NextResponse.json({ error: 'status válido (ACTIVE, SUSPENDED, REVOKED) é obrigatório.' }, { status: 400 });
    }

    const updated = await service.updateLicenseStatus({
      licenseId,
      productId,
      creatorId: check.product.creator_id,
      status,
      reason: typeof body.reason === 'string' ? body.reason : undefined,
    });

    return NextResponse.json({ success: true, license: updated });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao actualizar licença';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
