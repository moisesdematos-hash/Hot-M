import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import {
  SalesPageService,
  upsertSalesPageSchema,
} from '@/modules/sales-pages/sales-page-service';
import {
  AiCoreError,
  AiCoreGateway,
  createTrustedAuthIdentity,
  normalizeAiError,
} from '@/modules/ai-core';

const productIdParamSchema = z.string().uuid();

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
    const [{ data: authData }, session] = await Promise.all([
      supabase.auth.getUser(),
      new AuthService(supabase).getCurrentSession(),
    ]);

    const authenticatedUserId = authData?.user?.id ?? null;
    if (!authenticatedUserId || !session || session.id !== authenticatedUserId) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    if (!productIdParamSchema.safeParse(productId).success) {
      return NextResponse.json({ error: 'Identificador de produto inválido' }, { status: 400 });
    }

    const { data: product } = await supabase
      .from('products')
      .select('id, title, description, creator_id')
      .eq('id', productId)
      .maybeSingle();

    if (!product || product.creator_id !== authenticatedUserId) {
      return NextResponse.json({ error: 'Produto não encontrado ou sem permissão' }, { status: 403 });
    }

    const db = getAdminOrFallbackClient(supabase);
    const identity = createTrustedAuthIdentity({
      userId: authenticatedUserId,
      roles: session.roles,
      authSource: 'SUPABASE_AUTH',
    });
    const configuredGroqModel = process.env.GROQ_MODEL?.trim() || undefined;

    const generated = await SalesPageService.generateAiSalesCopy(
      {
        title: product.title,
        description: product.description,
      },
      {
        executeLlm: async (llmOpts) => {
          try {
            const gatewayResult = await AiCoreGateway.execute(
              {
                module: 'sales-pages',
                operation: 'SALES_PAGE_COPY',
                messages: llmOpts.messages,
                temperature: llmOpts.temperature,
                jsonMode: llmOpts.jsonMode,
                ...(configuredGroqModel ? { preferredModel: configuredGroqModel } : {}),
                productId,
                projectId: null,
                metadata: { route: 'products/sales-page' },
              },
              {
                identity,
                supabaseClient: db,
                creditsConsumed: 0,
              }
            );
            return { content: gatewayResult.content };
          } catch (gatewayErr: unknown) {
            const normalized = normalizeAiError(gatewayErr);
            // Fallback local permitido APENAS em indisponibilidade ou timeout do fornecedor
            if (normalized.code === 'PROVIDER_UNAVAILABLE' || normalized.code === 'PROVIDER_TIMEOUT') {
              return null;
            }
            // Erros de segurança, autorização, validação ou inesperados NUNCA acionam fallback
            throw normalized;
          }
        },
      }
    );

    return NextResponse.json({ success: true, copy: generated });
  } catch (err: unknown) {
    const normalized = err instanceof AiCoreError ? err : normalizeAiError(err);
    const publicErr = normalized.toPublicError();
    const status =
      normalized.code === 'AUTHENTICATION_ERROR'
        ? 401
        : normalized.code === 'AUTHORIZATION_ERROR'
        ? 403
        : normalized.code === 'VALIDATION_ERROR' || normalized.code === 'POLICY_VIOLATION'
        ? 400
        : 500;
    return NextResponse.json({ error: publicErr.message, code: publicErr.code }, { status });
  }
}
