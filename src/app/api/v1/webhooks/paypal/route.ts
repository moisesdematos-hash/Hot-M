import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { PayPalAdapter } from '@/modules/payments/providers/paypal';
import { createAdminSupabaseClient } from '@/core/database/supabase-admin';
import { WebhookEngine } from '@/modules/webhooks/webhook-engine';

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const headersRecord: Record<string, string> = {};
    request.headers.forEach((value, key) => {
      headersRecord[key.toLowerCase()] = value;
    });

    const adapter = new PayPalAdapter({
      apiUrl: process.env.PAYPAL_API_URL || 'https://api-m.sandbox.paypal.com',
      clientId: process.env.PAYPAL_CLIENT_ID || '',
      clientSecret: process.env.PAYPAL_CLIENT_SECRET || '',
      webhookId: process.env.PAYPAL_WEBHOOK_ID || '',
    });

    if (!adapter.verifyWebhook(headersRecord, rawBody)) {
      return NextResponse.json({ error: 'UNAUTHORIZED_SIGNATURE' }, { status: 401 });
    }

    const event = adapter.parseEvent(rawBody);
    const engine = new WebhookEngine(createAdminSupabaseClient());
    const result = await engine.processNormalizedProviderWebhook({
      provider: 'PAYPAL',
      event,
      requestId: crypto.randomUUID(),
    });

    return NextResponse.json({
      received: true,
      provider: 'PAYPAL',
      ...result,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro no webhook PayPal';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
