import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { AuthService } from '@/modules/auth/auth-service';
import {
  MarketPresetEnum,
  WhiteboardService,
} from '@/modules/ai-studio/whiteboard-service';

const reviewSchema = z.object({
  bookTitle: z.string().min(2).max(200),
  chapterTitle: z.string().min(2).max(240),
  content: z.string().min(50).max(50000),
  language: z.enum(['pt-AO', 'pt-PT', 'en', 'fr', 'es']).optional().default('pt-AO'),
  marketPreset: MarketPresetEnum.optional().default('ANGOLA_AOA'),
});

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();
    if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

    const body = await request.json();
    const parsed = reviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dados inválidos para revisão editorial', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const result = await WhiteboardService.reviewAndPolishChapter(parsed.data);
    return NextResponse.json({ success: true, ...result });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro na revisão editorial';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
