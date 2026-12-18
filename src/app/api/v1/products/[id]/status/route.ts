import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import { ProductService } from '@/modules/products/product-service';
import { CommercialReadinessService } from '@/modules/products/commercial-readiness';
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

    const candidateAdminDb = getAdminOrFallbackClient(supabase);
    let db = candidateAdminDb;
    const probe = await candidateAdminDb
      .from('products')
      .select('id')
      .eq('id', id)
      .maybeSingle();
    if (probe.error || !probe.data) {
      db = supabase;
    }

    const productService = new ProductService(db);
    const requestId = crypto.randomUUID();

    let updated;
    if (parsed.data.status === 'PUBLISHED') {
      // Revalidação obrigatória de prontidão comercial antes da publicação no Hotplace
      const readinessService = new CommercialReadinessService(db);
      const readiness = await readinessService.evaluate(id, {
        userId: session.id,
        roles: session.roles,
      });

      if (readiness.status !== 'PRONTO') {
        const missingList = [
          ...readiness.blockers.map((b) => b.label),
          ...readiness.pendingRequirements.map((p) => p.label),
        ];
        const missingSummary =
          missingList.length > 0 ? ` Faltam: ${missingList.join('; ')}.` : '';
        return NextResponse.json(
          {
            error: `PUBLICACAO_BLOQUEADA: O produto ainda não cumpre os requisitos obrigatórios.${missingSummary}`,
            readiness,
          },
          { status: 422 }
        );
      }

      const current = await productService.getProductById(id);
      const previousStatus = current?.status || 'DRAFT';
      if (previousStatus === 'DRAFT') {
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

      try {
        await db.from('audit_logs').insert({
          actor_id: session.id,
          actor_role: session.roles[0] || 'CREATOR',
          action: 'product:published_explicit',
          entity: 'products',
          entity_id: id,
          before_state: { status: previousStatus },
          after_state: { status: 'PUBLISHED', readinessValidatedAt: readiness.validatedAt },
          request_id: requestId,
        });
      } catch {
        // Non-blocking audit insert if fallback user client lacks audit_logs insert RLS
      }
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
    const status = message.includes('FORBIDDEN')
      ? 403
      : message.includes('PRODUCT_NOT_FOUND')
      ? 404
      : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
