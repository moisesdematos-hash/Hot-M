import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { AuthService } from '@/modules/auth/auth-service';
import { AiStudioService } from '@/modules/ai-studio/ai-studio-service';

const expandLessonSchema = z.object({
  courseTitle: z.string().min(2).max(200),
  moduleTitle: z.string().min(2).max(200),
  lessonTitle: z.string().min(2).max(200),
  currentScript: z.string().min(5).max(8000),
  avatarName: z.string().max(100).optional().default('Instrutor HOT-M'),
  targetAudience: z.string().max(300).optional(),
});

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const body = await request.json();
    const parsed = expandLessonSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dados inválidos para aprofundar aula', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const service = new AiStudioService();
    const result = await service.expandLessonScript(parsed.data);
    return NextResponse.json({ success: true, ...result });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao aprofundar aula';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
