import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { AuthService } from '@/modules/auth/auth-service';
import { AiStudioService, AVATAR_PRESETS } from '@/modules/ai-studio/ai-studio-service';

export async function GET() {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const aiStudio = new AiStudioService();
    return NextResponse.json({
      success: true,
      providers: aiStudio.getProviderStatus(),
      avatars: AVATAR_PRESETS,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao consultar status do Estúdio IA';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
