import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import {
  TemplateAgentBuilderService,
  type GeneratedSellableAgent,
  type GeneratedSellableTemplate,
} from '@/modules/ai-studio/template-agent-builder';

const publishSchema = z.object({
  productId: z.string().uuid('ID do produto inválido'),
  asset: z.record(z.string(), z.unknown()),
});

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();
    if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

    const body = await request.json();
    const parsed = publishSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Dados inválidos para publicar pacote' }, { status: 400 });
    }

    const { productId, asset } = parsed.data;
    const { data: product } = await supabase
      .from('products')
      .select('id, creator_id, slug, title')
      .eq('id', productId)
      .maybeSingle();

    if (!product) return NextResponse.json({ error: 'Produto não encontrado' }, { status: 404 });
    const isAdmin = session.roles.some((r) => r === 'ADMIN' || r === 'SUPER_ADMIN');
    if (product.creator_id !== session.id && !isAdmin) {
      return NextResponse.json({ error: 'Sem permissão para publicar neste produto' }, { status: 403 });
    }

    const typedAsset = asset as unknown as GeneratedSellableTemplate | GeneratedSellableAgent;
    const htmlDoc = TemplateAgentBuilderService.renderBuilderDeliverableHtml(typedAsset);
    const buffer = Buffer.from(htmlDoc, 'utf-8');
    const safeSlug = (product.slug || 'pacote').replace(/[^a-zA-Z0-9_-]/g, '_');
    const assetPath = `packages/${productId}/${safeSlug}_${Date.now()}.html`;

    const admin = getAdminOrFallbackClient(supabase);
    await admin.storage.createBucket('digital_assets', { public: false }).catch(() => {});

    let { error: uploadError } = await admin.storage
      .from('digital_assets')
      .upload(assetPath, buffer, {
        contentType: 'text/html; charset=utf-8',
        upsert: true,
      });

    if (uploadError && /row-level security|permission|unauthorized|forbidden/i.test(uploadError.message)) {
      const retry = await supabase.storage
        .from('digital_assets')
        .upload(assetPath, buffer, {
          contentType: 'text/html; charset=utf-8',
          upsert: true,
        });
      uploadError = retry.error;
    }

    if (uploadError) {
      return NextResponse.json(
        { error: `Falha ao enviar pacote para o Storage: ${uploadError.message}` },
        { status: 400 }
      );
    }

    await admin
      .from('products')
      .update({ asset_file_url: assetPath, updated_at: new Date().toISOString() })
      .eq('id', productId);

    return NextResponse.json({
      success: true,
      assetPath,
      message: 'Pacote profissional publicado no bucket privado e vinculado à entrega automática do produto!',
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao publicar pacote no produto';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
