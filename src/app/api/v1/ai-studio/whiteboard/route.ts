import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { AuthService } from '@/modules/auth/auth-service';
import {
  WhiteboardService,
  generateWhiteboardSchema,
} from '@/modules/ai-studio/whiteboard-service';

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const body = await request.json();
    const parsed = generateWhiteboardSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dados inválidos para gerar Whiteboard', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const storyboard = await WhiteboardService.generateStoryboard(parsed.data);
    return NextResponse.json({ success: true, storyboard });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao gerar cenas de Whiteboard';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
