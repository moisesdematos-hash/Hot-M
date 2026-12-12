import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { createAdminSupabaseClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import { AiCreditsService } from '@/modules/ai-studio/ai-credits-service';
import {
  TemplateAgentBuilderService,
  type SellableTemplateFormat,
} from '@/modules/ai-studio/template-agent-builder';

const builderSchema = z.object({
  kind: z.enum(['TEMPLATE', 'AI_AGENT']),
  title: z.string().min(2, 'Nome obrigatório').max(180),
  niche: z.string().min(2, 'Nicho obrigatório').max(180),
  format: z
    .enum(['NOTION_WORKSPACE', 'SPREADSHEET_CSV', 'LANDING_PAGE_HTML', 'OPERATIONAL_KIT'])
    .optional()
    .default('NOTION_WORKSPACE'),
  channel: z.string().max(120).optional(),
  targetAudience: z.string().max(240).optional(),
  language: z.enum(['pt-AO', 'pt-PT', 'en', 'fr', 'es']).optional().default('pt-AO'),
});

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();
    if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

    const body = await request.json();
    const parsed = builderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dados inválidos para gerar ativo', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const admin = createAdminSupabaseClient();
    const creditCheck = await AiCreditsService.consumeCredits({
      supabase: admin,
      userId: session.id,
      roles: session.roles,
      operation: 'MARKETING_360', // 5 credits (unlimited for Admin)
      metadata: { builderKind: parsed.data.kind, title: parsed.data.title },
    });

    if (!creditCheck.allowed) {
      return NextResponse.json(
        { error: creditCheck.error || 'Créditos IA insuficientes', remainingCredits: creditCheck.remainingCredits },
        { status: 402 }
      );
    }

    if (parsed.data.kind === 'TEMPLATE') {
      const asset = await TemplateAgentBuilderService.generateSellableTemplate({
        title: parsed.data.title,
        niche: parsed.data.niche,
        format: parsed.data.format as SellableTemplateFormat,
        targetAudience: parsed.data.targetAudience,
        language: parsed.data.language,
      });
      return NextResponse.json({ success: true, asset, remainingCredits: creditCheck.remainingCredits });
    }

    const asset = await TemplateAgentBuilderService.generateSellableAgentBlueprint({
      agentName: parsed.data.title,
      niche: parsed.data.niche,
      channel: parsed.data.channel,
      targetAudience: parsed.data.targetAudience,
      language: parsed.data.language,
    });

    return NextResponse.json({ success: true, asset, remainingCredits: creditCheck.remainingCredits });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao gerar Template / Agente IA';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
