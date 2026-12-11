import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { AuthService } from '@/modules/auth/auth-service';
import {
  WhiteboardProjectService,
  createProjectSchema,
} from '@/modules/ai-studio/whiteboard-project-service';

export async function GET(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const productId = searchParams.get('productId');

    const service = new WhiteboardProjectService(supabase);
    const projects = await service.listProjects(session.id, productId);
    return NextResponse.json({ success: true, projects });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao listar projetos';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

    const body = await request.json();
    const parsed = createProjectSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dados do projeto inválidos', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const service = new WhiteboardProjectService(supabase);
    const project = await service.createProject(session.id, parsed.data);
    return NextResponse.json({ success: true, project }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao criar projeto';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
