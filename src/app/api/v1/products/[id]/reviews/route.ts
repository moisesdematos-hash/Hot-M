import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { AuthService } from '@/modules/auth/auth-service';
import { CommunityService, createReviewSchema } from '@/modules/community/community-service';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: productId } = await params;
    const supabase = await createServerSupabaseClient();
    const service = new CommunityService(supabase);
    const data = await service.listProductReviews(productId);
    return NextResponse.json({ success: true, ...data });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao listar avaliações';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: productId } = await params;
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const body = await request.json();
    const parsed = createReviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Avaliação inválida', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const service = new CommunityService(supabase);
    const review = await service.submitVerifiedReview(session.id, productId, parsed.data);
    return NextResponse.json({ success: true, review }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao publicar avaliação';
    const status = message.includes('FORBIDDEN') ? 403 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
