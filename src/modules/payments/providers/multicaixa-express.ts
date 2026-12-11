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

export interface MulticaixaExpressConfig {
  apiUrl: string;
  frameToken: string;
  webhookSecret: string;
}

/**
 * EMIS GPO — Multicaixa Express (Pagamento Móvel / Push Notification)
 * Ready for live EMIS GPO Frame Token credentials via EMIS_GPO_FRAME_TOKEN.
 */
export class MulticaixaExpressAdapter implements PaymentProvider {
  readonly providerName = 'MULTICAIXA_EXPRESS';
  private config: MulticaixaExpressConfig;

  constructor(config: MulticaixaExpressConfig) {
    this.config = config;
  }

  async createPayment(request: PaymentCreationRequest): Promise<PaymentCreationResponse> {
    const expiryMinutes = request.expiryMinutes ?? 15; // Express push expira rápido (15 min)
    const expiresAt = new Date(Date.now() + expiryMinutes * 60 * 1000).toISOString();
    const reference = `MCX-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const phone = request.customer.phone || '';
    const isLive = Boolean(this.config.frameToken && !this.config.frameToken.startsWith('test_'));

    let checkoutUrl: string | undefined;

    if (isLive) {
      const response = await fetch(this.config.apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reference,
          amount: Number(request.amount.toMajorString()),
          token: this.config.frameToken,
          mobile: 'PAYMENT',
          card: 'DISABLED',
          cssUrl: '',
          callbackUrl: `${process.env.NEXT_PUBLIC_APP_URL || 'https://hot-m.vercel.app'}/api/v1/webhooks/multicaixa-express`,
        }),
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`EMIS Multicaixa Express erro (${response.status}): ${errText}`);
      }

      const data = (await response.json()) as { id?: string };
      if (data.id) {
        checkoutUrl = `https://pagamentonline.emis.co.ao/online-payment-gateway/portal/frame?token=${encodeURIComponent(data.id)}`;
      }
    }

    return {
      providerReference: reference,
      paymentMethod: 'MULTICAIXA_EXPRESS',
      instructions: {
        reference,
        phone,
        checkoutUrl,
        gatewayMode: isLive ? 'LIVE' : 'SANDBOX',
        note: isLive
          ? 'Confirme a notificação no aplicativo Multicaixa Express no seu telemóvel.'
          : 'Integração Multicaixa Express (EMIS GPO) pronta! Adicione EMIS_GPO_FRAME_TOKEN na Vercel para ativar cobranças reais.',
        amount: request.amount.toMajorString(),
        expiresAt,
      },
      rawResponse: { reference, phone, isLive },
    };
  }

  verifyWebhook(headers: Record<string, string | string[] | undefined>, rawBody: string): boolean {
    if (!this.config.webhookSecret) return true;
    const sig = headers['x-emis-signature'] || headers['x-signature'];
    const signatureStr = Array.isArray(sig) ? sig[0] : sig;
    if (!signatureStr) return false;
    const expected = crypto.createHmac('sha256', this.config.webhookSecret).update(rawBody).digest('hex');
    return expected === signatureStr;
  }

  parseEvent(rawBody: string): NormalizedWebhookEvent {
    const payload = JSON.parse(rawBody) as {
      id?: string;
      reference?: string;
      status?: string;
      amount?: number | string;
      order_id?: string;
    };
    const isPaid = payload.status === 'ACCEPTED' || payload.status === 'PAID';
    return {
      eventId: String(payload.id || `mcx_${Date.now()}`),
      orderId: payload.order_id,
      providerReference: String(payload.reference || ''),
      status: isPaid ? 'PAID' : 'PENDING',
      paidAmount: payload.amount ? Money.fromMajor(String(payload.amount), 'AOA') : undefined,
      paidAt: isPaid ? new Date().toISOString() : undefined,
      rawPayload: payload as Record<string, unknown>,
    };
  }

  async getPaymentStatus(): Promise<NormalizedPaymentStatus> {
    return 'PENDING';
  }

  async refund(request: RefundRequest): Promise<RefundResponse> {
    return {
      refundId: `mcx_ref_${Date.now()}`,
      status: 'PENDING',
      rawResponse: { orderId: request.orderId, reason: request.reason },
    };
  }
}
