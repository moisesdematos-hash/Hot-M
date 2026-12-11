import { NextResponse } from 'next/server';
import { PayPayAdapter } from '@/modules/payments/providers/paypay';

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const headersRecord: Record<string, string> = {};
    request.headers.forEach((value, key) => {
      headersRecord[key.toLowerCase()] = value;
    });

    const adapter = new PayPayAdapter({
      apiUrl: process.env.PAYPAY_API_URL || '',
      partnerId: process.env.PAYPAY_PARTNER_ID || '',
      privateKey: process.env.PAYPAY_PRIVATE_KEY || '',
      webhookSecret: process.env.PAYPAY_WEBHOOK_SECRET || '',
    });

    if (!adapter.verifyWebhook(headersRecord, rawBody)) {
      return NextResponse.json({ error: 'UNAUTHORIZED_SIGNATURE' }, { status: 401 });
    }

    const event = adapter.parseEvent(rawBody);
    return NextResponse.json({
      received: true,
      provider: 'PAYPAY_AO',
      eventId: event.eventId,
      status: event.status,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro no webhook PayPay África';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
