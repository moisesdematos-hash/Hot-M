import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import { ProductService } from '@/modules/products/product-service';
import { updateProductSchema } from '@/modules/products/schemas';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const supabase = await createServerSupabaseClient();
    const candidateAdminDb = getAdminOrFallbackClient(supabase);
    let db = candidateAdminDb;
    const probe = await candidateAdminDb
      .from('products')
      .select('id')
      .eq('id', id)
      .maybeSingle();
    if (probe.error || !probe.data) {
      db = supabase;
    }
    const productService = new ProductService(db);

    const product = await productService.getProductById(id);
    if (!product) {
      return NextResponse.json({ error: 'Produto não encontrado' }, { status: 404 });
    }

    return NextResponse.json({ success: true, product });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao obter produto';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(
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

    const json = await request.json();
    const parsed = updateProductSchema.safeParse(json);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dados inválidos', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const candidateAdminDb = getAdminOrFallbackClient(supabase);
    let db = candidateAdminDb;
    const probe = await candidateAdminDb
      .from('products')
      .select('id')
      .eq('id', id)
      .maybeSingle();
    if (probe.error || !probe.data) {
      db = supabase;
    }
    const productService = new ProductService(db);
    const requestId = crypto.randomUUID();

    const updated = await productService.updateProduct({
      creatorId: session.id,
      roles: session.roles,
      productId: id,
      input: parsed.data,
      requestId,
    });

    return NextResponse.json({ success: true, product: updated });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Falha ao atualizar produto';
    return NextResponse.json({ error: message }, { status: 400 });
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

    // Caminho canónico preferencial: RPC SECURITY DEFINER (elimina falhas de RLS em tabelas filhas)
    const { data: rpcData, error: rpcErr } = await supabase.rpc('delete_product_safely', {
      p_product_id: id,
    });

    if (!rpcErr && rpcData && typeof rpcData === 'object') {
      const payload = rpcData as { deleted?: boolean; error?: string; code?: string; title?: string };
      if (payload.deleted) {
        return NextResponse.json({
          success: true,
          deletedId: id,
          message: `Produto "${payload.title || 'selecionado'}" apagado definitivamente.`,
        });
      }
      if (payload.error) {
        return NextResponse.json(
          { error: payload.error },
          { status: payload.code === 'HAS_SALES' ? 409 : 400 }
        );
      }
    }

    const admin = getAdminOrFallbackClient(supabase);
    const { data: product, error: prodErr } = await admin
      .from('products')
      .select('id, title, creator_id, status')
      .eq('id', id)
      .maybeSingle();

    if (prodErr || !product) {
      return NextResponse.json({ error: 'Produto não encontrado' }, { status: 404 });
    }

    const isAdmin = session.roles.some((r) => r === 'ADMIN' || r === 'SUPER_ADMIN');
    if (product.creator_id !== session.id && !isAdmin) {
      return NextResponse.json(
        { error: 'Acesso negado: não tem permissão para apagar este produto.' },
        { status: 403 }
      );
    }

    // Safety check: block deletion if buyers already purchased or hold entitlements
    const [{ data: entRows }, { data: itemRows }] = await Promise.all([
      admin.from('entitlements').select('id').eq('product_id', id).limit(1),
      admin.from('order_items').select('id').eq('product_id', id).limit(1),
    ]);

    if ((entRows && entRows.length > 0) || (itemRows && itemRows.length > 0)) {
      return NextResponse.json(
        {
          error:
            'Este produto já possui vendas ou alunos ativos e não pode ser apagado definitivamente. Use "Remover da Loja" para ocultá-lo da vitrine.',
        },
        { status: 409 }
      );
    }

    const attemptDelete = async () => {
      return admin.from('products').delete().eq('id', id).select('id');
    };

    let { data: deletedRows, error: delErr } = await attemptDelete();

    if (delErr || !deletedRows || deletedRows.length === 0) {
      // Clean non-financial child tables that may not have ON DELETE CASCADE and retry
      const childTables = [
        'ai_studio_projects',
        'sales_pages',
        'affiliate_programs',
        'coupons',
        'offers',
        'courses',
        'saas_licenses',
        'product_pixels',
        'product_webhooks',
      ];
      for (const table of childTables) {
        try {
          await admin.from(table).delete().eq('product_id', id);
        } catch {
          // ignore if table/column does not apply
        }
      }
      const retry = await attemptDelete();
      deletedRows = retry.data;
      delErr = retry.error;
    }

    if (delErr) {
      return NextResponse.json(
        { error: `Não foi possível apagar o produto: ${delErr.message}` },
        { status: 400 }
      );
    }

    if (!deletedRows || deletedRows.length === 0) {
      return NextResponse.json(
        {
          error:
            'Permissão de exclusão bloqueada pelo RLS do Supabase. Execute a migração 20260408000000_creator_products_delete_rls.sql no SQL Editor.',
        },
        { status: 403 }
      );
    }

    return NextResponse.json({
      success: true,
      deletedId: id,
      message: `Produto "${product.title}" apagado definitivamente.`,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao apagar produto';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
