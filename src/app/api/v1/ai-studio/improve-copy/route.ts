import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import { AiCoreGateway, createTrustedAuthIdentity } from '@/modules/ai-core';
import { checkRateLimit, rateLimitExceededResponse } from '@/core/security/rate-limiter';

const improveCopySchema = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(3000).optional().default(''),
  productType: z.string().trim().max(40).optional().default('DIGITAL_DOWNLOAD'),
});

function buildDeterministicImprovedCopy(title: string, description: string, productType: string) {
  const cleanTitle = title.replace(/\s+/g, ' ').trim();
  const typeLabel = productType === 'COURSE' ? 'Curso Prático Completo' : 'Guia Prático & Material Exclusivo';
  const improvedTitle =
    cleanTitle.length < 48 && !cleanTitle.toLowerCase().includes('completo')
      ? `${cleanTitle} — ${typeLabel}`
      : cleanTitle;

  const baseDesc = description.trim()
    ? description.trim()
    : `Domine passo a passo tudo o que precisa sobre ${cleanTitle} com foco em resultados reais.`;

  const improvedDescription = `${baseDesc}\n\n✅ O que vai conquistar:\n• Método directo ao ponto, pensado para aplicação imediata em Angola e CPLP.\n• Acesso instantâneo na Área de Membros HOT-M após confirmação automática por Multicaixa Express ou Referência.\n• Garantia incondicional de 7 dias e suporte dedicado.`;

  return { title: improvedTitle.slice(0, 140), description: improvedDescription.slice(0, 2000) };
}

export async function POST(request: Request) {
  try {
    const rl = checkRateLimit(request, {
      bucket: 'ai_improve_product_copy',
      limit: 12,
      windowMs: 60_000,
    });
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);

    const supabase = await createServerSupabaseClient();
    const [{ data: authData }, session] = await Promise.all([
      supabase.auth.getUser(),
      new AuthService(supabase).getCurrentSession(),
    ]);

    if (!authData?.user?.id || !session || session.id !== authData.user.id) {
      return NextResponse.json({ error: 'Faça login para melhorar a copy com IA.' }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const parsed = improveCopySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Informe um título válido para melhorar.' }, { status: 400 });
    }

    const { title, description, productType } = parsed.data;
    const identity = createTrustedAuthIdentity({
      userId: session.id,
      roles: session.roles,
      authSource: 'SUPABASE_AUTH',
    });
    const adminDb = getAdminOrFallbackClient(supabase);

    try {
      const gwRes = await AiCoreGateway.execute(
        {
          module: 'assistant',
          operation: 'PRODUCT_COPY_IMPROVE',
          messages: [
            {
              role: 'system',
              content:
                'Você é o Copywriter Sénior da plataforma HOT-M (Angola e CPLP). Reescreva o título e a descrição de um produto digital em Português claro, persuasivo, honesto e focado em benefícios concretos. Responda APENAS com JSON válido no formato {"title": "...", "description": "..."} sem markdown ao redor. Título máx 110 caracteres; descrição 350-750 caracteres com bullets curtos.',
            },
            {
              role: 'user',
              content: `Tipo: ${productType}\nTítulo atual: ${title}\nDescrição atual: ${description || '(vazia)'}`,
            },
          ],
          temperature: 0.6,
          maxTokens: 550,
          productId: null,
          projectId: null,
          metadata: { route: 'ai-studio/improve-copy' },
        },
        {
          identity,
          supabaseClient: adminDb,
          creditsConsumed: 0,
        }
      );

      const raw = (gwRes.content || '').trim();
      const jsonMatch = raw.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsedJson = JSON.parse(jsonMatch[0]) as { title?: string; description?: string };
        if (parsedJson.title?.trim() && parsedJson.description?.trim()) {
          return NextResponse.json({
            success: true,
            source: 'AI_CORE_GATEWAY',
            title: parsedJson.title.trim().slice(0, 140),
            description: parsedJson.description.trim().slice(0, 2000),
          });
        }
      }
    } catch {
      // Fallback determinístico seguro abaixo
    }

    const fallback = buildDeterministicImprovedCopy(title, description, productType);
    return NextResponse.json({
      success: true,
      source: 'SMART_TEMPLATE',
      ...fallback,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao melhorar copy com IA.' },
      { status: 500 }
    );
  }
}
