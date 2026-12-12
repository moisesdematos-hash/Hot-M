import { NextResponse } from 'next/server';
import { z } from 'zod';

export const maxDuration = 60;
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { AuthService } from '@/modules/auth/auth-service';
import {
  MarketPresetEnum,
  WhiteboardService,
  WhiteboardScene,
} from '@/modules/ai-studio/whiteboard-service';

const ebookRequestSchema = z.object({
  title: z.string().min(2).max(200),
  topic: z.string().min(2).max(240),
  targetAudience: z.string().max(240).optional(),
  authorName: z.string().max(120).optional(),
  marketPreset: MarketPresetEnum.optional().default('ANGOLA_AOA'),
  coverTheme: z.enum(['ORANGE', 'INDIGO', 'EMERALD', 'SLATE']).optional().default('ORANGE'),
  producerKnowledge: z.string().max(12000).optional(),
  chaptersCount: z.number().int().min(1).max(15).optional().default(5),
  minWordsPerChapter: z.number().int().min(1500).max(5000).optional().default(1500),
  language: z.enum(['pt-AO', 'pt-PT', 'en', 'fr', 'es']).optional().default('pt-AO'),
  tone: z.string().max(120).optional(),
  outlineOnly: z.boolean().optional().default(false),
  scenes: z.array(z.record(z.string(), z.unknown())).optional(),
});

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();
    if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

    const body = await request.json();
    const parsed = ebookRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dados inválidos para gerar e-book', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const ebook = await WhiteboardService.generateEbookFromContent({
      title: parsed.data.title,
      topic: parsed.data.topic,
      targetAudience: parsed.data.targetAudience,
      authorName: parsed.data.authorName,
      marketPreset: parsed.data.marketPreset,
      coverTheme: parsed.data.coverTheme,
      producerKnowledge: parsed.data.producerKnowledge,
      chaptersCount: parsed.data.chaptersCount,
      minWordsPerChapter: parsed.data.minWordsPerChapter,
      language: parsed.data.language,
      tone: parsed.data.tone,
      outlineOnly: parsed.data.outlineOnly,
      scenes: (parsed.data.scenes as unknown as WhiteboardScene[]) || [],
    });

    return NextResponse.json({ success: true, ebook });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao gerar e-book';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
