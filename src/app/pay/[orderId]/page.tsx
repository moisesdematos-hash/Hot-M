'use client';

import React, { useEffect, useState, use } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';

interface PaymentAttemptData {
  id: string;
  order_id: string;
  provider: string;
  provider_reference: string;
  payment_method: string;
  currency: string;
  instructions: {
    entity?: string;
    reference?: string;
    phone?: string;
    checkoutUrl?: string;
    qrCodePayload?: string;
    gatewayMode?: 'LIVE' | 'SANDBOX';
    note?: string;
    amount?: string;
    expiresAt?: string;
  };
  expires_at: string;
  status: string;
}

const METHOD_META: Record<string, { badge: string; title: string; subtitle: string; icon: string }> = {
  MULTICAIXA_EXPRESS: {
    badge: 'EMIS GPO • Multicaixa Express',
    title: 'Pagamento via Multicaixa Express',
    subtitle: 'Confirme o pagamento diretamente no aplicativo Multicaixa Express',
    icon: '⚡',
  },
  MULTICAIXA_REFERENCE: {
    badge: 'ProxyPay Angola • Referência Multicaixa',
    title: 'Referência Multicaixa Emitida',
    subtitle: 'Pague no Multicaixa Express, Internet Banking ou em qualquer ATM',
    icon: '🏧',
  },
  PAYPAY_AO: {
    badge: 'PayPay África • Carteira Digital AO',
    title: 'Pagamento via PayPay África',
    subtitle: 'Utilize o código ou QR Code no aplicativo PayPay',
    icon: '📱',
  },
  PAYPAL: {
    badge: 'PayPal Internacional • USD / EUR',
    title: 'Pagamento Seguro via PayPal',
    subtitle: 'Conclua o pagamento com a sua conta PayPal ou Cartão Internacional',
    icon: '🌍',
  },
};

