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
  WhiteboardService,
  generateWhiteboardSchema,
} from '@/modules/ai-studio/whiteboard-service';

const optionalUuidSchema = z.preprocess(
  (v) => (v === '' ? null : v),
  z.string().uuid().nullable().optional()
);

const whiteboardRequestSchema = generateWhiteboardSchema.extend({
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
        { error: 'Corpo JSON inválido para gerar Whiteboard' },
        { status: 400 }
      );
    }

    const parsed = whiteboardRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dados inválidos para gerar Whiteboard' },
        { status: 400 }
      );
    }

    const db = getAdminOrFallbackClient(supabase);
    const identity = createTrustedAuthIdentity({
      userId: authenticatedUserId,
      roles: session.roles,
      authSource: 'SUPABASE_AUTH',
    });

    const { productId, projectId, ...storyboardInput } = parsed.data;

    const storyboard = await WhiteboardService.generateStoryboard({
      ...storyboardInput,
      executeLlm: async (llmOpts) => {
        try {
          const gatewayResult = await AiCoreGateway.execute(
            {
              module: 'whiteboard-studio',
              operation: 'WHITEBOARD_GENERATION',
              messages: llmOpts.messages,
              temperature: llmOpts.temperature,
              maxTokens: llmOpts.maxTokens,
              jsonMode: llmOpts.jsonMode,
              productId: productId ?? null,
              projectId: projectId ?? null,
              metadata: { route: 'whiteboard', lessonTitle: storyboardInput.lessonTitle },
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
          // Fallback local WHITEBOARD_TEMPLATE_ENGINE permitido APENAS em indisponibilidade ou timeout do fornecedor
          if (normalized.code === 'PROVIDER_UNAVAILABLE' || normalized.code === 'PROVIDER_TIMEOUT') {
            return null;
          }
          // Erros de segurança, autorização, validação ou inesperados NUNCA acionam fallback
          throw normalized;
        }
      },
    });

    return NextResponse.json({ success: true, storyboard });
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
