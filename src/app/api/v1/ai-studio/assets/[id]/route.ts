import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { AuthService } from '@/modules/auth/auth-service';
import {
  SharedAssetsService,
  updateSharedAssetSchema,
} from '@/modules/ai-studio/shared-assets-service';

export async function PATCH(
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
    const parsed = updateSharedAssetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dados inválidos', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const service = new SharedAssetsService(supabase);
    const asset = await service.updateAsset(session.id, session.roles, id, parsed.data);
    return NextResponse.json({ success: true, asset });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao atualizar ativo';
    const status = message.includes('ASSET_NOT_FOUND')
      ? 404
      : message.includes('FORBIDDEN')
      ? 403
      : 400;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE(
  _request: Request,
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

    const service = new SharedAssetsService(supabase);
    await service.softDeleteAsset(session.id, session.roles, id);
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao eliminar ativo';
    const status = message.includes('ASSET_NOT_FOUND')
      ? 404
      : message.includes('FORBIDDEN')
      ? 403
      : message.includes('ASSET_IN_USE')
      ? 409
      : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