export default function PaymentInstructionsPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = use(params);
  const searchParams = useSearchParams();
  const [attempt, setAttempt] = useState<PaymentAttemptData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isCopied, setIsCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadOrInitiatePayment() {
      try {
        let method = searchParams.get('method') || '';
        let phone = searchParams.get('phone') || '';

        if (!method) {
          try {
            const raw = sessionStorage.getItem(`hotm_pay_pref_${orderId}`);
            if (raw) {
              const parsed = JSON.parse(raw) as { paymentMethod?: string; customerPhone?: string };
              method = parsed.paymentMethod || '';
              phone = phone || parsed.customerPhone || '';
            }
          } catch {
            // ignore
          }
        }

        // Se nenhum método específico foi solicitado, tenta reutilizar tentativa existente
        if (!method) {
          const checkRes = await fetch(`/api/v1/payments/${orderId}`);
          const checkData = await checkRes.json();
          if (checkRes.ok && checkData.paymentAttempt) {
            setAttempt(checkData.paymentAttempt);
            setIsLoading(false);
            return;
          }
        }

        const initRes = await fetch('/api/v1/payments/initiate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            orderId,
            paymentMethod: method || 'MULTICAIXA_REFERENCE',
            customerPhone: phone || undefined,
          }),
        });

        const initData = await initRes.json();
        if (initRes.ok) {
          setAttempt(initData.paymentAttempt);
        } else {
          setError(initData.error || 'Falha ao iniciar pagamento');
        }
      } catch {
        setError('Erro de comunicação com o servidor');
      } finally {
        setIsLoading(false);
      }
    }

    void loadOrInitiatePayment();
  }, [orderId, searchParams]);

  const handleCopyReference = () => {
    const ref = attempt?.instructions.reference || attempt?.provider_reference;
    if (ref) {
      void navigator.clipboard.writeText(ref);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    }
  };

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <p className="text-slate-500 animate-pulse">Preparando pagamento seguro...</p>
      </div>
    );
  }

  if (error || !attempt) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <div className="max-w-md rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 p-6 text-center space-y-3">
          <h2 className="text-lg font-bold text-red-600 dark:text-red-400">Erro no Pagamento</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {error || 'Não foi possível carregar os dados.'}
          </p>
          <Link href={`/orders/${orderId}`} className="text-sm text-orange-600 hover:underline inline-block mt-2">
            Voltar ao Pedido
          </Link>
        </div>
      </div>
    );
  }

  const meta = METHOD_META[attempt.payment_method] || METHOD_META.MULTICAIXA_REFERENCE!;
  const rawRef = attempt.instructions.reference || attempt.provider_reference || '';
  const formattedRef =
    attempt.payment_method === 'MULTICAIXA_REFERENCE'
      ? rawRef.replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3')
      : rawRef;
  const entity = attempt.instructions.entity || '99999';
  const amount = attempt.instructions.amount || '0.00';
  const expiresAt = new Date(attempt.expires_at).toLocaleString('pt-AO');

  return (
    <div className="max-w-2xl mx-auto p-6 space-y-6">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-4 text-center">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold uppercase text-orange-700 bg-orange-100 dark:bg-orange-950 dark:text-orange-400 rounded-full mb-2">
          <span>{meta.icon}</span>
          <span>{meta.badge}</span>
        </div>
        <h1 className="text-2xl font-bold tracking-tight">{meta.title}</h1>
        <p className="text-sm text-slate-500">{meta.subtitle}</p>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6 shadow-sm">
        {/* Bloco específico para Referência Multicaixa */}
        {attempt.payment_method === 'MULTICAIXA_REFERENCE' ? (
          <div className="grid grid-cols-2 gap-4 text-center border-b border-slate-100 dark:border-slate-800 pb-6">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
              <span className="text-xs uppercase text-slate-500 font-semibold block">Entidade</span>
              <span className="text-2xl font-mono font-bold text-slate-900 dark:text-slate-100 mt-1 block">
                {entity}
              </span>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
              <span className="text-xs uppercase text-slate-500 font-semibold block">Referência</span>
              <span className="text-2xl font-mono font-bold text-orange-600 mt-1 block">{formattedRef}</span>
              <button
                onClick={handleCopyReference}
                className="text-xs font-semibold text-blue-600 hover:underline mt-1"
              >
                {isCopied ? '✓ Copiado!' : 'Copiar Referência'}
              </button>
            </div>
          </div>
        ) : (
          <div className="p-5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3 text-center">
            <span className="text-xs uppercase font-bold text-slate-500 block">
              Código da Transação ({attempt.provider})
            </span>
            <p className="text-xl font-mono font-black text-orange-600">{formattedRef}</p>
            {attempt.instructions.phone && (
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Telemóvel: <strong>{attempt.instructions.phone}</strong>
              </p>
            )}
            {attempt.instructions.note && (
              <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto">
                {attempt.instructions.note}
              </p>
            )}
            {attempt.instructions.checkoutUrl && (
              <a
                href={attempt.instructions.checkoutUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block px-6 py-3 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-bold shadow-md transition"
              >
                Abrir Gateway Seguro &rarr;
              </a>
            )}
            <button
              onClick={handleCopyReference}
              className="block mx-auto text-xs font-semibold text-blue-600 hover:underline"
            >
              {isCopied ? '✓ Código Copiado!' : 'Copiar Código da Transação'}
            </button>
          </div>
        )}

        <div className="flex justify-between items-center text-sm">
          <span className="text-slate-500">Montante a Pagar:</span>
          <span className="text-lg font-black text-slate-900 dark:text-white">
            {amount} {amount.includes('USD') || amount.includes('EUR') ? '' : attempt.currency}
          </span>
        </div>

        <div className="flex justify-between items-center text-xs text-slate-500">
          <span>Validade do Pagamento:</span>
          <span className="font-semibold">{expiresAt}</span>
        </div>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row gap-3">
          <Link
            href={`/orders/${orderId}`}
            className="flex-1 text-center rounded-xl bg-slate-900 dark:bg-slate-800 text-white py-3 text-xs font-bold hover:bg-slate-800 transition"
          >
            Verificar Estado do Pedido
          </Link>
          <Link
            href="/library"
            className="flex-1 text-center rounded-xl border border-slate-300 dark:border-slate-700 py-3 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            Ir para Minha Biblioteca
          </Link>
        </div>
      </div>
    </div>
  );
}
