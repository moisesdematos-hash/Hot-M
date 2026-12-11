import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { AuthService } from '@/modules/auth/auth-service';
import {
  MarketPresetEnum,
  WhiteboardService,
} from '@/modules/ai-studio/whiteboard-service';

const marketing360Schema = z.object({
  title: z.string().min(2).max(200),
  topic: z.string().min(2).max(240),
  targetAudience: z.string().max(240).optional(),
  chaptersSummary: z.string().max(6000).optional(),
  marketPreset: MarketPresetEnum.optional().default('ANGOLA_AOA'),
  language: z.enum(['pt-AO', 'pt-PT', 'en', 'fr', 'es']).optional().default('pt-AO'),
});

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();
    if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

    const body = await request.json();
    const parsed = marketing360Schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dados inválidos para gerar Kit 360°', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const kit = await WhiteboardService.generateMarketing360Kit(parsed.data);
    return NextResponse.json({ success: true, kit });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao gerar Kit 360°';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
