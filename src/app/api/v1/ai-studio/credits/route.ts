import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import {
  AI_OPERATION_COSTS,
  AI_PLANS,
  AiCreditsService,
} from '@/modules/ai-studio/ai-credits-service';

export async function GET() {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();
    if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

    const admin = getAdminOrFallbackClient(supabase);
    const wallet = await AiCreditsService.getWallet(admin, session.id, session.roles);

    let transactions: Array<{
      id: string;
      delta_credits: number;
      operation: string;
      created_at: string;
    }> = [];

    try {
      const { data } = await admin
        .from('ai_credit_transactions')
        .select('id, delta_credits, operation, created_at')
        .eq('user_id', session.id)
        .order('created_at', { ascending: false })
        .limit(10);
      transactions = data || [];
    } catch {
      transactions = [];
    }

    return NextResponse.json({
      success: true,
      wallet,
      plans: AI_PLANS,
      operationCosts: AI_OPERATION_COSTS,
      transactions,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao consultar créditos IA';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
