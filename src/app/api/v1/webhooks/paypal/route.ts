import { NextResponse } from 'next/server';
import { PayPalAdapter } from '@/modules/payments/providers/paypal';

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const adapter = new PayPalAdapter({
      apiUrl: process.env.PAYPAL_API_URL || 'https://api-m.sandbox.paypal.com',
      clientId: process.env.PAYPAL_CLIENT_ID || '',
      clientSecret: process.env.PAYPAL_CLIENT_SECRET || '',
      webhookId: process.env.PAYPAL_WEBHOOK_ID || '',
    });

    const event = adapter.parseEvent(rawBody);
    return NextResponse.json({
      received: true,
      provider: 'PAYPAL',
      eventId: event.eventId,
      status: event.status,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro no webhook PayPal';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
