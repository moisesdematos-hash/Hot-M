import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { AuthService } from '@/modules/auth/auth-service';
import { AiStudioService } from '@/modules/ai-studio/ai-studio-service';
import { generateCourseBlueprintSchema } from '@/modules/ai-studio/schemas';

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const body = await request.json();
    const parsed = generateCourseBlueprintSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dados inválidos para geração do curso', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const aiStudio = new AiStudioService();
    const blueprint = await aiStudio.generateCourseBlueprint(parsed.data);

    return NextResponse.json({
      success: true,
      blueprint,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao gerar estrutura do curso com IA';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
