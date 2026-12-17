import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import { AiStudioService } from '@/modules/ai-studio/ai-studio-service';
import { generateCourseBlueprintSchema } from '@/modules/ai-studio/schemas';
import {
  AiCoreError,
  AiCoreGateway,
  createTrustedAuthIdentity,
  normalizeAiError,
} from '@/modules/ai-core';

const optionalUuidSchema = z.preprocess(
  (v) => (v === '' ? null : v),
  z.string().uuid().nullable().optional()
);

const generateCourseRequestSchema = generateCourseBlueprintSchema.extend({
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
        { error: 'Corpo JSON inválido para geração do curso' },
        { status: 400 }
      );
    }

    const parsed = generateCourseRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dados inválidos para geração do curso' },
        { status: 400 }
      );
    }

    const db = getAdminOrFallbackClient(supabase);
    const identity = createTrustedAuthIdentity({
      userId: authenticatedUserId,
      roles: session.roles,
      authSource: 'SUPABASE_AUTH',
    });

    const { productId, projectId, ...blueprintInput } = parsed.data;
    const configuredGroqModel = process.env.GROQ_MODEL?.trim() || undefined;

    const aiStudio = new AiStudioService();
    const blueprint = await aiStudio.generateCourseBlueprint(blueprintInput, {
      executeLlm: async (llmOpts) => {
        try {
          const gatewayResult = await AiCoreGateway.execute(
            {
              module: 'ai-studio',
              operation: 'COURSE_GENERATION',
              messages: llmOpts.messages,
              temperature: llmOpts.temperature,
              maxTokens: llmOpts.maxTokens,
              jsonMode: llmOpts.jsonMode,
              ...(configuredGroqModel ? { preferredModel: configuredGroqModel } : {}),
              productId: productId ?? null,
              projectId: projectId ?? null,
              metadata: { route: 'ai-studio/generate-course', topic: blueprintInput.topic },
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
          // Fallback local HOTM_TEMPLATE_ENGINE permitido APENAS em indisponibilidade ou timeout do fornecedor
          if (normalized.code === 'PROVIDER_UNAVAILABLE' || normalized.code === 'PROVIDER_TIMEOUT') {
            return null;
          }
          // Erros de segurança, autorização, validação ou inesperados NUNCA acionam fallback
          throw normalized;
        }
      },
    });

    return NextResponse.json({
      success: true,
      blueprint,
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
