import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { createAdminSupabaseClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import { renderPublishedEbookHtml } from '@/modules/ai-studio/ebook-visuals';

const chartSchema = z
  .object({
    title: z.string(),
    subtitle: z.string().optional(),
    type: z.enum(['bar', 'line', 'donut']),
    unit: z.string().optional(),
    data: z.array(
      z.object({
        label: z.string(),
        value: z.number(),
        color: z.string().optional(),
      })
    ),
  })
  .nullable()
  .optional();

const publishAssetSchema = z.object({
  productId: z.string().uuid('ID do produto inválido'),
  ebook: z.object({
    title: z.string().min(2),
    subtitle: z.string().optional().default(''),
    authorName: z.string().optional().default('HOT-M Academy'),
    coverTheme: z.enum(['ORANGE', 'INDIGO', 'EMERALD', 'SLATE']).optional().default('ORANGE'),
    coverImageUrl: z.string().optional(),
    introduction: z.string().optional().default(''),
    chapters: z
      .array(
        z.object({
          number: z.number(),
          title: z.string(),
          content: z.string(),
          keyTakeaways: z.array(z.string()).default([]),
          imageUrl: z.string().optional(),
          imageCaption: z.string().optional(),
          imageKeywords: z.string().optional(),
          chart: chartSchema,
        })
      )
      .min(1),
    quiz: z
      .array(
        z.object({
          question: z.string(),
          options: z.array(z.string()),
          correctIndex: z.number(),
        })
      )
      .default([]),
    glossary: z
      .array(
        z.object({
          term: z.string(),
          definition: z.string(),
        })
      )
      .default([]),
  }),
});

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();
    if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

    const body = await request.json();
    const parsed = publishAssetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dados inválidos para publicar E-book no produto', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const { productId, ebook } = parsed.data;

    // Verify ownership
    const { data: product, error: prodErr } = await supabase
      .from('products')
      .select('id, creator_id, slug, title, cover_image_url')
      .eq('id', productId)
      .maybeSingle();

    if (prodErr || !product) {
      return NextResponse.json({ error: 'Produto não encontrado' }, { status: 404 });
    }
    if (product.creator_id !== session.id) {
      return NextResponse.json(
        { error: 'FORBIDDEN: Apenas o produtor dono deste produto pode publicar a entrega.' },
        { status: 403 }
      );
    }

    const htmlDoc = renderPublishedEbookHtml({
      ...ebook,
      coverImageUrl: ebook.coverImageUrl || product.cover_image_url || undefined,
    });
    const buffer = Buffer.from(htmlDoc, 'utf-8');
    const safeSlug = (product.slug || 'ebook').replace(/[^a-zA-Z0-9_-]/g, '_');
    const assetPath = `ebooks/${productId}/${safeSlug}_${Date.now()}.html`;

    const adminClient = createAdminSupabaseClient();
    await adminClient.storage
      .createBucket('digital_assets', { public: false })
      .catch(() => {});

    let { error: uploadError } = await adminClient.storage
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
        { error: `Falha ao enviar E-book para o bucket privado: ${uploadError.message}` },
        { status: 400 }
      );
    }

    const { error: updateError } = await adminClient
      .from('products')
      .update({
        asset_file_url: assetPath,
        updated_at: new Date().toISOString(),
      })
      .eq('id', productId);

    if (updateError) {
      return NextResponse.json(
        { error: `E-book enviado, mas falhou ao vincular ao produto: ${updateError.message}` },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      assetPath,
      productSlug: product.slug,
      message: 'E-book ilustrado (com fotos realistas e gráficos) publicado no bucket privado e vinculado à entrega automática!',
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao publicar E-book no produto';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
