import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import { renderPublishedEbookHtml } from '@/modules/ai-studio/ebook-visuals';
import { EditorialDocumentV2Schema } from '@/modules/ebook-studio/types';
import { exportEditorialToPdf } from '@/modules/ebook-studio/pdf-exporter';

export const maxDuration = 60;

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

const legacyEbookSchema = z.object({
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
});

const publishAssetSchema = z.object({
  productId: z.string().uuid('ID do produto inválido').optional(),
  ebook: legacyEbookSchema.optional(),
  document: EditorialDocumentV2Schema.optional(),
  publishToMarketplace: z.boolean().optional().default(true),
  createNewProduct: z.boolean().optional().default(false),
});

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();
    if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

    const body = await request.json();
    const parsed = publishAssetSchema.safeParse(body);
    if (!parsed.success || (!parsed.data.document && !parsed.data.ebook)) {
      return NextResponse.json(
        { error: 'Dados inválidos para publicar E-book no produto' },
        { status: 400 }
      );
    }

    const { productId, document, ebook, publishToMarketplace, createNewProduct } = parsed.data;
    const adminClient = getAdminOrFallbackClient(supabase);

    let product: {
      id: string;
      creator_id: string;
      slug: string;
      title: string;
      status: string;
      cover_image_url: string | null;
    } | null = null;

    if (createNewProduct || !productId) {
      const rawTitle = (document?.title || ebook?.title || 'Novo E-book HOT-M').trim().slice(0, 140);
      const rawDesc = (
        document?.subtitle ||
        document?.topic ||
        ebook?.subtitle ||
        `E-book profissional "${rawTitle}" criado no Estúdio Editorial HOT-M.`
      )
        .trim()
        .slice(0, 500);
      const baseSlug =
        rawTitle
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 48) || 'ebook';
      const uniqueSlug = `${baseSlug}-${Math.random().toString(36).slice(2, 8)}`;
      const candidateCover = document?.cover?.imageUrl || ebook?.coverImageUrl || null;
      const validCover = candidateCover && /^https?:\/\//i.test(candidateCover) ? candidateCover : null;

      const { data: createdProd, error: createErr } = await adminClient
        .from('products')
        .insert({
          creator_id: session.id,
          title: rawTitle,
          slug: uniqueSlug,
          description: rawDesc,
          product_type: 'DIGITAL_DOWNLOAD',
          status: 'DRAFT',
          cover_image_url: validCover,
        })
        .select('id, creator_id, slug, title, status, cover_image_url')
        .single();

      if (createErr || !createdProd) {
        return NextResponse.json(
          { error: `Não foi possível criar o novo produto: ${createErr?.message || 'Erro desconhecido'}` },
          { status: 400 }
        );
      }
      product = createdProd;
    } else {
      // Verify ownership of existing product
      const { data: existingProd, error: prodErr } = await supabase
        .from('products')
        .select('id, creator_id, slug, title, status, cover_image_url')
        .eq('id', productId)
        .maybeSingle();

      if (prodErr || !existingProd) {
        return NextResponse.json({ error: 'Produto não encontrado' }, { status: 404 });
      }
      if (existingProd.creator_id !== session.id) {
        return NextResponse.json(
          { error: 'FORBIDDEN: Apenas o produtor dono deste produto pode publicar a entrega.' },
          { status: 403 }
        );
      }
      product = existingProd;
    }

    const targetProductId = product.id;
    const safeSlug = (product.slug || 'ebook').replace(/[^a-zA-Z0-9_-]/g, '_');
    let buffer: Buffer;
    let contentType: string;
    let assetPath: string;
    let pageCount: number | undefined;

    if (document) {
      // Phase 5: Native publication-grade .PDF binary delivered directly to buyers!
      const pdfResult = await exportEditorialToPdf(document, { embedRemoteImages: true });
      buffer = Buffer.from(pdfResult.bytes);
      contentType = 'application/pdf';
      assetPath = `ebooks/${targetProductId}/${safeSlug}_${Date.now()}.pdf`;
      pageCount = pdfResult.pageCount;
    } else {
      // Legacy v1 HTML fallback preserved for backward compatibility
      const htmlDoc = renderPublishedEbookHtml({
        ...ebook!,
        coverImageUrl: ebook!.coverImageUrl || product.cover_image_url || undefined,
      });
      buffer = Buffer.from(htmlDoc, 'utf-8');
      contentType = 'text/html; charset=utf-8';
      assetPath = `ebooks/${targetProductId}/${safeSlug}_${Date.now()}.html`;
    }

    await adminClient.storage
      .createBucket('digital_assets', { public: false })
      .catch(() => {});

    let { error: uploadError } = await adminClient.storage
      .from('digital_assets')
      .upload(assetPath, buffer, {
        contentType,
        upsert: true,
      });

    if (uploadError && /row-level security|permission|unauthorized|forbidden/i.test(uploadError.message)) {
      const retry = await supabase.storage
        .from('digital_assets')
        .upload(assetPath, buffer, {
          contentType,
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

    // Check if the product already has at least one active price so we can auto-publish it to Hotplace
    const { data: activePrices } = await adminClient
      .from('product_prices')
      .select('id')
      .eq('product_id', targetProductId)
      .eq('is_active', true)
      .limit(1);

    const hasActivePrice = Array.isArray(activePrices) && activePrices.length > 0;
    const shouldPublishNow =
      publishToMarketplace &&
      hasActivePrice &&
      product.status !== 'SUSPENDED' &&
      product.status !== 'ARCHIVED';

    const updatePayload: Record<string, unknown> = {
      asset_file_url: assetPath,
      updated_at: new Date().toISOString(),
    };

    if (!product.cover_image_url) {
      const candidateCover = document?.cover?.imageUrl || ebook?.coverImageUrl;
      if (candidateCover && /^https?:\/\//i.test(candidateCover)) {
        updatePayload.cover_image_url = candidateCover;
      }
    }

    if (shouldPublishNow) {
      updatePayload.status = 'PUBLISHED';
    }

    const { error: updateError } = await adminClient
      .from('products')
      .update(updatePayload)
      .eq('id', targetProductId);

    if (updateError) {
      return NextResponse.json(
        { error: `E-book enviado, mas falhou ao vincular ao produto: ${updateError.message}` },
        { status: 400 }
      );
    }

    const isPublished = shouldPublishNow || product.status === 'PUBLISHED';

    return NextResponse.json({
      success: true,
      assetPath,
      format: document ? 'PDF' : 'HTML',
      pageCount,
      productId: product.id,
      productTitle: product.title,
      productSlug: product.slug,
      createdNewProduct: Boolean(createNewProduct || !productId),
      isPublished,
      needsPrice: !hasActivePrice,
      message: createNewProduct
        ? `🆕 Novo produto "${product.title}" criado em Meus Produtos com o PDF (${pageCount || ''} pág.) já anexado! Defina o preço (ou 0 Kz grátis) e publique.`
        : isPublished
        ? document
          ? `🚀 PDF Editorial (${pageCount} páginas) publicado na entrega E produto "${product.title}" publicado no Hotplace!`
          : `🚀 E-book publicado na entrega E produto "${product.title}" publicado no Hotplace!`
        : document
        ? `✅ PDF Editorial (${pageCount} páginas) vinculado à entrega do produto "${product.title}"! Defina o preço (ou grátis 0 Kz) em Editar Produto para aparecer no Hotplace.`
        : `✅ E-book vinculado à entrega do produto "${product.title}"! Defina o preço em Editar Produto para aparecer no Hotplace.`,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao publicar E-book no produto';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
