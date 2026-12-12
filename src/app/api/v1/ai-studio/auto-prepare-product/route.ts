import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { createAdminSupabaseClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import { SalesPageService } from '@/modules/sales-pages/sales-page-service';
import { WhiteboardService } from '@/modules/ai-studio/whiteboard-service';
import { renderPublishedEbookHtml } from '@/modules/ai-studio/ebook-visuals';
import { AiCreditsService } from '@/modules/ai-studio/ai-credits-service';

const autoPrepareSchema = z.object({
  productId: z.string().uuid('ID do produto inválido'),
});

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

    const body = await request.json();
    const parsed = autoPrepareSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'ID do produto inválido' }, { status: 400 });
    }

    const { productId } = parsed.data;

    const { data: product } = await supabase
      .from('products')
      .select('id, title, slug, description, creator_id, product_type, cover_image_url')
      .eq('id', productId)
      .maybeSingle();

    if (!product) return NextResponse.json({ error: 'Produto não encontrado' }, { status: 404 });

    const isAdmin = session.roles.some((r) => ['ADMIN', 'SUPER_ADMIN'].includes(r));
    if (product.creator_id !== session.id && !isAdmin) {
      return NextResponse.json({ error: 'Acesso negado para este produto' }, { status: 403 });
    }

    const adminClientForCredits = createAdminSupabaseClient();
    const creditCheck = await AiCreditsService.consumeCredits({
      supabase: adminClientForCredits,
      userId: session.id,
      roles: session.roles,
      operation: 'AUTO_PREPARE',
      metadata: { productId },
    });
    if (!creditCheck.allowed) {
      return NextResponse.json(
        { error: creditCheck.error || 'Créditos IA insuficientes', remainingCredits: creditCheck.remainingCredits },
        { status: 402 }
      );
    }

    // 1. Generate & Publish High-Converting Sales Page (/p/[slug])
    const salesCopy = await SalesPageService.generateAiSalesCopy({
      title: product.title,
      description: product.description,
    });
    const salesPageService = new SalesPageService(supabase);
    await salesPageService.upsertSalesPage(productId, product.creator_id, {
      headline: salesCopy.headline,
      subheadline: salesCopy.subheadline,
      ctaText: 'Comprar Agora (Acesso Imediato)',
      accentColor: '#ea580c',
      guaranteeDays: 7,
      benefits: salesCopy.benefits,
      faq: salesCopy.faq,
      isPublished: true,
    });

    // 2. Generate Coherent E-book / Official Guide & Upload to Private Bucket
    const ebook = await WhiteboardService.generateEbookFromContent({
      title: product.title,
      topic: product.title,
      targetAudience: 'Clientes e alunos HOT-M em Angola e CPLP',
      authorName: session.fullName || 'HOT-M Academy',
      chaptersCount: 4,
      minWordsPerChapter: 1500,
      outlineOnly: false,
    });

    const htmlBook = renderPublishedEbookHtml({
      ...ebook,
      coverImageUrl: product.cover_image_url || ebook.coverImageUrl,
    });

    const admin = createAdminSupabaseClient();
    await admin.storage.createBucket('digital_assets', { public: false }).catch(() => {});
    const safeSlug = (product.slug || 'produto').replace(/[^a-zA-Z0-9_-]/g, '_');
    const assetPath = `ebooks/${productId}/${safeSlug}_auto_${Date.now()}.html`;

    let { error: uploadErr } = await admin.storage
      .from('digital_assets')
      .upload(assetPath, Buffer.from(htmlBook, 'utf-8'), {
        contentType: 'text/html; charset=utf-8',
        upsert: true,
      });

    if (uploadErr && /row-level security|permission|unauthorized|forbidden/i.test(uploadErr.message)) {
      const retry = await supabase.storage
        .from('digital_assets')
        .upload(assetPath, Buffer.from(htmlBook, 'utf-8'), {
          contentType: 'text/html; charset=utf-8',
          upsert: true,
        });
      uploadErr = retry.error;
    }

    if (!uploadErr) {
      await admin
        .from('products')
        .update({ asset_file_url: assetPath, updated_at: new Date().toISOString() })
        .eq('id', productId);
    }

    return NextResponse.json({
      success: true,
      salesPageUrl: `/p/${product.slug}`,
      assetPath: uploadErr ? null : assetPath,
      message: `⚡ Produto "${product.title}" preparado! Página de Vendas (/p/${product.slug}) publicada e E-book oficial vinculado à entrega automática.`,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao preparar produto automaticamente';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
