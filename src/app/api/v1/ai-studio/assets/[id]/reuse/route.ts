import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { AuthService } from '@/modules/auth/auth-service';
import {
  SharedAssetsService,
  reuseSharedAssetSchema,
} from '@/modules/ai-studio/shared-assets-service';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const body = await request.json();
    const parsed = reuseSharedAssetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Parâmetros de reutilização inválidos', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const service = new SharedAssetsService(supabase);
    const result = await service.reuseAsset(session.id, session.roles, id, parsed.data);
    return NextResponse.json({ success: true, ...result });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao reutilizar ativo entre Studios';
    const status = message.includes('ASSET_NOT_FOUND')
      ? 404
      : message.includes('FORBIDDEN')
      ? 403
      : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
