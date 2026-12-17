import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import {
  WhiteboardProjectService,
  promoteProjectSchema,
} from '@/modules/ai-studio/whiteboard-project-service';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await context.params;
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const parsed = promoteProjectSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dados de promoção inválidos', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const adminDb = getAdminOrFallbackClient(supabase);
    const service = new WhiteboardProjectService(supabase);
    const result = await service.promoteToProduct(session.id, projectId, parsed.data, adminDb);

    return NextResponse.json(
      {
        success: true,
        ...result,
        editUrl: `/dashboard/products/${result.productId}/edit`,
        studioUrl: `/dashboard/products/${result.productId}/ai-studio`,
      },
      { status: result.created ? 201 : 200 }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao converter projeto em produto';
    const status = message.includes('PROJECT_NOT_FOUND')
      ? 404
      : message.includes('FORBIDDEN')
      ? 403
      : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
