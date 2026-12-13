'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';

interface WalletSummary {
  planTier: string;
  balanceCredits: number;
  monthlyAllowance: number;
  totalConsumed: number;
  isUnlimited: boolean;
}

interface BillingPlan {
  id: string;
  tier: string;
  kind: 'SUBSCRIPTION' | 'TOPUP';
  name: string;
  priceAoa: number;
  priceLabel: string;
  monthlyCredits: number;
  productId: string | null;
  highlights: string[];
}

export default function DashboardBillingPage() {
  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  const [plans, setPlans] = useState<BillingPlan[]>([]);
  const [ledgerBalance, setLedgerBalance] = useState<string>('0.00');
  const [activatingId, setActivatingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [credRes, balRes] = await Promise.all([
        fetch('/api/v1/ai-studio/credits'),
        fetch('/api/v1/finance/balance?currency=AOA'),
      ]);
      const credData = await credRes.json();
      const balData = await balRes.json();

      if (credRes.ok) {
        setWallet(credData.wallet || null);
        setPlans(credData.plans || []);
      }
      if (balRes.ok && balData.balance) {
        setLedgerBalance(balData.balance.availableAmount || '0.00');
      }
    } catch {
      setError('Falha ao carregar dados de faturação.');
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleActivateWithBalance(plan: BillingPlan) {
    if (
      !window.confirm(
        `Ativar "${plan.name}" (${plan.priceLabel}) usando o seu saldo da carteira HOT-M?\n\nReceberá +${plan.monthlyCredits} créditos de Estúdio IA imediatamente.`
      )
    ) {
      return;
    }

    setActivatingId(plan.id);
    setError(null);
    setSuccess(null);

    try {
      const res = await fetch('/api/v1/billing/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId: plan.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Falha ao ativar plano');
      }
      setSuccess(
        `💎 ${plan.name} ativado com sucesso! +${data.creditsAdded} créditos adicionados à sua conta.`
      );
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao processar ativação.');
    } finally {
      setActivatingId(null);
    }
  }

  const subscriptions = plans.filter((p) => p.kind === 'SUBSCRIPTION');
  const topups = plans.filter((p) => p.kind === 'TOPUP');

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <Link href="/dashboard" className="text-xs font-bold text-orange-600 hover:underline">
            ← Voltar ao Painel Geral
          </Link>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight mt-1">
            💎 Planos HOT-M PRO &amp; Créditos de Estúdio IA
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Escale a produção com Whiteboard Studio 2.0 (4K + Voz Neural HD), Estúdio Editorial e 8 Agentes IA.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="px-4 py-2.5 rounded-2xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/70 dark:bg-indigo-950/30 text-right">
            <span className="text-[10px] font-black uppercase text-indigo-600 block">
              Créditos Estúdio IA ({wallet?.planTier || 'STARTER'})
            </span>
            <span className="text-lg font-black text-slate-900 dark:text-white">
              {wallet?.isUnlimited ? '∞ Ilimitados' : `${wallet?.balanceCredits ?? 30} créditos`}
            </span>
          </div>
          <div className="px-4 py-2.5 rounded-2xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 text-right">
            <span className="text-[10px] font-black uppercase text-emerald-700 block">
              Saldo da Carteira
            </span>
            <span className="text-lg font-black text-emerald-900 dark:text-emerald-200">
              {ledgerBalance} Kz
            </span>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 text-rose-700 dark:text-rose-300 text-sm font-semibold">
          ⚠️ {error}
        </div>
      )}

      {success && (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 text-emerald-700 dark:text-emerald-300 text-sm font-semibold">
          ✅ {success}
        </div>
      )}

      {/* 1. Planos Mensais HOT-M */}
      <section className="space-y-4">
        <h2 className="text-lg font-black">1. Planos Mensais para Criadores &amp; Agências</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {subscriptions.map((plan) => (
            <div
              key={plan.id}
              className={`p-6 rounded-2xl border-2 flex flex-col justify-between space-y-5 ${
                plan.id === 'PRO'
                  ? 'border-orange-500 bg-orange-50/40 dark:bg-orange-950/20 shadow-md ring-2 ring-orange-500/20'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-orange-600 text-white">
                    {plan.id === 'PRO' ? '🔥 Mais Popular' : plan.id === 'STUDIO' ? '👑 Agência' : 'Inicial'}
                  </span>
                  <span className="text-xs font-bold text-slate-500">{plan.monthlyCredits} cr/mês</span>
                </div>
                <h3 className="text-xl font-black">{plan.name}</h3>
                <div className="text-2xl font-black text-orange-600">{plan.priceLabel}</div>
                <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300 pt-2">
                  {plan.highlights.map((h, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="text-emerald-600 font-bold">✓</span>
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {plan.priceAoa === 0 ? (
                <div className="py-2.5 text-center rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-500">
                  Plano Inicial Incluído
                </div>
              ) : (
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={activatingId === plan.id}
                    onClick={() => void handleActivateWithBalance(plan)}
                    className="w-full py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-black transition disabled:opacity-50"
                  >
                    {activatingId === plan.id ? 'A ativar...' : `⚡ Ativar com Saldo (${plan.priceLabel})`}
                  </button>
                  {plan.productId && (
                    <Link
                      href={`/checkout/direct?productId=${plan.productId}`}
                      className="block w-full py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-center text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 transition"
                    >
                      💳 Pagar via Multicaixa / PayPal
                    </Link>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* 2. Recargas Avulsas de Créditos IA */}
      <section className="space-y-4">
        <h2 className="text-lg font-black">2. Recargas Avulsas de Créditos IA (Sem Mensalidade)</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {topups.map((pack) => (
            <div
              key={pack.id}
              className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <span className="text-[10px] font-black uppercase text-indigo-600">
                  ⚡ +{pack.monthlyCredits} Créditos Imediatos
                </span>
                <h3 className="text-base font-black">{pack.name}</h3>
                <p className="text-xs text-slate-500">{pack.highlights.join(' • ')}</p>
              </div>
              <div className="flex flex-col items-end gap-2 shrink-0">
                <span className="text-xl font-black text-slate-900 dark:text-white">{pack.priceLabel}</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={activatingId === pack.id}
                    onClick={() => void handleActivateWithBalance(pack)}
                    className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-orange-600 text-white text-xs font-black transition disabled:opacity-50"
                  >
                    {activatingId === pack.id ? '...' : 'Usar Saldo'}
                  </button>
                  {pack.productId && (
                    <Link
                      href={`/checkout/direct?productId=${pack.productId}`}
                      className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold hover:border-orange-500 transition"
                    >
                      Multicaixa
                    </Link>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
