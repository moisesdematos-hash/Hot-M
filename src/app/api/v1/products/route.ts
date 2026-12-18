import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { createAdminSupabaseClient, getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import { ProductService } from '@/modules/products/product-service';
import { createProductSchema } from '@/modules/products/schemas';
import { UserRole } from '@/core/security/rbac';

export async function GET(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const productService = new ProductService(supabase);
    const { searchParams } = new URL(request.url);
    const mineOnly = searchParams.get('mine') === '1';

    let products = await productService.listPublishedProducts();

    if (mineOnly) {
      const authService = new AuthService(supabase);
      const session = await authService.getCurrentSession();
      if (session) {
        const isAdmin = session.roles.includes('ADMIN') || session.roles.includes('SUPER_ADMIN');
        const adminDb = getAdminOrFallbackClient(supabase);

        if (isAdmin) {
          const primary = await adminDb
            .from('products')
            .select('*')
            .order('created_at', { ascending: false });
          if (!primary.error && primary.data) {
            products = primary.data;
          } else {
            const fallback = await supabase
              .from('products')
              .select('*')
              .order('created_at', { ascending: false });
            if (!fallback.error && fallback.data) products = fallback.data;
          }
        } else {
          const own = await supabase
            .from('products')
            .select('*')
            .eq('creator_id', session.id)
            .order('created_at', { ascending: false });
          if (!own.error && own.data) products = own.data;
        }
      }
    }

    // Enriquecer cada produto com prontidão real (se já tem oferta/preço activo) para distinguir "Produto em criação" vs "Pronto para Publicar"
    const productIds = products.map((p) => p.id);
    const activePriceByProduct = new Set<string>();
    if (productIds.length > 0) {
      try {
        const adminDb = getAdminOrFallbackClient(supabase);
        const primaryOffers = await adminDb
          .from('offers')
          .select('id, product_id, is_active, prices(id, amount_minor, is_active)')
          .in('product_id', productIds)
          .eq('is_active', true);

        let offers = primaryOffers.data;
        if (primaryOffers.error || !offers) {
          const fallbackOffers = await supabase
            .from('offers')
            .select('id, product_id, is_active, prices(id, amount_minor, is_active)')
            .in('product_id', productIds)
            .eq('is_active', true);
          offers = fallbackOffers.data;
        }

        for (const o of offers ?? []) {
          const priceList = (o.prices as unknown as Array<{ amount_minor?: unknown; is_active?: boolean }> | null) ?? [];
          const hasValidPrice = priceList.some(
            (pr) => pr.is_active !== false && pr.amount_minor !== null && pr.amount_minor !== undefined && Number(pr.amount_minor) >= 0
          );
          if (hasValidPrice) {
            activePriceByProduct.add(String(o.product_id));
          }
        }
      } catch {
        // Fallback silencioso
      }
    }

    const flexibleTypes = new Set(['SAAS', 'WEBSITE', 'SUBSCRIPTION', 'AI_AGENT', 'COURSE']);
    const enrichedProducts = products.map((p) => {
      const hasActivePrice = activePriceByProduct.has(p.id);
      const hasTitle = typeof p.title === 'string' && p.title.trim().length >= 3;
      const hasDeliverable =
        flexibleTypes.has(String(p.product_type || '')) ||
        (typeof p.asset_file_url === 'string' && p.asset_file_url.trim().length > 0);
      const isReadyToPublish = p.status !== 'ARCHIVED' && hasTitle && hasActivePrice && hasDeliverable;

      return {
        ...p,
        has_active_price: hasActivePrice,
        is_ready_to_publish: isReadyToPublish,
      };
    });

    return NextResponse.json({ success: true, products: enrichedProducts });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao listar produtos';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const json = await request.json();
    const parsed = createProductSchema.safeParse(json);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dados inválidos', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const productService = new ProductService(supabase);
    const requestId = crypto.randomUUID();

    const roles: UserRole[] = [...session.roles];
    if (!roles.includes('CREATOR') && !roles.includes('ADMIN') && !roles.includes('SUPER_ADMIN')) {
      // Atribui automaticamente a role de CREATOR no banco usando o cliente admin
      try {
        const supabaseAdmin = createAdminSupabaseClient();
        await supabaseAdmin
          .from('user_roles')
          .insert({ user_id: session.id, role_id: 'CREATOR' });
      } catch {
        // Fallback silencioso se o service role não estiver configurado
      }
      roles.push('CREATOR');
    }

    const product = await productService.createProduct({
      creatorId: session.id,
      roles,
      input: parsed.data,
      requestId,
    });

    return NextResponse.json({ success: true, product }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Falha ao processar criação de produto';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
