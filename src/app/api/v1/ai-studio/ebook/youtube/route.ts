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
  type TrustedAuthIdentity,
} from '@/modules/ai-core';
import type { GroqChatOptions } from '@/core/ai/groq-client';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  buildConversionDocumentFromTranscript,
  extractYouTubeVideoId,
  fetchYouTubeMetadata,
  generateOriginalInspirationFromYouTube,
  InvalidTranscriptTimestampError,
  parseManualTranscriptText,
  tryFetchYouTubeTranscript,
} from '@/modules/ebook-studio/youtube-service';

export const maxDuration = 60;

const optionalUuidSchema = z.preprocess(
  (v) => (v === '' ? null : v),
  z.string().uuid().nullable().optional()
);

const youtubeRequestSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('analyze_original'),
    youtubeUrl: z.string().min(5),
    topicHint: z.string().max(240).optional(),
    language: z.enum(['pt-AO', 'pt-PT', 'en', 'fr', 'es']).optional().default('pt-AO'),
    chaptersCount: z.number().int().min(1).max(20).optional().default(6),
    regenerateTitlesOnly: z.boolean().optional().default(false),
    productId: optionalUuidSchema,
    projectId: optionalUuidSchema,
    studioProjectId: optionalUuidSchema,
  }),
  z.object({
    action: z.literal('fetch_conversion_source'),
    youtubeUrl: z.string().min(5),
    rightsConfirmed: z.literal(true),
    language: z.enum(['pt-AO', 'pt-PT', 'en', 'fr', 'es']).optional(),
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

function buildGatewayExecutor(params: {
  identity: TrustedAuthIdentity;
  db: SupabaseClient;
  productId: string | null;
  projectId: string | null;
  videoId: string;
}) {
  return async (llmOpts: GroqChatOptions): Promise<{ content: string } | null> => {
    try {
      const gatewayResult = await AiCoreGateway.execute(
        {
          module: 'ebook-studio',
          operation: 'EBOOK_IDEATION',
          messages: llmOpts.messages,
          temperature: llmOpts.temperature,
          maxTokens: llmOpts.maxTokens,
          jsonMode: llmOpts.jsonMode,
          productId: params.productId,
          projectId: params.projectId,
          metadata: { route: 'ebook/youtube', action: 'analyze_original', videoId: params.videoId },
        },
        {
          identity: params.identity,
          supabaseClient: params.db,
          creditsConsumed: 0,
        }
      );
      return { content: gatewayResult.content };
    } catch (gatewayErr: unknown) {
      const normalized = normalizeAiError(gatewayErr);
      // Fallback heurístico permitido APENAS em indisponibilidade ou timeout do fornecedor
      if (normalized.code === 'PROVIDER_UNAVAILABLE' || normalized.code === 'PROVIDER_TIMEOUT') {
        return null;
      }
      // Erros de segurança, autorização, política, validação ou internos NUNCA acionam fallback
      throw normalized;
    }
  };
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

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: 'Corpo JSON inválido para o módulo YouTube to eBook AI.' },
        { status: 400 }
      );
    }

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
      const db = getAdminOrFallbackClient(supabase);
      const identity = createTrustedAuthIdentity({
        userId: authenticatedUserId,
        roles: session.roles,
        authSource: 'SUPABASE_AUTH',
      });

      const blueprint = await generateOriginalInspirationFromYouTube(
        {
          meta,
          topicHint: data.topicHint,
          language: data.language,
          chaptersCount: data.chaptersCount,
          regenerateTitlesOnly: data.regenerateTitlesOnly,
        },
        {
          executeLlm: buildGatewayExecutor({
            identity,
            db,
            productId: data.productId ?? null,
            projectId: data.projectId ?? data.studioProjectId ?? null,
            videoId,
          }),
        }
      );

      return NextResponse.json({
        success: true,
        mode: 'ORIGINAL_INSPIRATION',
        blueprint,
      });
    }

    // MODO 2A — Fetch metadata & attempt free caption extraction
    if (data.action === 'fetch_conversion_source') {
      const segments = await tryFetchYouTubeTranscript(videoId, data.language);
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
    let segments;
    if (data.manualTranscript?.trim()) {
      try {
        segments = parseManualTranscriptText(data.manualTranscript);
      } catch (tsErr: unknown) {
        if (tsErr instanceof InvalidTranscriptTimestampError) {
          return NextResponse.json(
            { error: tsErr.message, code: 'VALIDATION_ERROR' },
            { status: 400 }
          );
        }
        throw tsErr;
      }
    } else {
      segments = await tryFetchYouTubeTranscript(videoId, data.language);
    }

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
