import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { createAdminSupabaseClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import {
  AiCreditsService,
  AiCreditServiceError,
} from '@/modules/ai-studio/ai-credits-service';
import { createTrustedAuthIdentity } from '@/modules/ai-core/context/request-context';

const grantSchema = z.object({
  userId: z.string().uuid('ID de utilizador inválido'),
  amount: z.number().int().min(1).max(100000),
  reason: z.string().min(2).max(120).optional().default('ADMIN_BONUS'),
  planTier: z.enum(['STARTER', 'PRO', 'AGENCY']).optional(),
  idempotencyKey: z.string().trim().min(1).max(160).optional(),
});

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user: authUser },
      error: authErr,
    } = await supabase.auth.getUser();
    if (authErr || !authUser) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();
    if (!session || session.id !== authUser.id) {
      return NextResponse.json({ error: 'Sessão inválida ou divergente' }, { status: 401 });
    }

    const isAdmin = session.roles.some((r) => r === 'ADMIN' || r === 'SUPER_ADMIN');
    if (!isAdmin) {
      return NextResponse.json(
        { error: 'Acesso restrito a Administradores HOT-M' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = grantSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Dados inválidos para atribuir créditos' }, { status: 400 });
    }

    const headerKey = request.headers.get('x-idempotency-key')?.trim() || '';
    const idempotencyKey = headerKey || parsed.data.idempotencyKey || '';
    if (!idempotencyKey) {
      return NextResponse.json(
        { error: 'Cabeçalho X-Idempotency-Key ou campo idempotencyKey obrigatório.' },
        { status: 400 }
      );
    }

    const actorIdentity = createTrustedAuthIdentity({
      userId: authUser.id,
      roles: session.roles,
      authSource: 'SUPABASE_AUTH',
    });

    const admin = createAdminSupabaseClient();
    const result = await AiCreditsService.grantCredits({
      supabase: admin,
      userId: parsed.data.userId,
      amount: parsed.data.amount,
      reason: parsed.data.reason,
      planTier: parsed.data.planTier,
      grantType: 'ADMIN_BONUS',
      actorIdentity,
      idempotencyKey,
    });

    return NextResponse.json({
      success: true,
      outcome: result.outcome,
      grantTransactionId: result.grantTransactionId,
      wallet: result,
      message:
        result.outcome === 'ALREADY_GRANTED'
          ? 'Concessão já processada anteriormente para esta chave de idempotência.'
          : `+${parsed.data.amount} créditos atribuídos com sucesso!`,
    });
  } catch (err: unknown) {
    if (err instanceof AiCreditServiceError) {
      const status =
        err.code === 'IDEMPOTENCY_CONFLICT'
          ? 409
          : err.code === 'UNAUTHORIZED_GRANT' || err.code === 'COMPENSATION_BYPASS_BLOCKED'
            ? 403
            : err.code === 'GRANT_PERSISTENCE_ERROR'
              ? 500
              : 400;
      return NextResponse.json({ error: err.message, code: err.code }, { status });
    }
    const message = err instanceof Error ? err.message : 'Erro ao atribuir créditos';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
