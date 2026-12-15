import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import { ProductService } from '@/modules/products/product-service';
import { transitionProductStatusSchema } from '@/modules/products/schemas';

export async function POST(
  request: Request,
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

    const json = await request.json();
    const parsed = transitionProductStatusSchema.safeParse(json);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dados inválidos', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const isModerator = session.roles.some((r) =>
      ['ADMIN', 'SUPER_ADMIN', 'COMPLIANCE'].includes(r)
    );
    const productService = new ProductService(
      isModerator ? getAdminOrFallbackClient(supabase) : supabase
    );
    const requestId = crypto.randomUUID();

    let updated;
    if (parsed.data.status === 'PUBLISHED') {
      const current = await productService.getProductById(id);
      if (current?.status === 'DRAFT') {
        await productService.transitionStatus({
          actorId: session.id,
          roles: session.roles,
          productId: id,
          nextStatus: 'UNDER_REVIEW',
          reason: parsed.data.reason,
          requestId,
        });
      }
      updated = await productService.transitionStatus({
        actorId: session.id,
        roles: session.roles,
        productId: id,
        nextStatus: 'PUBLISHED',
        reason: parsed.data.reason,
        requestId,
      });
    } else {
      updated = await productService.transitionStatus({
        actorId: session.id,
        roles: session.roles,
        productId: id,
        nextStatus: parsed.data.status,
        reason: parsed.data.reason,
        requestId,
      });
    }

    return NextResponse.json({ success: true, product: updated });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Falha na transição de status';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
