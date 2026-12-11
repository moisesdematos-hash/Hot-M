import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { AuthService } from '@/modules/auth/auth-service';
import { CommunityService, createLessonCommentSchema } from '@/modules/community/community-service';

export async function GET(
  _request: Request,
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

    const service = new CommunityService(supabase);
    const comments = await service.listLessonComments(lessonId);
    return NextResponse.json({ success: true, comments });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao carregar comentários da aula';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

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
    const parsed = createLessonCommentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Comentário inválido', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const service = new CommunityService(supabase);
    const comment = await service.postLessonComment(session.id, lessonId, parsed.data.content);
    return NextResponse.json({ success: true, comment }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao enviar comentário';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
