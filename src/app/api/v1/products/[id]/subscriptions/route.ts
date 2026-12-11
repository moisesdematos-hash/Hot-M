import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { AuthService } from '@/modules/auth/auth-service';
import {
  SubscriptionService,
  createSubscriptionPlanSchema,
} from '@/modules/subscriptions/subscription-service';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: productId } = await params;
    const supabase = await createServerSupabaseClient();
    const service = new SubscriptionService(supabase);
    const plans = await service.listProductPlans(productId);
    return NextResponse.json({ success: true, plans });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao listar planos de assinatura';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: productId } = await params;
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const body = await request.json();
    const parsed = createSubscriptionPlanSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dados do plano inválidos', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const service = new SubscriptionService(supabase);
    const plan = await service.createPlan(session.id, productId, parsed.data);
    return NextResponse.json({ success: true, plan }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao criar plano de assinatura';
    const status = message.includes('FORBIDDEN') ? 403 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
