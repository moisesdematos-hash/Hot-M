import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { AuthService } from '@/modules/auth/auth-service';
import { callGroqChatWithFailover } from '@/core/ai/groq-client';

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
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const body = await request.json();
    const parsed = tutorRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Pergunta inválida' }, { status: 400 });
    }

    const { question, lessonTitle, lessonContent } = parsed.data;

    const groqResult = await callGroqChatWithFailover({
      temperature: 0.4,
      maxTokens: 450,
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
    });

    if (groqResult?.content) {
      return NextResponse.json({
        success: true,
        answer: groqResult.content,
        source: 'GROQ_AI',
        modelUsed: groqResult.modelUsed,
      });
    }

    // Context-aware structured fallback when GROQ_API_KEY is not configured
    const excerpt = lessonContent
      ? lessonContent.slice(0, 220).replace(/\s+/g, ' ').trim()
      : 'os conceitos principais apresentados nesta aula';

    const answer = `Ótima pergunta sobre "${lessonTitle || 'esta aula'}"! 🎯\n\nCom base no material desta aula (${excerpt}...), recomendo:\n1. Releia os pontos-chave no resumo abaixo do player;\n2. Aplique o passo prático imediatamente no seu projeto;\n3. Se quiser discutir um caso específico com o produtor, publique também na aba de Comentários da Aula logo abaixo.`;

    return NextResponse.json({ success: true, answer, source: 'TUTOR_FALLBACK' });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro no Tutor IA';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
