import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import {
  AiCoreError,
  AiCoreGateway,
  createTrustedAuthIdentity,
  normalizeAiError,
} from '@/modules/ai-core';
import type { GroqChatOptions } from '@/core/ai/groq-client';
import {
  HOTM_AGENTS_CATALOG,
  HotmAgentsService,
  type HotmAgentId,
} from '@/modules/agents/hotm-agents-service';

const AGENT_MISSION_ALLOWED_ROLES = new Set(['CREATOR', 'ADMIN', 'SUPER_ADMIN']);

const runAgentSchema = z.object({
  agentId: z.enum([
    'SUPER_CEO_AGENT',
    'COPYWRITER_OFFER_AGENT',
    'MARKET_RADAR_AGENT',
    'RETENTION_LTV_AGENT',
    'CLOSER_AGENT',
    'RECOVERY_AGENT',
    'AFFILIATE_SCOUT_AGENT',
    'TRAFFIC_ADS_AGENT',
    'CFO_PRICING_AGENT',
    'GROWTH_AGENT',
    'TUTOR_AGENT',
    'ADMIN_OPS_AGENT',
  ]),
  prompt: z.string().min(3, 'Escreva uma instrução para o agente').max(2000),
  couponAction: z
    .object({
      productId: z.string().uuid(),
      code: z.string().min(3).max(20),
      discountPercent: z.number().int().min(5).max(80),
    })
    .optional(),
  affiliateAction: z
    .object({
      programId: z.string().uuid(),
    })
    .optional(),
  productId: z.string().uuid().optional(),
  projectId: z.string().uuid().optional(),
});

