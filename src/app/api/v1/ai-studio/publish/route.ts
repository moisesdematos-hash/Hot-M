import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { AuthService } from '@/modules/auth/auth-service';
import { AiStudioService } from '@/modules/ai-studio/ai-studio-service';
import { publishBlueprintSchema } from '@/modules/ai-studio/schemas';

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const body = await request.json();
    const parsed = publishBlueprintSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Estrutura de curso inválida', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const aiStudio = new AiStudioService();
    const result = await aiStudio.publishBlueprintToLms(supabase, session.id, parsed.data);

    return NextResponse.json(
      {
        success: true,
        ...result,
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao publicar curso na Área de Membros';
    const status = message.includes('FORBIDDEN') ? 403 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
