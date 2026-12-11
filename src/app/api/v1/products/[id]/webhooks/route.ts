import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { AuthService } from '@/modules/auth/auth-service';
import {
  CreatorWebhookService,
  createWebhookSchema,
} from '@/modules/webhooks/creator-webhook-service';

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

    const service = new CreatorWebhookService(supabase);
    const webhooks = await service.listWebhooks(productId, session.id);
    return NextResponse.json({ success: true, webhooks });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao listar webhooks';
    const status = message.includes('FORBIDDEN') ? 403 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function POST(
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
    const parsed = createWebhookSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Configuração de webhook inválida', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const service = new CreatorWebhookService(supabase);
    const webhook = await service.createWebhook(productId, session.id, parsed.data);
    return NextResponse.json({ success: true, webhook }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao criar webhook';
    return NextResponse.json({ error: message }, { status: 400 });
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

    const body = (await request.json()) as { webhookId?: string };
    if (!body.webhookId) {
      return NextResponse.json({ error: 'webhookId é obrigatório' }, { status: 400 });
    }

    const service = new CreatorWebhookService(supabase);
    const testResult = await service.testWebhook(productId, session.id, body.webhookId);
    return NextResponse.json({ success: true, ...testResult });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao testar webhook';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: productId } = await params;
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const webhookId = searchParams.get('webhookId');
    if (!webhookId) return NextResponse.json({ error: 'webhookId é obrigatório' }, { status: 400 });

    const service = new CreatorWebhookService(supabase);
    await service.deleteWebhook(productId, session.id, webhookId);
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao remover webhook';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
