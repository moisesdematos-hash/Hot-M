import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { AuthService } from '@/modules/auth/auth-service';
import { AiStudioService } from '@/modules/ai-studio/ai-studio-service';
import { renderAvatarVideoSchema } from '@/modules/ai-studio/schemas';

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const body = await request.json();
    const parsed = renderAvatarVideoSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Parâmetros inválidos para renderização de avatar', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const aiStudio = new AiStudioService();
    const result = await aiStudio.renderAvatarVideo(parsed.data);

    return NextResponse.json({
      success: true,
      result,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao processar vídeo com avatar';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
