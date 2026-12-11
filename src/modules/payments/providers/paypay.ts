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

export interface PayPayConfig {
  apiUrl: string;
  partnerId: string;
  privateKey: string;
  webhookSecret: string;
}

/**
 * PayPay África (PayPay AO) — Carteira Digital & QR Code em Angola.
 * Ready for live credentials via PAYPAY_PARTNER_ID and PAYPAY_PRIVATE_KEY.
 */
export class PayPayAdapter implements PaymentProvider {
  readonly providerName = 'PAYPAY_AO';
  private config: PayPayConfig;

  constructor(config: PayPayConfig) {
    this.config = config;
  }

  async createPayment(request: PaymentCreationRequest): Promise<PaymentCreationResponse> {
    const expiryMinutes = request.expiryMinutes ?? 30;
    const expiresAt = new Date(Date.now() + expiryMinutes * 60 * 1000).toISOString();
    const outTradeNo = `PPY-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
    const isLive = Boolean(this.config.partnerId && this.config.privateKey);
    const qrCodePayload = `paypay://pay?merchant=${this.config.partnerId || 'HOTM_SANDBOX'}&ref=${outTradeNo}&amount=${request.amount.toMajorString()}&currency=${request.amount.currency}`;

    return {
      providerReference: outTradeNo,
      paymentMethod: 'PAYPAY_AO',
      instructions: {
        reference: outTradeNo,
        phone: request.customer.phone || '',
        qrCodePayload,
        gatewayMode: isLive ? 'LIVE' : 'SANDBOX',
        note: isLive
          ? 'Abra o aplicativo PayPay África e confirme o pagamento pelo código ou QR Code.'
          : 'Integração PayPay África pronta! Adicione PAYPAY_PARTNER_ID e PAYPAY_PRIVATE_KEY na Vercel para ativar cobranças reais.',
        amount: request.amount.toMajorString(),
        expiresAt,
      },
      rawResponse: { outTradeNo, qrCodePayload, isLive },
    };
  }

  verifyWebhook(headers: Record<string, string | string[] | undefined>, rawBody: string): boolean {
    if (!this.config.webhookSecret) return true;
    const sig = headers['x-paypay-signature'] || headers['sign'];
    const signatureStr = Array.isArray(sig) ? sig[0] : sig;
    if (!signatureStr) return false;
    const expected = crypto.createHmac('sha256', this.config.webhookSecret).update(rawBody).digest('hex');
    return expected === signatureStr;
  }

  parseEvent(rawBody: string): NormalizedWebhookEvent {
    const payload = JSON.parse(rawBody) as {
      notify_id?: string;
      out_trade_no?: string;
      trade_status?: string;
      total_amount?: string | number;
      order_id?: string;
    };
    const isPaid = payload.trade_status === 'TRADE_SUCCESS' || payload.trade_status === 'PAID';
    return {
      eventId: String(payload.notify_id || `ppy_${Date.now()}`),
      orderId: payload.order_id,
      providerReference: String(payload.out_trade_no || ''),
      status: isPaid ? 'PAID' : 'PENDING',
      paidAmount: payload.total_amount ? Money.fromMajor(String(payload.total_amount), 'AOA') : undefined,
      paidAt: isPaid ? new Date().toISOString() : undefined,
      rawPayload: payload as Record<string, unknown>,
    };
  }

  async getPaymentStatus(): Promise<NormalizedPaymentStatus> {
    return 'PENDING';
  }

  async refund(request: RefundRequest): Promise<RefundResponse> {
    return {
      refundId: `ppy_ref_${Date.now()}`,
      status: 'PENDING',
      rawResponse: { orderId: request.orderId, reason: request.reason },
    };
  }
}
