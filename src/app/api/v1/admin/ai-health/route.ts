import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import {
  createAdminSupabaseClient,
  getAdminOrFallbackClient,
} from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import { getAiHealthSnapshot } from '@/core/ai/groq-client';
import {
  AiCoreError,
  AiCoreGateway,
  createTrustedAuthIdentity,
  normalizeAiError,
} from '@/modules/ai-core';

async function requireAdminSession() {
  const supabase = await createServerSupabaseClient();
  const [{ data: authData }, session] = await Promise.all([
    supabase.auth.getUser(),
    new AuthService(supabase).getCurrentSession(),
  ]);

  const authenticatedUserId = authData?.user?.id ?? null;
  if (!authenticatedUserId || !session || session.id !== authenticatedUserId) {
    return { error: NextResponse.json({ error: 'Não autenticado' }, { status: 401 }) };
  }

  const isAdmin = session.roles.some((r) => r === 'ADMIN' || r === 'SUPER_ADMIN');
  if (!isAdmin) {
    return {
      error: NextResponse.json(
        { error: 'Acesso restrito ao Admin', code: 'AUTHORIZATION_ERROR' },
        { status: 403 }
      ),
    };
  }

  return { supabase, session, authenticatedUserId };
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

    const identity = createTrustedAuthIdentity({
      userId: auth.authenticatedUserId,
      roles: auth.session.roles,
      authSource: 'SUPABASE_AUTH',
    });
    const db = getAdminOrFallbackClient(auth.supabase);
    const start = Date.now();

    try {
      const gatewayRes = await AiCoreGateway.execute(
        {
          module: 'admin',
          operation: 'ADMIN_DIAGNOSTIC',
          temperature: 0,
          maxTokens: 12,
          timeoutMs: 12_000,
          messages: [
            { role: 'user', content: 'Responda apenas com a palavra: OPERACIONAL' },
          ],
          productId: null,
          projectId: null,
          metadata: { route: 'admin/ai-health' },
        },
        {
          identity,
          supabaseClient: db,
          creditsConsumed: 0,
        }
      );

      const latencyMs = gatewayRes.latencyMs ?? Date.now() - start;
      const snapshot = getAiHealthSnapshot();

      return NextResponse.json({
        success: true,
        pingOk: true,
        latencyMs,
        modelUsed: gatewayRes.modelUsed || null,
        providerUsed: gatewayRes.providerUsed || 'GROQ',
        reply: gatewayRes.content.trim(),
        health: snapshot,
      });
    } catch (gatewayErr: unknown) {
      const normalized = normalizeAiError(gatewayErr);
      // Fallback local permitido APENAS em indisponibilidade ou timeout do fornecedor
      if (normalized.code === 'PROVIDER_UNAVAILABLE' || normalized.code === 'PROVIDER_TIMEOUT') {
        const latencyMs = Date.now() - start;
        const snapshot = getAiHealthSnapshot();
        return NextResponse.json({
          success: true,
          pingOk: false,
          latencyMs,
          modelUsed: null,
          providerUsed: 'FALLBACK_LOCAL',
          reply: 'Sem resposta das nuvens (Modo Template ativo)',
          health: snapshot,
        });
      }
      // Erros de segurança, autorização, validação ou inesperados NUNCA acionam fallback
      throw normalized;
    }
  } catch (err: unknown) {
    const normalized = err instanceof AiCoreError ? err : normalizeAiError(err);
    const publicErr = normalized.toPublicError();
    const status =
      normalized.code === 'AUTHENTICATION_ERROR'
        ? 401
        : normalized.code === 'AUTHORIZATION_ERROR'
        ? 403
        : normalized.code === 'VALIDATION_ERROR' || normalized.code === 'POLICY_VIOLATION'
        ? 400
        : 500;
    return NextResponse.json({ error: publicErr.message, code: publicErr.code }, { status });
  }
}
