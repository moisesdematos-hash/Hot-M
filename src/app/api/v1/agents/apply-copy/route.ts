import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { AuthService } from '@/modules/auth/auth-service';
import { SalesPageService } from '@/modules/sales-pages/sales-page-service';
import { extractSalesPageCopyFromReply } from '@/modules/agents/agent-actions';

const applyCopySchema = z.object({
  productId: z.string().uuid('Produto inválido'),
  reply: z.string().min(10, 'Texto de copy insuficiente').max(15000),
});

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();
    if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

    const body = await request.json();
    const parsed = applyCopySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dados inválidos para aplicar copy', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const { data: product } = await supabase
      .from('products')
      .select('id, title, slug, creator_id')
      .eq('id', parsed.data.productId)
      .maybeSingle();

    if (!product) {
      return NextResponse.json({ error: 'Produto não encontrado' }, { status: 404 });
    }
    if (product.creator_id !== session.id) {
      return NextResponse.json(
        { error: 'Apenas o produtor dono do produto pode aplicar copy na página de vendas.' },
        { status: 403 }
      );
    }

    const salesPageService = new SalesPageService(supabase);
    const existing = await salesPageService.getCreatorSalesPage(product.id, session.id);
    const extracted = extractSalesPageCopyFromReply(parsed.data.reply, product.title);

    const updated = await salesPageService.upsertSalesPage(product.id, session.id, {
      headline: extracted.headline,
      subheadline: extracted.subheadline,
      vslVideoUrl: existing.vslVideoUrl || '',
      ctaText: extracted.ctaText,
      accentColor: existing.accentColor || '#ea580c',
      guaranteeDays: existing.guaranteeDays ?? 7,
      benefits: extracted.benefits,
      faq: existing.faq || [],
      isPublished: true,
    });

    return NextResponse.json({
      success: true,
      salesPage: updated,
      productTitle: product.title,
      salesPageEditUrl: `/dashboard/products/${product.id}/sales-page`,
      publicUrl: `/p/${product.slug}`,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao aplicar copy na página de vendas';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
