import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { MulticaixaExpressAdapter } from '@/modules/payments/providers/multicaixa-express';
import { createAdminSupabaseClient } from '@/core/database/supabase-admin';
import { WebhookEngine } from '@/modules/webhooks/webhook-engine';

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const headersRecord: Record<string, string> = {};
    request.headers.forEach((value, key) => {
      headersRecord[key.toLowerCase()] = value;
    });

    const adapter = new MulticaixaExpressAdapter({
      apiUrl: process.env.EMIS_GPO_API_URL || '',
      frameToken: process.env.EMIS_GPO_FRAME_TOKEN || '',
      webhookSecret: process.env.EMIS_GPO_WEBHOOK_SECRET || '',
    });

    if (!adapter.verifyWebhook(headersRecord, rawBody)) {
      return NextResponse.json({ error: 'UNAUTHORIZED_SIGNATURE' }, { status: 401 });
    }

    const event = adapter.parseEvent(rawBody);
    const engine = new WebhookEngine(createAdminSupabaseClient());
    const result = await engine.processNormalizedProviderWebhook({
      provider: 'MULTICAIXA_EXPRESS',
      event,
      requestId: crypto.randomUUID(),
    });

    return NextResponse.json({
      received: true,
      provider: 'MULTICAIXA_EXPRESS',
      ...result,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro no webhook Multicaixa Express';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
