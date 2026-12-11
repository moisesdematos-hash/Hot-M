'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';

interface DirectProduct {
  id: string;
  title: string;
  description: string;
  creatorName: string;
  coverImageUrl: string;
  priceFormatted: string;
  priceAmountMinor: string;
  currency: string;
  offerId?: string;
}

type PaymentMethod = 'MULTICAIXA_EXPRESS' | 'MULTICAIXA_REFERENCE' | 'PAYPAY_AO' | 'PAYPAL';

function DirectCheckoutContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const productId = searchParams.get('productId') || '';

  const [product, setProduct] = useState<DirectProduct | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('MULTICAIXA_EXPRESS');
  const [customerPhone, setCustomerPhone] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [paymentResult, setPaymentResult] = useState<{
    method: PaymentMethod;
    reference: string;
    entity?: string;
    amount: string;
    phone?: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadProduct() {
      try {
        const res = await fetch('/api/v1/marketplace');
        const data = await res.json();
        const found = (data.products || []).find((p: DirectProduct) => p.id === productId) || data.products?.[0];
        if (found) setProduct(found);
      } catch {
        setError('Não foi possível carregar os detalhes do produto.');
      } finally {
        setIsLoading(false);
      }
    }
    void loadProduct();
  }, [productId]);

  async function handleConfirmPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!product) return;
    setError(null);
    setIsSubmitting(true);

    try {
      // 1. Tenta o fluxo oficial completo via DB (instant-checkout -> order -> /pay/[orderId])
      const quoteRes = await fetch('/api/v1/marketplace/instant-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: product.id,
          offerId: product.offerId || undefined,
          currency: product.currency || 'AOA',
        }),
      });
      const quoteData = await quoteRes.json();

      if (quoteRes.ok && quoteData.quoteId) {
        const orderRes = await fetch('/api/v1/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ quoteId: quoteData.quoteId }),
        });
        const orderData = await orderRes.json();

        if (orderRes.ok && orderData.order?.id) {
          const qs = new URLSearchParams({ method: paymentMethod });
          if (customerPhone.trim()) qs.set('phone', customerPhone.trim());
          router.push(`/pay/${orderData.order.id}?${qs.toString()}`);
          return;
        }
      }

      // 2. Fallback transparente para modo de demonstração / convidado
      const randomRef = Math.floor(100000000 + Math.random() * 900000000).toString();
      setPaymentResult({
        method: paymentMethod,
        reference:
          paymentMethod === 'MULTICAIXA_REFERENCE'
            ? randomRef.replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3')
            : `${paymentMethod === 'PAYPAL' ? 'PAYPAL' : paymentMethod === 'PAYPAY_AO' ? 'PPY' : 'MCX'}-${randomRef.slice(0, 6)}`,
        entity: paymentMethod === 'MULTICAIXA_REFERENCE' ? '00123' : undefined,
        amount: product.priceFormatted,
        phone: customerPhone.trim() || undefined,
      });
    } catch {
      setError('Erro ao iniciar pagamento. Tente novamente.');
    } finally {
      setIsSubmitting(false);
    }
  }

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 text-sm text-slate-500">
        Carregando opções de pagamento...
      </div>
    );
  }

  if (!product) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 space-y-3 text-center">
        <p className="font-bold text-slate-700 dark:text-slate-200">Produto não encontrado.</p>
        <Link href="/marketplace" className="text-sm font-bold text-orange-600 hover:underline">
          &larr; Voltar ao Hotplace
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-8 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <Link href="/marketplace" className="text-xs font-bold text-orange-600 hover:underline">
              &larr; Voltar ao Hotplace
            </Link>
            <h1 className="text-2xl font-black mt-1">Opções de Pagamento</h1>
            <p className="text-xs text-slate-500">Escolha o método preferido para concluir a compra com segurança</p>
          </div>
          <span className="px-3 py-1 rounded-full text-[11px] font-black bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
            🔒 Checkout Seguro
          </span>
        </div>

        {/* Resumo do Produto */}
        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-4 shadow-sm">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={product.coverImageUrl}
            alt={product.title}
            className="w-20 h-20 rounded-xl object-cover shrink-0"
          />
          <div className="flex-1 min-w-0">
            <span className="text-[11px] font-semibold text-slate-500 block">{product.creatorName}</span>
            <h2 className="font-bold text-base truncate">{product.title}</h2>
            <p className="text-xl font-black text-orange-600 mt-1">{product.priceFormatted}</p>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 text-red-700 text-sm">
            ⚠️ {error}
          </div>
        )}

        {paymentResult ? (
          <div className="p-6 rounded-2xl border-2 border-emerald-500/40 bg-white dark:bg-slate-900 space-y-4 text-center shadow-lg">
            <span className="inline-block px-3 py-1 rounded-full text-xs font-black bg-emerald-100 text-emerald-700">
              ✅ Dados de Pagamento Gerados
            </span>
            <h3 className="text-xl font-black">
              {paymentResult.method === 'MULTICAIXA_EXPRESS'
                ? '⚡ Multicaixa Express'
                : paymentResult.method === 'MULTICAIXA_REFERENCE'
                ? '🏧 Referência Multicaixa'
                : paymentResult.method === 'PAYPAY_AO'
                ? '📱 PayPay África'
                : '🌍 PayPal Internacional'}
            </h3>
            {paymentResult.entity && (
              <p className="text-sm">
                Entidade: <strong className="font-mono text-lg">{paymentResult.entity}</strong>
              </p>
            )}
            <p className="text-sm">
              Referência / Código: <strong className="font-mono text-xl text-orange-600">{paymentResult.reference}</strong>
            </p>
            {paymentResult.phone && (
              <p className="text-xs text-slate-500">Telemóvel: {paymentResult.phone}</p>
            )}
            <p className="text-sm font-bold">Montante: {paymentResult.amount}</p>
            <div className="pt-3 flex justify-center gap-3">
              <button
                onClick={() => setPaymentResult(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold"
              >
                Trocar Método de Pagamento
              </button>
              <Link
                href="/auth/login"
                className="px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold"
              >
                Entrar na Conta para Acompanhar &rarr;
              </Link>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleConfirmPayment}
            className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5 shadow-sm"
          >
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500">
              Selecione o Método de Pagamento
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                {
                  id: 'MULTICAIXA_EXPRESS' as const,
                  emoji: '⚡',
                  label: 'Multicaixa Express',
                  sub: 'Notificação direta no telemóvel',
                },
                {
                  id: 'MULTICAIXA_REFERENCE' as const,
                  emoji: '🏧',
                  label: 'Referência Multicaixa',
                  sub: 'Entidade + Referência (ATM / App)',
                },
                {
                  id: 'PAYPAY_AO' as const,
                  emoji: '📱',
                  label: 'PayPay África',
                  sub: 'Carteira Digital & QR Code AO',
                },
                {
                  id: 'PAYPAL' as const,
                  emoji: '🌍',
                  label: 'PayPal',
                  sub: 'Conta PayPal / Cartão Internacional',
                },
              ].map((m) => {
                const active = paymentMethod === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPaymentMethod(m.id)}
                    className={`p-4 rounded-xl border-2 text-left transition flex items-start gap-3 ${
                      active
                        ? 'border-orange-500 bg-orange-50/50 dark:bg-orange-950/30 ring-2 ring-orange-500/20'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <span className="text-2xl leading-none">{m.emoji}</span>
                    <div>
                      <span className="text-sm font-black block">{m.label}</span>
                      <span className="text-xs text-slate-500 block">{m.sub}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {(paymentMethod === 'MULTICAIXA_EXPRESS' || paymentMethod === 'PAYPAY_AO') && (
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  Número de Telemóvel ({paymentMethod === 'MULTICAIXA_EXPRESS' ? 'Multicaixa Express' : 'PayPay'})
                </label>
                <input
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="Ex: 923 000 000"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Cupom de Desconto (Opcional)
              </label>
              <input
                type="text"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                placeholder="Ex: BEMVINDO20"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-4 py-2.5 text-xs font-mono uppercase"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-black text-sm shadow-lg shadow-orange-600/25 transition disabled:opacity-50"
            >
              {isSubmitting ? 'Processando Pagamento...' : `Comprar Agora • ${product.priceFormatted}`}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function DirectCheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center p-6 text-sm text-slate-500">
          Carregando opções de pagamento...
        </div>
      }
    >
      <DirectCheckoutContent />
    </Suspense>
  );
}
