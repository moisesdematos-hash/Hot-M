import { NextResponse } from 'next/server';
import { z } from 'zod';

export const maxDuration = 60;
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import {
  AiCoreError,
  AiCoreGateway,
  createTrustedAuthIdentity,
  normalizeAiError,
} from '@/modules/ai-core';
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
  productId: z.string().uuid().optional(),
  projectId: z.string().uuid().optional(),
});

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

    const body = await request.json();
    const parsed = ebookRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dados inválidos para gerar e-book' },
        { status: 400 }
      );
    }

    const db = getAdminOrFallbackClient(supabase);
    const identity = createTrustedAuthIdentity({
      userId: authenticatedUserId,
      roles: session.roles,
      authSource: 'SUPABASE_AUTH',
    });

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
      executeLlm: async (llmOpts) => {
        try {
          const gatewayResult = await AiCoreGateway.execute(
            {
              module: 'ebook-studio',
              operation: 'EBOOK_GENERATION',
              messages: llmOpts.messages,
              temperature: llmOpts.temperature,
              maxTokens: llmOpts.maxTokens,
              jsonMode: llmOpts.jsonMode,
              preferLongFormCloud: llmOpts.preferLongFormCloud,
              productId: parsed.data.productId ?? null,
              projectId: parsed.data.projectId ?? null,
              metadata: { route: 'ebook', title: parsed.data.title },
            },
            {
              identity,
              supabaseClient: db,
            }
          );
          return { content: gatewayResult.content };
        } catch (gatewayErr: unknown) {
          const normalized = normalizeAiError(gatewayErr);
          // Fallback local EBOOK_TEMPLATE_ENGINE permitido APENAS em indisponibilidade ou timeout do fornecedor
          if (normalized.code === 'PROVIDER_UNAVAILABLE' || normalized.code === 'PROVIDER_TIMEOUT') {
            return null;
          }
          // Erros de segurança, autorização, validação ou inesperados NUNCA acionam fallback
          throw normalized;
        }
      },
    });

    return NextResponse.json({ success: true, ebook });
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
