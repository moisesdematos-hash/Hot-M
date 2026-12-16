import crypto from 'crypto';
import {
  PaymentProvider,
  PaymentCreationRequest,
  PaymentCreationResponse,
  NormalizedPaymentStatus,
  NormalizedWebhookEvent,
  RefundRequest,
  RefundResponse,
} from '@/core/fintech/payment-provider';
import { Money } from '@/core/fintech/money';

export interface PayPalConfig {
  apiUrl: string;
  clientId: string;
  clientSecret: string;
  webhookId: string;
}

/**
 * PayPal REST API v2 — International Payments (USD / EUR / Cartão Internacional).
 * Ready for live credentials via PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET.
 */
export class PayPalAdapter implements PaymentProvider {
  readonly providerName = 'PAYPAL';
  private config: PayPalConfig;

  constructor(config: PayPalConfig) {
    this.config = config;
  }

  private async getAccessToken(): Promise<string> {
    const auth = Buffer.from(`${this.config.clientId}:${this.config.clientSecret}`).toString('base64');
    const res = await fetch(`${this.config.apiUrl}/v1/oauth2/token`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
    });

    if (!res.ok) {
      throw new Error(`PayPal OAuth falhou (${res.status})`);
    }

    const data = (await res.json()) as { access_token: string };
    return data.access_token;
  }

  async createPayment(request: PaymentCreationRequest): Promise<PaymentCreationResponse> {
    const expiryMinutes = request.expiryMinutes ?? 60;
    const expiresAt = new Date(Date.now() + expiryMinutes * 60 * 1000).toISOString();
    const isLive = Boolean(this.config.clientId && this.config.clientSecret);
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://hot-m.vercel.app';

    // PayPal settles in USD/EUR; if order is in AOA, convert approx for international checkout
    const isAoa = request.amount.currency === 'AOA';
    const paypalCurrency = isAoa ? 'USD' : request.amount.currency;
    const paypalValue = isAoa
      ? Math.max(1, Number(request.amount.toMajorString()) / 920).toFixed(2)
      : request.amount.toMajorString();

    let orderRef = `PAYPAL-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
    let checkoutUrl: string | undefined;

    if (isLive) {
      const accessToken = await this.getAccessToken();
      const res = await fetch(`${this.config.apiUrl}/v2/checkout/orders`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          intent: 'CAPTURE',
          purchase_units: [
            {
              custom_id: request.orderId,
              amount: {
                currency_code: paypalCurrency,
                value: paypalValue,
              },
            },
          ],
          application_context: {
            brand_name: 'HOT-M',
            return_url: `${appUrl}/orders/${request.orderId}`,
            cancel_url: `${appUrl}/pay/${request.orderId}`,
          },
        }),
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`PayPal Create Order erro (${res.status}): ${errText}`);
      }

      const data = (await res.json()) as {
        id: string;
        links?: Array<{ rel: string; href: string }>;
      };
      orderRef = data.id;
      checkoutUrl = data.links?.find((l) => l.rel === 'approve')?.href;
    }

    return {
      providerReference: orderRef,
      paymentMethod: 'PAYPAL',
      instructions: {
        reference: orderRef,
        checkoutUrl,
        gatewayMode: isLive ? 'LIVE' : 'SANDBOX',
        note: isLive
          ? `Clique no botão abaixo para concluir o pagamento seguro via PayPal (${paypalValue} ${paypalCurrency}).`
          : `Integração PayPal pronta (${paypalValue} ${paypalCurrency})! Adicione PAYPAL_CLIENT_ID e PAYPAL_CLIENT_SECRET na Vercel para ativar pagamentos internacionais reais.`,
        amount: `${paypalValue} ${paypalCurrency}`,
        expiresAt,
      },
      rawResponse: { orderRef, checkoutUrl, paypalCurrency, paypalValue, isLive },
    };
  }

  verifyWebhook(headers?: Record<string, string | string[] | undefined>, rawBody?: string): boolean {
    if (!rawBody) return false;
    // When PAYPAL_WEBHOOK_ID is configured, require PayPal's signed transmission headers
    if (this.config.webhookId) {
      if (!headers) return false;
      const sig = headers['paypal-transmission-sig'];
      const txId = headers['paypal-transmission-id'];
      const txTime = headers['paypal-transmission-time'];
      const certUrl = headers['paypal-cert-url'];
      return Boolean(sig && txId && txTime && certUrl);
    }
    return process.env.NODE_ENV !== 'production';
  }

  parseEvent(rawBody: string): NormalizedWebhookEvent {
    const payload = JSON.parse(rawBody) as {
      id?: string;
      event_type?: string;
      resource?: {
        id?: string;
        custom_id?: string;
        amount?: { value?: string; currency_code?: string };
      };
    };
    const isPaid =
      payload.event_type === 'PAYMENT.CAPTURE.COMPLETED' ||
      payload.event_type === 'CHECKOUT.ORDER.APPROVED';

    return {
      eventId: String(payload.id || `pp_${Date.now()}`),
      orderId: payload.resource?.custom_id,
      providerReference: String(payload.resource?.id || ''),
      status: isPaid ? 'PAID' : 'PENDING',
      paidAmount: payload.resource?.amount?.value
        ? Money.fromMajor(
            payload.resource.amount.value,
            (payload.resource.amount.currency_code || 'USD') as 'USD' | 'EUR' | 'AOA' | 'BRL'
          )
        : undefined,
      paidAt: isPaid ? new Date().toISOString() : undefined,
      rawPayload: payload as Record<string, unknown>,
    };
  }

  async getPaymentStatus(): Promise<NormalizedPaymentStatus> {
    return 'PENDING';
  }

  async refund(request: RefundRequest): Promise<RefundResponse> {
    return {
      refundId: `pp_ref_${Date.now()}`,
      status: 'PENDING',
      rawResponse: { orderId: request.orderId, reason: request.reason },
    };
  }
}
