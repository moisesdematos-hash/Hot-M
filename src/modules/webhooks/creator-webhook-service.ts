import { SupabaseClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import { z } from 'zod';

export const WEBHOOK_EVENTS = ['order.paid', 'payment.pending', 'order.refunded'] as const;
export type WebhookEventType = (typeof WEBHOOK_EVENTS)[number];

export const createWebhookSchema = z.object({
  targetUrl: z
    .string()
    .url('URL do Webhook inválida')
    .refine((u) => u.startsWith('https://') || u.startsWith('http://'), {
      message: 'A URL deve começar com https:// ou http://',
    }),
  events: z.array(z.enum(WEBHOOK_EVENTS)).min(1, 'Selecione pelo menos 1 evento'),
});

export interface CreatorWebhookRecord {
  id: string;
  productId: string;
  targetUrl: string;
  signingSecret: string;
  events: string[];
  isActive: boolean;
  lastStatusCode: number | null;
  lastTriggeredAt: string | null;
  createdAt: string;
}

export class CreatorWebhookService {
  private client: SupabaseClient;

  constructor(client: SupabaseClient) {
    this.client = client;
  }

  static signPayload(payloadString: string, secret: string): string {
    return crypto.createHmac('sha256', secret).update(payloadString).digest('hex');
  }

  private async assertOwnership(productId: string, creatorId: string): Promise<void> {
    const { data: product } = await this.client
      .from('products')
      .select('id, creator_id')
      .eq('id', productId)
      .maybeSingle();

    if (!product) throw new Error('Produto não encontrado');
    if (product.creator_id !== creatorId) {
      throw new Error('FORBIDDEN: Apenas o produtor pode gerir webhooks deste produto.');
    }
  }

  async listWebhooks(productId: string, creatorId: string): Promise<CreatorWebhookRecord[]> {
    await this.assertOwnership(productId, creatorId);

    const { data, error } = await this.client
      .from('creator_webhooks')
      .select('*')
      .eq('product_id', productId)
      .order('created_at', { ascending: false });

    if (error) throw new Error(`Erro ao listar webhooks: ${error.message}`);

    return (data || []).map((row) => ({
      id: row.id,
      productId: row.product_id,
      targetUrl: row.target_url,
      signingSecret: row.signing_secret,
      events: row.events || [],
      isActive: row.is_active,
      lastStatusCode: row.last_status_code,
      lastTriggeredAt: row.last_triggered_at,
      createdAt: row.created_at,
    }));
  }

  async createWebhook(
    productId: string,
    creatorId: string,
    input: { targetUrl: string; events: WebhookEventType[] }
  ): Promise<CreatorWebhookRecord> {
    await this.assertOwnership(productId, creatorId);

    const signingSecret = `whsec_${crypto.randomBytes(18).toString('hex')}`;

    const { data, error } = await this.client
      .from('creator_webhooks')
      .insert({
        product_id: productId,
        creator_id: creatorId,
        target_url: input.targetUrl.trim(),
        signing_secret: signingSecret,
        events: input.events,
        is_active: true,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Falha ao cadastrar webhook: ${error?.message || 'Erro desconhecido'}`);
    }

    return {
      id: data.id,
      productId: data.product_id,
      targetUrl: data.target_url,
      signingSecret: data.signing_secret,
      events: data.events || [],
      isActive: data.is_active,
      lastStatusCode: data.last_status_code,
      lastTriggeredAt: data.last_triggered_at,
      createdAt: data.created_at,
    };
  }

  async deleteWebhook(productId: string, creatorId: string, webhookId: string): Promise<void> {
    await this.assertOwnership(productId, creatorId);
    const { error } = await this.client
      .from('creator_webhooks')
      .delete()
      .eq('id', webhookId)
      .eq('product_id', productId);

    if (error) throw new Error(`Falha ao excluir webhook: ${error.message}`);
  }

  async testWebhook(
    productId: string,
    creatorId: string,
    webhookId: string
  ): Promise<{ delivered: boolean; statusCode: number }> {
    await this.assertOwnership(productId, creatorId);

    const { data: hook } = await this.client
      .from('creator_webhooks')
      .select('*')
      .eq('id', webhookId)
      .eq('product_id', productId)
      .maybeSingle();

    if (!hook) throw new Error('Webhook não encontrado');

    const payload = JSON.stringify({
      event: 'order.paid',
      test: true,
      timestamp: new Date().toISOString(),
      data: {
        productId,
        orderId: 'test_order_hotm',
        amountMajor: '25000.00',
        currency: 'AOA',
        buyerEmail: 'cliente.teste@hot-m.ao',
      },
    });

    const signature = CreatorWebhookService.signPayload(payload, hook.signing_secret);
    let statusCode = 0;

    try {
      const res = await fetch(hook.target_url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-HOTM-Event': 'order.paid',
          'X-HOTM-Signature': signature,
        },
        body: payload,
      });
      statusCode = res.status;
    } catch {
      statusCode = 0;
    }

    await this.client
      .from('creator_webhooks')
      .update({
        last_status_code: statusCode,
        last_triggered_at: new Date().toISOString(),
      })
      .eq('id', webhookId);

    return {
      delivered: statusCode >= 200 && statusCode < 300,
      statusCode,
    };
  }
}
