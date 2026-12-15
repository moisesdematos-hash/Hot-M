'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import OfficialTrustBar from '@/components/trust/OfficialTrustBar';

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
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(false);
  const [sessionEmail, setSessionEmail] = useState<string | null>(null);

  // Fast Guest -> Real Account fields (only shown when !isLoggedIn)
  const [authMode, setAuthMode] = useState<'SIGNUP' | 'LOGIN'>('SIGNUP');
  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [buyerPassword, setBuyerPassword] = useState('');

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('MULTICAIXA_EXPRESS');
  const [customerPhone, setCustomerPhone] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadProductAndSession() {
      try {
        const [marketRes, sessionRes] = await Promise.all([
          fetch('/api/v1/marketplace'),
          fetch('/api/v1/auth/session').catch(() => null),
        ]);

        const data = await marketRes.json();
        const found =
          (data.products || []).find((p: DirectProduct) => p.id === productId) ||
          data.products?.[0];
        if (found) setProduct(found);

        if (sessionRes && sessionRes.ok) {
          const sData = await sessionRes.json();
          if (sData?.session?.id) {
            setIsLoggedIn(true);
            setSessionEmail(sData.session.email || null);
          }
        }
      } catch {
        setError('Não foi possível carregar os detalhes do produto.');
      } finally {
        setIsLoading(false);
      }
    }
    void loadProductAndSession();
  }, [productId]);

  async function handleConfirmPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!product) return;
    setError(null);
    setIsSubmitting(true);

    try {
      // 1. Se o visitante ainda não estiver autenticado, cria/entra na conta real em 1 passo
      if (!isLoggedIn) {
        const authRes = await fetch('/api/v1/auth/fast-checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: authMode,
            fullName: authMode === 'SIGNUP' ? buyerName.trim() : undefined,
            email: buyerEmail.trim(),
            password: buyerPassword,
          }),
        });
        const authData = await authRes.json();
        if (!authRes.ok) {
          throw new Error(authData.error || 'Falha ao validar dados da sua conta.');
        }
        setIsLoggedIn(true);
        setSessionEmail(authData.user?.email || buyerEmail.trim());
      }

      // 2. Gera cotação oficial (INV-001) aplicando Cupom real se informado
      const quoteRes = await fetch('/api/v1/marketplace/instant-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: product.id,
          offerId: product.offerId || undefined,
          currency: product.currency || 'AOA',
          couponCode: couponCode.trim() || undefined,
        }),
      });
      const quoteData = await quoteRes.json();
      if (!quoteRes.ok || !quoteData.quoteId) {
        throw new Error(quoteData.error || 'Não foi possível preparar a cotação deste produto.');
      }

      // 3. Cria o Pedido Real no banco de dados (orders + order_items) e segue para /pay/[orderId]
      const urlRef = searchParams.get('ref')?.trim();
      const storedRef =
        typeof window !== 'undefined' ? sessionStorage.getItem('hotm_aff_ref')?.trim() : undefined;
      const affiliateCode = urlRef || storedRef || undefined;

      const orderRes = await fetch('/api/v1/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          quoteId: quoteData.quoteId,
          ...(affiliateCode ? { affiliateCode } : {}),
        }),
      });
      const orderData = await orderRes.json();
      if (!orderRes.ok || !orderData.order?.id) {
        throw new Error(orderData.error || 'Não foi possível criar o seu pedido.');
      }

      const qs = new URLSearchParams({ method: paymentMethod });
      if (customerPhone.trim()) qs.set('phone', customerPhone.trim());
      router.push(`/pay/${orderData.order.id}?${qs.toString()}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao iniciar pagamento. Tente novamente.');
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
            <h1 className="text-2xl font-black mt-1">Checkout Oficial HOT-M</h1>
            <p className="text-xs text-slate-500">
              Entrega automática na sua Biblioteca logo após confirmação do pagamento
            </p>
          </div>
          <span className="px-3 py-1 rounded-full text-[11px] font-black bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
            🔒 Pagamento 100% Seguro
          </span>
        </div>

        {/* Resumo do Produto */}
        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-4 shadow-sm">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={product.coverImageUrl}
            alt={product.title}
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
            className="w-20 h-20 rounded-xl object-cover shrink-0 bg-slate-800"
          />
          <div className="flex-1 min-w-0">
            <span className="text-[11px] font-semibold text-slate-500 block">
              {product.creatorName}
            </span>
            <h2 className="font-bold text-base truncate">{product.title}</h2>
            <p className="text-xl font-black text-orange-600 mt-1">{product.priceFormatted}</p>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 text-red-700 dark:text-red-300 text-sm font-semibold">
            ⚠️ {error}
          </div>
        )}

        <form
          onSubmit={handleConfirmPayment}
          className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-6 shadow-sm"
        >
          {/* Etapa 1: Identificação Rápida do Comprador */}
          {isLoggedIn ? (
            <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 flex items-center justify-between text-xs">
              <span className="text-emerald-800 dark:text-emerald-300 font-semibold">
                ✅ Acesso será entregue na sua conta: <strong>{sessionEmail || 'Autenticada'}</strong>
              </span>
              <Link href="/library" className="text-emerald-700 dark:text-emerald-400 font-bold hover:underline">
                Minha Biblioteca
              </Link>
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  1. Onde devemos entregar o seu acesso?
                </h3>
                <div className="inline-flex rounded-lg bg-slate-200/70 dark:bg-slate-800 p-0.5 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setAuthMode('SIGNUP')}
                    className={`px-2.5 py-1 rounded-md transition ${
                      authMode === 'SIGNUP'
                        ? 'bg-white dark:bg-slate-900 text-orange-600 shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    ✨ Primeira Compra
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthMode('LOGIN')}
                    className={`px-2.5 py-1 rounded-md transition ${
                      authMode === 'LOGIN'
                        ? 'bg-white dark:bg-slate-900 text-orange-600 shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    🔑 Já tenho conta
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {authMode === 'SIGNUP' && (
                  <div className="sm:col-span-2">
                    <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Seu Nome Completo *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={buyerName}
                      onChange={(e) => setBuyerName(e.target.value)}
                      placeholder="Ex: João Manuel"
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm"
                    />
                  </div>
                )}
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Seu Melhor E-mail *
                  </label>
                  <input
                    type="email"
                    required
                    value={buyerEmail}
                    onChange={(e) => setBuyerEmail(e.target.value)}
                    placeholder="seuemail@exemplo.com"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                    {authMode === 'SIGNUP' ? 'Crie uma Senha de Acesso *' : 'Sua Senha *'}
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={buyerPassword}
                    onChange={(e) => setBuyerPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Etapa 2: Método de Pagamento */}
          <div className="space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">
              {isLoggedIn ? 'Selecione o Método de Pagamento' : '2. Selecione o Método de Pagamento'}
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
          </div>

          {(paymentMethod === 'MULTICAIXA_EXPRESS' || paymentMethod === 'PAYPAY_AO') && (
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Número de Telemóvel (
                {paymentMethod === 'MULTICAIXA_EXPRESS' ? 'Multicaixa Express' : 'PayPay'})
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
              placeholder="Ex: VIP15"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-4 py-2.5 text-xs font-mono uppercase"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-black text-sm shadow-lg shadow-orange-600/25 transition disabled:opacity-50"
          >
            {isSubmitting ? 'Criando Pedido Seguro...' : `Comprar Agora • ${product.priceFormatted}`}
          </button>
        </form>

        <OfficialTrustBar productTitle={product.title} />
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
