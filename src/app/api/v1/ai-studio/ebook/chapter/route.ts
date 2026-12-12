import { NextResponse } from 'next/server';
import { z } from 'zod';

export const maxDuration = 60;
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { createAdminSupabaseClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import {
  MarketPresetEnum,
  WhiteboardService,
} from '@/modules/ai-studio/whiteboard-service';
import { AiCreditsService } from '@/modules/ai-studio/ai-credits-service';

const chapterRequestSchema = z.object({
  bookTitle: z.string().min(2).max(200),
  topic: z.string().min(2).max(240),
  targetAudience: z.string().max(240).optional(),
  chapterNumber: z.number().int().min(1).max(20),
  totalChapters: z.number().int().min(1).max(20),
  chapterTitle: z.string().min(2).max(240),
  chapterFocus: z.string().max(600).optional(),
  minWordsPerChapter: z.number().int().min(1500).max(5000).optional().default(1500),
  language: z.enum(['pt-AO', 'pt-PT', 'en', 'fr', 'es']).optional().default('pt-AO'),
  tone: z.string().max(120).optional(),
  marketPreset: MarketPresetEnum.optional().default('ANGOLA_AOA'),
  previousChaptersSummary: z.string().max(4000).optional(),
  producerKnowledge: z.string().max(12000).optional(),
  existingContent: z.string().max(45000).optional(),
});

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();
    if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

    const body = await request.json();
    const parsed = chapterRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dados inválidos para gerar capítulo', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const adminClient = createAdminSupabaseClient();
    const creditCheck = await AiCreditsService.consumeCredits({
      supabase: adminClient,
      userId: session.id,
      roles: session.roles,
      operation: 'EBOOK_CHAPTER',
      metadata: { bookTitle: parsed.data.bookTitle, chapterNumber: parsed.data.chapterNumber },
    });
    if (!creditCheck.allowed) {
      return NextResponse.json(
        { error: creditCheck.error || 'Créditos IA insuficientes', remainingCredits: creditCheck.remainingCredits },
        { status: 402 }
      );
    }

    const result = await WhiteboardService.generateEbookChapter({
      ...parsed.data,
      strictAi: true,
    });

    if (result.generatedBy !== 'GROQ_AI' || !result.content.trim()) {
      return NextResponse.json(
        {
          error:
            'AI_RATE_LIMITED: A IA atingiu o limite temporário por minuto. A aguardar renovação automática da cota...',
          retryAfterSeconds: 15,
        },
        { status: 503 }
      );
    }

    return NextResponse.json({ success: true, remainingCredits: creditCheck.remainingCredits, ...result });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao escrever capítulo do e-book';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
