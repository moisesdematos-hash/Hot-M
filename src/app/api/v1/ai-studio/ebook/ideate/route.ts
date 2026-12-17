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
  recommendEditorialTheme,
  type EditorialIdeationResult,
} from '@/modules/ebook-studio/visual-composer';

export const maxDuration = 60;

const ideateSchema = z.object({
  topic: z.string().min(3).max(260),
  targetAudience: z.string().max(240).optional(),
  tone: z.string().max(120).optional(),
  language: z.enum(['pt-AO', 'pt-PT', 'en', 'fr', 'es']).optional().default('pt-AO'),
  chaptersCount: z.number().int().min(3).max(15).optional().default(6),
  productId: z.string().uuid().optional(),
  projectId: z.string().uuid().optional(),
});

function buildHeuristicIdeation(
  topic: string,
  audience: string | undefined,
  tone: string | undefined,
  chaptersCount: number
): EditorialIdeationResult {
  const themeRec = recommendEditorialTheme(topic, tone);
  const visuals: Array<'image' | 'diagram' | 'table' | 'chart' | 'case_study'> = [
    'image',
    'diagram',
    'table',
    'case_study',
    'chart',
  ];

  return {
    titles: [
      {
        title: `${topic}: O Guia Editorial Completo`,
        subtitle: 'Método prático, exemplos reais e plano de execução passo a passo',
        angle: 'Autoridade & Clareza',
      },
      {
        title: `Domine ${topic} do Zero ao Profissional`,
        subtitle: 'Estratégias modernas, frameworks visuais e checklists aplicáveis hoje',
        angle: 'Transformação Prática',
      },
      {
        title: `Manual Executivo de ${topic}`,
        subtitle: 'Decisões inteligentes, erros a evitar e estudos de caso comprovados',
        angle: 'Executivo & Premium',
      },
    ],
    refinedObjective: `Capacitar o leitor a dominar ${topic} com clareza estrutural, exemplos reais e aplicação imediata.`,
    refinedAudience:
      audience?.trim() ||
      `Leitores, profissionais e empreendedores que desejam resultados práticos em ${topic}`,
    recommendedThemeId: themeRec.themeId,
    recommendedThemeReason: themeRec.reason,
    suggestedChapters: Array.from({ length: chaptersCount }, (_, i) => ({
      title:
        i === 0
          ? `Fundamentos Essenciais de ${topic}`
          : i === chaptersCount - 1
          ? `Plano de Ação e Escala em ${topic}`
          : `Pilar ${i + 1}: Estratégia Aplicada em ${topic}`,
      focus: `Aprofundamento prático com exemplos e checklist aplicável na etapa ${i + 1}.`,
      recommendedVisual: visuals[i % visuals.length]!,
    })),
    generatedBy: 'HEURISTIC',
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

    const body = await request.json();
    const parsed = ideateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dados inválidos para ideação editorial' },
        { status: 400 }
      );
    }

    const { topic, targetAudience, tone, language, chaptersCount, productId, projectId } = parsed.data;
    const themeRec = recommendEditorialTheme(topic, tone);
    const db = getAdminOrFallbackClient(supabase);

    const identity = createTrustedAuthIdentity({
      userId: authenticatedUserId,
      roles: session.roles,
      authSource: 'SUPABASE_AUTH',
    });

    try {
      const gatewayResult = await AiCoreGateway.execute(
        {
          module: 'ebook-studio',
          operation: 'EBOOK_IDEATION',
          jsonMode: true,
          temperature: 0.65,
          maxTokens: 1600,
          productId: productId ?? null,
          projectId: projectId ?? null,
          metadata: { route: 'ebook/ideate', topic },
          messages: [
            {
              role: 'system',
              content:
                'És um Diretor Editorial Sénior e Estrategista de Publicações Digitais. Responde APENAS em JSON válido.',
            },
            {
              role: 'user',
              content: `Cria um conceito editorial premium no idioma "${language}" para um eBook sobre: "${topic}".
Público sugerido: "${targetAudience || 'Definir o mais adequado'}".
Tom: "${tone || 'Didático, profundo e prático'}".
Número de capítulos: ${chaptersCount}.

Retorna estritamente este JSON:
{
  "titles": [
    { "title": "Título 1 forte e comercial", "subtitle": "Subtítulo claro", "angle": "Ângulo editorial" },
    { "title": "Título 2", "subtitle": "Subtítulo 2", "angle": "Ângulo 2" },
    { "title": "Título 3", "subtitle": "Subtítulo 3", "angle": "Ângulo 3" }
  ],
  "refinedObjective": "Objetivo editorial concreto em 1 frase",
  "refinedAudience": "Descrição precisa do público-alvo ideal",
  "suggestedChapters": [
    { "title": "Título específico do capítulo", "focus": "O que o leitor vai dominar", "recommendedVisual": "image|diagram|table|chart|case_study" }
  ]
}`,
            },
          ],
        },
        {
          identity,
          supabaseClient: db,
        }
      );

      try {
        const data = JSON.parse(gatewayResult.content) as Partial<EditorialIdeationResult>;
        if (Array.isArray(data.titles) && data.titles.length > 0 && Array.isArray(data.suggestedChapters)) {
          const result: EditorialIdeationResult = {
            titles: data.titles.slice(0, 3),
            refinedObjective:
              data.refinedObjective || `Dominar ${topic} com aplicação prática imediata.`,
            refinedAudience: data.refinedAudience || targetAudience || 'Leitores interessados no tema',
            recommendedThemeId: themeRec.themeId,
            recommendedThemeReason: themeRec.reason,
            suggestedChapters: data.suggestedChapters.slice(0, chaptersCount),
            generatedBy: 'AI',
          };
          return NextResponse.json({ success: true, ideation: result });
        }
      } catch {
        // JSON inválido devolvido pela IA -> aciona fallback heurístico autorizado
      }

      // Resposta IA estruturalmente incompleta ou JSON inválido -> fallback heurístico
      return NextResponse.json({
        success: true,
        ideation: buildHeuristicIdeation(topic, targetAudience, tone, chaptersCount),
      });
    } catch (gatewayErr: unknown) {
      const normalized = normalizeAiError(gatewayErr);

      // Fallback heurístico permitido APENAS em indisponibilidade ou timeout do fornecedor
      if (normalized.code === 'PROVIDER_UNAVAILABLE' || normalized.code === 'PROVIDER_TIMEOUT') {
        return NextResponse.json({
          success: true,
          ideation: buildHeuristicIdeation(topic, targetAudience, tone, chaptersCount),
        });
      }

      // Erros de segurança, autorização, validação ou inesperados NUNCA acionam fallback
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
    const publicErr = normalized.toPublicError();
    const status =
      normalized.code === 'AUTHENTICATION_ERROR'
        ? 401
        : normalized.code === 'AUTHORIZATION_ERROR'
        ? 403
        : normalized.code === 'VALIDATION_ERROR'
        ? 400
        : 500;
    return NextResponse.json({ error: publicErr.message, code: publicErr.code }, { status });
  }
}
