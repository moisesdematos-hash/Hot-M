import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { createAdminSupabaseClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import { createTrustedAuthIdentity, type TrustedAuthIdentity } from '@/modules/ai-core';
import { AiCreditsService, type AiCreditOperation } from '@/modules/ai-studio/ai-credits-service';

export const dynamic = 'force-dynamic';

const ADMIN_ROLES = new Set(['ADMIN', 'SUPER_ADMIN']);

const reconcileRequestSchema = z.object({
  operationId: z.string().uuid('operationId inválido'),
  decision: z.enum(['SUCCEEDED', 'COMPENSATE']),
  reason: z.string().trim().min(5, 'Motivo obrigatório (mín. 5 caracteres)').max(300),
});

async function requireVerifiedAdmin(): Promise<
  { error: NextResponse } | { adminUserId: string; operatorIdentity: TrustedAuthIdentity }
> {
  const supabase = await createServerSupabaseClient();
  const [{ data: authData }, session] = await Promise.all([
    supabase.auth.getUser(),
    new AuthService(supabase).getCurrentSession(),
  ]);

  const authenticatedUserId = authData?.user?.id ?? null;
  if (!authenticatedUserId || !session || session.id !== authenticatedUserId) {
    return { error: NextResponse.json({ error: 'Não autenticado' }, { status: 401 }) };
  }

  const isAdmin = session.roles.some((r) => ADMIN_ROLES.has(r));
  if (!isAdmin) {
    return {
      error: NextResponse.json(
        { error: 'Acesso negado. Apenas Administradores podem reconciliar créditos IA.' },
        { status: 403 }
      ),
    };
  }

  const operatorIdentity = createTrustedAuthIdentity({
    userId: authenticatedUserId,
    roles: session.roles,
    authSource: 'SUPABASE_AUTH',
  });

  return { adminUserId: authenticatedUserId, operatorIdentity };
}

export async function GET() {
  try {
    const auth = await requireVerifiedAdmin();
    if ('error' in auth) return auth.error;

    const admin = createAdminSupabaseClient();
    const { data, error } = await admin
      .from('ai_credit_operations')
      .select(
        'id, user_id, operation, credits_cost, idempotency_key, status, error_code, metadata, created_at, updated_at'
      )
      .in('status', ['UNKNOWN', 'RECONCILIATION_REQUIRED', 'FAILED'])
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(
      { success: true, operations: data || [] },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao listar operações para reconciliação';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireVerifiedAdmin();
    if ('error' in auth) return auth.error;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Corpo JSON inválido.' }, { status: 400 });
    }

    const parsed = reconcileRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Pedido de reconciliação inválido.', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const admin = createAdminSupabaseClient();
    const { data: op, error: fetchErr } = await admin
      .from('ai_credit_operations')
      .select('id, user_id, operation, idempotency_key, status, credits_cost')
      .eq('id', parsed.data.operationId)
      .maybeSingle();

    if (fetchErr || !op) {
      return NextResponse.json({ error: 'Operação de créditos não encontrada.' }, { status: 404 });
    }

    if (op.status !== 'UNKNOWN' && op.status !== 'RECONCILIATION_REQUIRED' && op.status !== 'FAILED') {
      return NextResponse.json(
        { error: `Operação no estado '${op.status}' não é elegível para reconciliação.`, status: op.status },
        { status: 409 }
      );
    }

    if (parsed.data.decision === 'SUCCEEDED') {
      const tr = await AiCreditsService.transitionOperationState({
        supabase: admin,
        operationId: op.id,
        userId: op.user_id,
        nextStatus: 'SUCCEEDED',
        resultPayload: {
          reconciledBy: auth.adminUserId,
          reconciliationNote: parsed.data.reason,
        },
      });

      if (!tr.transitioned) {
        return NextResponse.json(
          { error: tr.error || 'Falha ao reconciliar operação como SUCCEEDED.', outcome: tr.outcome },
          { status: 409 }
        );
      }

      return NextResponse.json(
        {
          success: true,
          operationId: op.id,
          decision: 'SUCCEEDED',
          status: 'SUCCEEDED',
          reconciledBy: auth.adminUserId,
        },
        { status: 200, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    // Decisão COMPENSATE: se ainda estiver UNKNOWN, promove para RECONCILIATION_REQUIRED antes da compensação reconciliada
    if (op.status === 'UNKNOWN') {
      const trRec = await AiCreditsService.transitionOperationState({
        supabase: admin,
        operationId: op.id,
        userId: op.user_id,
        nextStatus: 'RECONCILIATION_REQUIRED',
        errorCode: 'ADMIN_RECONCILIATION_STARTED',
      });
      if (!trRec.transitioned) {
        return NextResponse.json(
          { error: trRec.error || 'Falha ao promover operação UNKNOWN para RECONCILIATION_REQUIRED.', outcome: trRec.outcome },
          { status: 409 }
        );
      }
    }

    // Compensação atómica reconciliada com TrustedAuthIdentity do Admin
    const comp = await AiCreditsService.compensateCredits({
      supabase: admin,
      userId: op.user_id,
      operation: op.operation as AiCreditOperation,
      idempotencyKey: op.idempotency_key,
      reason: `ADMIN_RECONCILED:${parsed.data.reason}`,
      reconciled: true,
      operatorIdentity: auth.operatorIdentity,
      reconciliationNote: parsed.data.reason,
    });

    if (!comp.compensated && !comp.alreadyCompensated) {
      return NextResponse.json(
        { error: comp.error || 'Não foi possível compensar os créditos.', outcome: comp.outcome },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        operationId: op.id,
        decision: 'COMPENSATE',
        status: 'COMPENSATED',
        compensated: comp.compensated,
        alreadyCompensated: comp.alreadyCompensated,
        remainingCredits: comp.remainingCredits,
        reconciledBy: auth.adminUserId,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao reconciliar operação de créditos IA';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
