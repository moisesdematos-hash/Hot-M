import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { createAdminSupabaseClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import { SalesPageService } from '@/modules/sales-pages/sales-page-service';
import { WhiteboardService } from '@/modules/ai-studio/whiteboard-service';

const autoPrepareSchema = z.object({
  productId: z.string().uuid('ID do produto inválido'),
});

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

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
      .select('id, title, slug, description, creator_id, product_type')
      .eq('id', productId)
      .maybeSingle();

    if (!product) return NextResponse.json({ error: 'Produto não encontrado' }, { status: 404 });

    const isAdmin = session.roles.some((r) => ['ADMIN', 'SUPER_ADMIN'].includes(r));
    if (product.creator_id !== session.id && !isAdmin) {
      return NextResponse.json({ error: 'Acesso negado para este produto' }, { status: 403 });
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

    const htmlBook = `<!DOCTYPE html><html lang="pt"><head><meta charset="utf-8"/><title>${escapeHtml(ebook.title)}</title>
<style>body{font-family:system-ui,sans-serif;max-width:800px;margin:0 auto;padding:32px;line-height:1.7;color:#0f172a}
.cover{background:linear-gradient(135deg,#ea580c,#0f172a);color:#fff;padding:48px;border-radius:16px;margin-bottom:32px}
.btn{background:#ea580c;color:#fff;border:none;padding:10px 18px;border-radius:8px;font-weight:700;cursor:pointer}
@media print{.btn{display:none}}</style></head><body>
<div class="cover"><p><strong>HOT-M OFFICIAL EDITION</strong></p><h1>${escapeHtml(ebook.title)}</h1><p>${escapeHtml(ebook.subtitle)}</p><button class="btn" onclick="window.print()">🖨️ Salvar em PDF</button></div>
<p>${escapeHtml(ebook.introduction)}</p>
${ebook.chapters.map((c) => `<h2>Capítulo ${c.number}: ${escapeHtml(c.title)}</h2><p>${escapeHtml(c.content).replace(/\n/g, '<br/>')}</p>`).join('')}
</body></html>`;

    const admin = createAdminSupabaseClient();
    await admin.storage.createBucket('digital_assets', { public: false }).catch(() => {});
    const safeSlug = (product.slug || 'produto').replace(/[^a-zA-Z0-9_-]/g, '_');
    const assetPath = `ebooks/${productId}/${safeSlug}_auto_${Date.now()}.html`;

    const { error: uploadErr } = await admin.storage
      .from('digital_assets')
      .upload(assetPath, Buffer.from(htmlBook, 'utf-8'), {
        contentType: 'text/html; charset=utf-8',
        upsert: true,
      });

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
