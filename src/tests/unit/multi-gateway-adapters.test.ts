import { describe, it, expect } from 'vitest';
import { Money } from '@/core/fintech/money';
import { MulticaixaExpressAdapter } from '@/modules/payments/providers/multicaixa-express';
import { PayPayAdapter } from '@/modules/payments/providers/paypay';
import { PayPalAdapter } from '@/modules/payments/providers/paypal';

describe('Multi-Gateway Payment Adapters Unit Tests (Express, PayPay, PayPal)', () => {
  const sampleAmount = Money.fromMajor('18500.00', 'AOA');
  const sampleCustomer = {
    id: 'usr-1',
    email: 'cliente@hot-m.ao',
    name: 'João Manuel',
    phone: '923000111',
  };

  it('creates sandbox payment instructions for Multicaixa Express', async () => {
    const adapter = new MulticaixaExpressAdapter({
      apiUrl: 'https://pagamentonline.emis.co.ao/online-payment-gateway/portal/frameToken',
      frameToken: '',
      webhookSecret: 'sec_123',
    });

    const res = await adapter.createPayment({
      orderId: 'ord-1',
      amount: sampleAmount,
      customer: sampleCustomer,
    });

    expect(res.paymentMethod).toBe('MULTICAIXA_EXPRESS');
    expect(res.providerReference).toMatch(/^MCX-/);
    expect(res.instructions.phone).toBe('923000111');
    expect(res.instructions.gatewayMode).toBe('SANDBOX');
  });

  it('creates sandbox payment instructions and QR payload for PayPay África', async () => {
    const adapter = new PayPayAdapter({
      apiUrl: 'https://gateway.paypayafrica.com/recv.do',
      partnerId: '',
      privateKey: '',
      webhookSecret: '',
    });

    const res = await adapter.createPayment({
      orderId: 'ord-2',
      amount: sampleAmount,
      customer: sampleCustomer,
    });

    expect(res.paymentMethod).toBe('PAYPAY_AO');
    expect(res.providerReference).toMatch(/^PPY-/);
    expect(res.instructions.qrCodePayload).toContain('paypay://pay');
  });

  it('creates sandbox USD order instructions for PayPal from AOA order', async () => {
    const adapter = new PayPalAdapter({
      apiUrl: 'https://api-m.sandbox.paypal.com',
      clientId: '',
      clientSecret: '',
      webhookId: '',
    });

    const res = await adapter.createPayment({
      orderId: 'ord-3',
      amount: sampleAmount,
      customer: sampleCustomer,
    });

    expect(res.paymentMethod).toBe('PAYPAL');
    expect(res.providerReference).toMatch(/^PAYPAL-/);
    expect(res.instructions.amount).toContain('USD');
  });
});
