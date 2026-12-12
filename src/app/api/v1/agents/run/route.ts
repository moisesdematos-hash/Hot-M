import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { AuthService } from '@/modules/auth/auth-service';
import {
  HOTM_AGENTS_CATALOG,
  HotmAgentsService,
  type HotmAgentId,
} from '@/modules/agents/hotm-agents-service';

const runAgentSchema = z.object({
  agentId: z.enum(['CLOSER_AGENT', 'GROWTH_AGENT', 'TUTOR_AGENT', 'ADMIN_OPS_AGENT']),
  prompt: z.string().min(3, 'Escreva uma instrução para o agente').max(2000),
  couponAction: z
    .object({
      productId: z.string().uuid(),
      code: z.string().min(3).max(20),
      discountPercent: z.number().int().min(5).max(80),
    })
    .optional(),
});

export async function GET() {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();
    if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

    const isAdmin = session.roles.some((r) => r === 'ADMIN' || r === 'SUPER_ADMIN');
    const agents = HOTM_AGENTS_CATALOG.filter((a) => !a.adminOnly || isAdmin);

    const { data: products } = await supabase
      .from('products')
      .select('id, title')
      .eq('creator_id', session.id)
      .order('created_at', { ascending: false })
      .limit(30);

    return NextResponse.json({
      success: true,
      isAdmin,
      agents,
      creatorProducts: products || [],
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao listar agentes HOT-M';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();
    if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

    const body = await request.json();
    const parsed = runAgentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Pedido inválido para o agente', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const result = await HotmAgentsService.runAgent({
      supabase,
      userId: session.id,
      roles: session.roles,
      agentId: parsed.data.agentId as HotmAgentId,
      prompt: parsed.data.prompt,
      couponAction: parsed.data.couponAction,
    });

    return NextResponse.json({ success: true, ...result });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao executar agente';
    const status = message.startsWith('FORBIDDEN:') ? 403 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
