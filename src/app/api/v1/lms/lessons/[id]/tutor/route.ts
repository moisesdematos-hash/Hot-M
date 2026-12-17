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

const tutorRequestSchema = z.object({
  question: z.string().min(2, 'Escreva sua dúvida').max(1000),
  lessonTitle: z.string().max(200).optional(),
  lessonContent: z.string().max(6000).optional(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: lessonId } = await params;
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
    const parsed = tutorRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Pergunta inválida' }, { status: 400 });
    }

    const { question, lessonTitle, lessonContent } = parsed.data;
    const db = getAdminOrFallbackClient(supabase);

    // Resolver productId real da aula (quando disponível, sem inventar)
    let resolvedProductId: string | null = null;
    try {
      const { data: lessonRow } = await db
        .from('lessons')
        .select('module_id, modules(course_id, courses(product_id))')
        .eq('id', lessonId)
        .maybeSingle();
      const mod = Array.isArray(lessonRow?.modules) ? lessonRow?.modules[0] : lessonRow?.modules;
      const crs = mod && (Array.isArray(mod.courses) ? mod.courses[0] : mod.courses);
      if (crs && typeof (crs as { product_id?: unknown }).product_id === 'string') {
        resolvedProductId = (crs as { product_id: string }).product_id;
      }
    } catch {
      resolvedProductId = null;
    }

    const identity = createTrustedAuthIdentity({
      userId: authenticatedUserId,
      roles: session.roles,
      authSource: 'SUPABASE_AUTH',
    });

    try {
      const gatewayResult = await AiCoreGateway.execute(
        {
          module: 'lms-tutor',
          operation: 'LMS_TUTOR',
          temperature: 0.4,
          maxTokens: 450,
          productId: resolvedProductId,
          projectId: null,
          metadata: { route: 'lms/lessons/tutor', lessonId },
          messages: [
            {
              role: 'system',
              content: `Você é o Tutor IA 24h da plataforma HOT-M (Angola). Responda em português de forma clara, didática e encorajadora, com base no contexto da aula "${lessonTitle || lessonId}".`,
            },
            {
              role: 'user',
              content: `Contexto da aula:\n${lessonContent || 'Aula em vídeo/texto do curso.'}\n\nDúvida do aluno:\n${question}`,
            },
          ],
        },
        {
          identity,
          supabaseClient: db,
        }
      );

      return NextResponse.json({
        success: true,
        answer: gatewayResult.content,
        source: 'GROQ_AI',
        modelUsed: gatewayResult.modelUsed,
      });
    } catch (gatewayErr: unknown) {
      const normalized = normalizeAiError(gatewayErr);

      // Preservar fallback estruturado quando fornecedores estiverem indisponíveis ou em timeout
      if (normalized.code === 'PROVIDER_UNAVAILABLE' || normalized.code === 'PROVIDER_TIMEOUT') {
        const excerpt = lessonContent
          ? lessonContent.slice(0, 220).replace(/\s+/g, ' ').trim()
          : 'os conceitos principais apresentados nesta aula';

        const answer = `Ótima pergunta sobre "${lessonTitle || 'esta aula'}"! 🎯\n\nCom base no material desta aula (${excerpt}...), recomendo:\n1. Releia os pontos-chave no resumo abaixo do player;\n2. Aplique o passo prático imediatamente no seu projeto;\n3. Se quiser discutir um caso específico com o produtor, publique também na aba de Comentários da Aula logo abaixo.`;

        return NextResponse.json({ success: true, answer, source: 'TUTOR_FALLBACK' });
      }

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
  } catch (err: unknown) {
    const normalized = err instanceof AiCoreError ? err : normalizeAiError(err);
    const status =
      normalized.code === 'AUTHENTICATION_ERROR'
        ? 401
        : normalized.code === 'AUTHORIZATION_ERROR'
        ? 403
        : normalized.code === 'VALIDATION_ERROR'
        ? 400
        : 500;
    return NextResponse.json({ error: normalized.toPublicError().message }, { status });
  }
}
