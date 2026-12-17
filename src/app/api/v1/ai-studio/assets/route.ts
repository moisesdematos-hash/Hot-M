import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { AuthService } from '@/modules/auth/auth-service';
import {
  SharedAssetsService,
  SourceStudio,
  createSharedAssetSchema,
} from '@/modules/ai-studio/shared-assets-service';

export async function GET(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get('projectId');
    const productId = searchParams.get('productId');
    const sourceStudio = searchParams.get('sourceStudio') as SourceStudio | null;

    const service = new SharedAssetsService(supabase);
    const assets = await service.listAssets(session.id, session.roles, {
      projectId,
      productId,
      sourceStudio,
    });

    return NextResponse.json({ success: true, assets });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao listar biblioteca partilhada';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const body = await request.json();
    const parsed = createSharedAssetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dados do ativo inválidos', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const service = new SharedAssetsService(supabase);
    const asset = await service.createAsset(session.id, parsed.data);

    return NextResponse.json({ success: true, asset }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao criar ativo partilhado';
    const status = message.includes('FORBIDDEN') ? 403 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
