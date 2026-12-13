import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { AuthService } from '@/modules/auth/auth-service';
import {
  buildConversionDocumentFromTranscript,
  extractYouTubeVideoId,
  fetchYouTubeMetadata,
  generateOriginalInspirationFromYouTube,
  parseManualTranscriptText,
  tryFetchYouTubeTranscript,
} from '@/modules/ebook-studio/youtube-service';

export const maxDuration = 60;

const youtubeRequestSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('analyze_original'),
    youtubeUrl: z.string().min(5),
    topicHint: z.string().max(240).optional(),
    language: z.enum(['pt-AO', 'pt-PT', 'en', 'fr', 'es']).optional().default('pt-AO'),
    chaptersCount: z.number().int().min(4).max(12).optional().default(6),
    regenerateTitlesOnly: z.boolean().optional().default(false),
  }),
  z.object({
    action: z.literal('fetch_conversion_source'),
    youtubeUrl: z.string().min(5),
    rightsConfirmed: z.literal(true),
  }),
  z.object({
    action: z.literal('convert_content'),
    youtubeUrl: z.string().min(5),
    rightsConfirmed: z.literal(true),
    manualTranscript: z.string().max(150000).optional(),
    authorName: z.string().max(120).optional(),
    language: z.enum(['pt-AO', 'pt-PT', 'en', 'fr', 'es']).optional().default('pt-AO'),
    chaptersCount: z.number().int().min(2).max(10).optional().default(5),
    includeThumbnailInCover: z.boolean().optional().default(false),
  }),
]);

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const body = await request.json();
    const parsed = youtubeRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: 'Dados inválidos para o módulo YouTube to eBook AI.',
          details: parsed.error.format(),
        },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const videoId = extractYouTubeVideoId(data.youtubeUrl);
    if (!videoId) {
      return NextResponse.json(
        { error: 'Link do YouTube inválido. Use um URL como https://www.youtube.com/watch?v=... ou https://youtu.be/...' },
        { status: 400 }
      );
    }

    const meta = await fetchYouTubeMetadata(videoId);

    // MODO 1 — INSPIRAÇÃO 100% ORIGINAL (NEVER reads transcript as rewrite source)
    if (data.action === 'analyze_original') {
      const blueprint = await generateOriginalInspirationFromYouTube({
        meta,
        topicHint: data.topicHint,
        language: data.language,
        chaptersCount: data.chaptersCount,
        regenerateTitlesOnly: data.regenerateTitlesOnly,
      });

      return NextResponse.json({
        success: true,
        mode: 'ORIGINAL_INSPIRATION',
        blueprint,
      });
    }

    // MODO 2A — Fetch metadata & attempt free caption extraction
    if (data.action === 'fetch_conversion_source') {
      const segments = await tryFetchYouTubeTranscript(videoId);
      const formattedTranscript = segments
        .map((s) => `[${s.timestamp}] ${s.text}`)
        .join('\n');

      return NextResponse.json({
        success: true,
        mode: 'CONTENT_CONVERSION',
        meta,
        transcriptAvailable: segments.length > 0,
        segmentsCount: segments.length,
        transcriptText: formattedTranscript,
      });
    }

    // MODO 2B — Convert authorized transcript into structured EditorialDocumentV2
    const segments = data.manualTranscript?.trim()
      ? parseManualTranscriptText(data.manualTranscript)
      : await tryFetchYouTubeTranscript(videoId);

    if (segments.length === 0) {
      return NextResponse.json(
        {
          error:
            'Não foi possível obter as legendas automaticamente deste vídeo. Cole a transcrição do YouTube (em "Mostrar transcrição") na caixa indicada para concluir a conversão.',
          requiresManualTranscript: true,
          meta,
        },
        { status: 422 }
      );
    }

    const document = buildConversionDocumentFromTranscript({
      meta,
      segments,
      authorName: data.authorName,
      language: data.language,
      chaptersCount: data.chaptersCount,
      includeThumbnailInCover: data.includeThumbnailInCover,
    });

    return NextResponse.json({
      success: true,
      mode: 'CONTENT_CONVERSION',
      document,
      segmentsCount: segments.length,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro no módulo YouTube to eBook AI.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
