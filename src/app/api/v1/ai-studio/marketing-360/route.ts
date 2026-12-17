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
import {
  MarketPresetEnum,
  WhiteboardService,
} from '@/modules/ai-studio/whiteboard-service';

const optionalUuidSchema = z.preprocess(
  (v) => (v === '' ? null : v),
  z.string().uuid().nullable().optional()
);

const marketing360Schema = z.object({
  title: z.string().min(2).max(200),
  topic: z.string().min(2).max(240),
  targetAudience: z.string().max(240).optional(),
  chaptersSummary: z.string().max(6000).optional(),
  marketPreset: MarketPresetEnum.optional().default('ANGOLA_AOA'),
  language: z.enum(['pt-AO', 'pt-PT', 'en', 'fr', 'es']).optional().default('pt-AO'),
  productId: optionalUuidSchema,
  projectId: optionalUuidSchema,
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

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: 'Corpo JSON inválido para gerar Kit 360°' },
        { status: 400 }
      );
    }

    const parsed = marketing360Schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dados inválidos para gerar Kit 360°' },
        { status: 400 }
      );
    }

    const db = getAdminOrFallbackClient(supabase);
    const identity = createTrustedAuthIdentity({
      userId: authenticatedUserId,
      roles: session.roles,
      authSource: 'SUPABASE_AUTH',
    });

    const { productId, projectId, ...kitInput } = parsed.data;

    const kit = await WhiteboardService.generateMarketing360Kit({
      ...kitInput,
      executeLlm: async (llmOpts) => {
        try {
          const gatewayResult = await AiCoreGateway.execute(
            {
              module: 'marketing-360',
              operation: 'MARKETING_360',
              messages: llmOpts.messages,
              temperature: llmOpts.temperature,
              maxTokens: llmOpts.maxTokens,
              jsonMode: llmOpts.jsonMode,
              productId: productId ?? null,
              projectId: projectId ?? null,
              metadata: { route: 'ai-studio/marketing-360', title: kitInput.title },
            },
            {
              identity,
              supabaseClient: db,
              creditsConsumed: 0,
            }
          );
          return { content: gatewayResult.content };
        } catch (gatewayErr: unknown) {
          const normalized = normalizeAiError(gatewayErr);
          // Fallback local permitido APENAS em indisponibilidade ou timeout do fornecedor
          if (normalized.code === 'PROVIDER_UNAVAILABLE' || normalized.code === 'PROVIDER_TIMEOUT') {
            return null;
          }
          // Erros de segurança, autorização, validação ou inesperados NUNCA acionam fallback
          throw normalized;
        }
      },
    });

    return NextResponse.json({ success: true, kit });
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
