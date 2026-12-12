import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { createAdminSupabaseClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import {
  callGroqChatWithFailover,
  getAiHealthSnapshot,
} from '@/core/ai/groq-client';

async function requireAdminSession() {
  const supabase = await createServerSupabaseClient();
  const authService = new AuthService(supabase);
  const session = await authService.getCurrentSession();
  if (!session) return { error: NextResponse.json({ error: 'Não autenticado' }, { status: 401 }) };
  const isAdmin = session.roles.some((r) => r === 'ADMIN' || r === 'SUPER_ADMIN');
  if (!isAdmin) {
    return { error: NextResponse.json({ error: 'Acesso restrito ao Admin' }, { status: 403 }) };
  }
  return { session };
}

export async function GET() {
  try {
    const auth = await requireAdminSession();
    if ('error' in auth) return auth.error;

    const snapshot = getAiHealthSnapshot();

    let totalCreditsConsumed = 0;
    let activeAiWallets = 0;
    try {
      const admin = createAdminSupabaseClient();
      const { data } = await admin
        .from('ai_credit_wallets')
        .select('total_consumed');
      activeAiWallets = (data || []).length;
      totalCreditsConsumed = (data || []).reduce(
        (acc, row) => acc + Number(row.total_consumed || 0),
        0
      );
    } catch {
      // Optional if ai_credit_wallets not yet queried
    }

    return NextResponse.json({
      success: true,
      health: snapshot,
      platformAiUsage: {
        activeAiWallets,
        totalCreditsConsumed,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao consultar saúde da IA';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * POST /api/v1/admin/ai-health
 * Runs an on-demand live diagnostic ping against the AI cluster and returns real latency & active model.
 */
export async function POST() {
  try {
    const auth = await requireAdminSession();
    if ('error' in auth) return auth.error;

    const start = Date.now();
    const pingRes = await callGroqChatWithFailover({
      temperature: 0,
      maxTokens: 12,
      timeoutMs: 12_000,
      messages: [
        { role: 'user', content: 'Responda apenas com a palavra: OPERACIONAL' },
      ],
    });
    const latencyMs = Date.now() - start;
    const snapshot = getAiHealthSnapshot();

    return NextResponse.json({
      success: true,
      pingOk: Boolean(pingRes?.content),
      latencyMs,
      modelUsed: pingRes?.modelUsed || null,
      providerUsed: pingRes?.providerUsed || 'FALLBACK_LOCAL',
      reply: pingRes?.content?.trim() || 'Sem resposta das nuvens (Modo Template ativo)',
      health: snapshot,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro no diagnóstico ao vivo da IA';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
