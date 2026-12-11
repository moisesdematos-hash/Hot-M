import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { AuthService } from '@/modules/auth/auth-service';
import {
  SalesPageService,
  upsertSalesPageSchema,
} from '@/modules/sales-pages/sales-page-service';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: productId } = await params;
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

    const { data: product } = await supabase
      .from('products')
      .select('id, title, slug')
      .eq('id', productId)
      .maybeSingle();

    const service = new SalesPageService(supabase);
    const salesPage = await service.getCreatorSalesPage(productId, session.id);

    return NextResponse.json({
      success: true,
      productSlug: product?.slug || '',
      productTitle: product?.title || '',
      salesPage,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao carregar página de vendas';
    const status = message.includes('FORBIDDEN') ? 403 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: productId } = await params;
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

    const body = await request.json();
    const parsed = upsertSalesPageSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dados da página de vendas inválidos', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const service = new SalesPageService(supabase);
    const salesPage = await service.upsertSalesPage(productId, session.id, parsed.data);
    return NextResponse.json({ success: true, salesPage });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao salvar página de vendas';
    const status = message.includes('FORBIDDEN') ? 403 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: productId } = await params;
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

    const { data: product } = await supabase
      .from('products')
      .select('id, title, description, creator_id')
      .eq('id', productId)
      .maybeSingle();

    if (!product || product.creator_id !== session.id) {
      return NextResponse.json({ error: 'Produto não encontrado ou sem permissão' }, { status: 403 });
    }

    const generated = await SalesPageService.generateAiSalesCopy({
      title: product.title,
      description: product.description,
    });

    return NextResponse.json({ success: true, copy: generated });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao gerar copy com IA';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
