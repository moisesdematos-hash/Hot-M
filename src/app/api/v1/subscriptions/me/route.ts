import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { AuthService } from '@/modules/auth/auth-service';

export async function GET() {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

    const { data, error } = await supabase
      .from('subscriptions')
      .select('id, status, current_period_start, current_period_end, cancelled_at, subscription_plans(id, name, billing_interval, price_minor, currency, products(id, title, slug))')
      .eq('subscriber_id', session.id)
      .order('created_at', { ascending: false });

    if (error) {
      return NextResponse.json({ success: true, subscriptions: [] });
    }

    return NextResponse.json({ success: true, subscriptions: data || [] });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao listar assinaturas';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const subscriptionId = searchParams.get('id');
    if (!subscriptionId) {
      return NextResponse.json({ error: 'ID da assinatura obrigatório' }, { status: 400 });
    }

    const { error } = await supabase
      .from('subscriptions')
      .update({
        status: 'CANCELLED',
        cancelled_at: new Date().toISOString(),
      })
      .eq('id', subscriptionId)
      .eq('subscriber_id', session.id);

    if (error) {
      return NextResponse.json({ error: `Falha ao cancelar assinatura: ${error.message}` }, { status: 400 });
    }

    return NextResponse.json({ success: true, message: 'Assinatura cancelada com sucesso.' });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao cancelar assinatura';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