export async function GET() {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();
    if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

    const isAdmin = session.roles.some((r) => r === 'ADMIN' || r === 'SUPER_ADMIN');
    const agents = HOTM_AGENTS_CATALOG.filter((a) => !a.adminOnly || isAdmin);

    const [{ data: products }, { data: programs }, historyRes] = await Promise.all([
      supabase
        .from('products')
        .select('id, title')
        .eq('creator_id', session.id)
        .order('created_at', { ascending: false })
        .limit(30),
      supabase
        .from('affiliate_programs')
        .select('id, commission_percentage, products(id, title, creator_id)')
        .eq('is_active', true)
        .limit(30),
      supabase
        .from('agent_mission_history')
        .select(
          'id, agent_id, agent_name, agent_emoji, prompt, reply, mode, skills_executed, sub_agents_mobilized, action_result, created_at'
        )
        .eq('user_id', session.id)
        .order('created_at', { ascending: false })
        .limit(15),
    ]);

    const affiliatePrograms = (programs || []).map((pg) => {
      const prod = (Array.isArray(pg.products) ? pg.products[0] : pg.products) as
        | { id?: string; title?: string; creator_id?: string }
        | undefined;
      return {
        id: pg.id,
        commissionPercentage: Number(pg.commission_percentage || 30),
        productTitle: prod?.title || 'Produto HOT-M',
        isOwnProduct: prod?.creator_id === session.id,
      };
    });

    return NextResponse.json({
      success: true,
      isAdmin,
      agents,
      creatorProducts: products || [],
      affiliatePrograms,
      missionHistory: historyRes.error ? [] : historyRes.data || [],
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao listar agentes HOT-M';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const [{ data: authData }, session] = await Promise.all([
      supabase.auth.getUser(),
      new AuthService(supabase).getCurrentSession(),
    ]);

    const authenticatedUserId = authData?.user?.id ?? null;
    if (!authenticatedUserId || !session || session.id !== authenticatedUserId) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const identity = createTrustedAuthIdentity({
      userId: authenticatedUserId,
      roles: session.roles,
      authSource: 'SUPABASE_AUTH',
    });

    const isAllowedRole = identity.roles.some((r) => AGENT_MISSION_ALLOWED_ROLES.has(r));
    if (!isAllowedRole) {
      return NextResponse.json(
        { error: 'Acesso negado. Apenas criadores ou administradores podem executar agentes.', code: 'AUTHORIZATION_ERROR' },
        { status: 403 }
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Corpo JSON inválido.', code: 'VALIDATION_ERROR' }, { status: 400 });
    }

    const parsed = runAgentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Pedido inválido para o agente', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const db = getAdminOrFallbackClient(supabase);
    const resolvedProductId = parsed.data.productId ?? parsed.data.couponAction?.productId ?? null;
    const resolvedProjectId = parsed.data.projectId ?? null;

    const executeLlm = async (llmOpts: GroqChatOptions): Promise<{ content: string; modelUsed?: string } | null> => {
      try {
        const gwRes = await AiCoreGateway.execute(
          {
            module: 'agents',
            operation: 'AGENT_MISSION',
            messages: llmOpts.messages,
            temperature: llmOpts.temperature,
            maxTokens: llmOpts.maxTokens,
            productId: resolvedProductId,
            projectId: resolvedProjectId,
            metadata: { route: 'agents/run', agentId: parsed.data.agentId },
          },
          {
            identity,
            supabaseClient: db,
            creditsConsumed: 0,
          }
        );
        return { content: gwRes.content, modelUsed: gwRes.modelUsed };
      } catch (gwErr: unknown) {
        const normalized = normalizeAiError(gwErr);
        if (normalized.code === 'PROVIDER_UNAVAILABLE' || normalized.code === 'PROVIDER_TIMEOUT') {
          return null;
        }
        throw normalized;
      }
    };

    const result = await HotmAgentsService.runAgent({
      supabase,
      userId: authenticatedUserId,
      roles: [...identity.roles],
      agentId: parsed.data.agentId as HotmAgentId,
      prompt: parsed.data.prompt,
      couponAction: parsed.data.couponAction,
      affiliateAction: parsed.data.affiliateAction,
      executeLlm,
    });

    const agentMeta = HOTM_AGENTS_CATALOG.find((a) => a.id === parsed.data.agentId);
    let savedMission: Record<string, unknown> | null = null;
    try {
      const { data: inserted } = await supabase
        .from('agent_mission_history')
        .insert({
          user_id: authenticatedUserId,
          agent_id: parsed.data.agentId,
          agent_name: agentMeta?.name || parsed.data.agentId,
          agent_emoji: agentMeta?.emoji || '🤖',
          prompt: parsed.data.prompt,
          reply: result.reply,
          mode: result.mode,
          skills_executed: result.skillsExecuted,
          sub_agents_mobilized: result.subAgentsMobilized || [],
          action_result: result.actionResult || null,
        })
        .select(
          'id, agent_id, agent_name, agent_emoji, prompt, reply, mode, skills_executed, sub_agents_mobilized, action_result, created_at'
        )
        .maybeSingle();
      if (inserted) savedMission = inserted as Record<string, unknown>;
    } catch {
      // Non-blocking if migration is not yet applied
    }

    return NextResponse.json({ success: true, ...result, savedMission });
  } catch (err: unknown) {
    if (err instanceof AiCoreError) {
      const pub = err.toPublicError();
      const status =
        err.code === 'AUTHENTICATION_ERROR'
          ? 401
          : err.code === 'AUTHORIZATION_ERROR'
          ? 403
          : err.code === 'VALIDATION_ERROR' || err.code === 'POLICY_VIOLATION'
          ? 400
          : 500;
      return NextResponse.json({ error: pub.message, code: pub.code }, { status });
    }
    const message = err instanceof Error ? err.message : 'Erro ao executar agente';
    const status = message.startsWith('FORBIDDEN:') ? 403 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();
    if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const missionId = searchParams.get('missionId');
    if (!missionId || !/^[0-9a-f-]{36}$/i.test(missionId)) {
      return NextResponse.json({ error: 'missionId inválido' }, { status: 400 });
    }

    const { error } = await supabase
      .from('agent_mission_history')
      .delete()
      .eq('id', missionId)
      .eq('user_id', session.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ success: true, deletedId: missionId });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao remover missão';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
