'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';

interface CreditWallet {
  planTier: 'STARTER' | 'PRO' | 'AGENCY';
  balanceCredits: number;
  monthlyAllowance: number;
  totalConsumed: number;
  isUnlimited: boolean;
}

interface CreditPlan {
  tier: string;
  name: string;
  priceLabel: string;
  monthlyCredits: number;
  productId: string | null;
  highlights: string[];
}

export default function AiCreditsBanner() {
  const [wallet, setWallet] = useState<CreditWallet | null>(null);
  const [plans, setPlans] = useState<CreditPlan[]>([]);
  const [showModal, setShowModal] = useState(false);

  useEffect(() => {
    fetch('/api/v1/ai-studio/credits')
      .then((r) => r.json())
      .then((data) => {
        if (data?.wallet) setWallet(data.wallet);
        if (Array.isArray(data?.plans)) setPlans(data.plans);
      })
      .catch(() => {});
  }, []);

  if (!wallet) return null;

  return (
    <>
      <div className="p-3.5 rounded-2xl border border-indigo-200 dark:border-indigo-900/60 bg-gradient-to-r from-indigo-50/80 via-white to-orange-50/70 dark:from-indigo-950/40 dark:via-slate-900 dark:to-orange-950/30 flex flex-wrap items-center justify-between gap-3 shadow-sm print:hidden">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-orange-500 text-white flex items-center justify-center text-base font-black shadow">
            {wallet.isUnlimited ? '👑' : '⚡'}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-black text-slate-900 dark:text-white">
                {wallet.isUnlimited
                  ? 'Créditos AI Studio: Ilimitados'
                  : `Saldo AI Studio: ${wallet.balanceCredits} créditos`}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                {wallet.isUnlimited ? 'Admin / Dono' : `Plano ${wallet.planTier}`}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Whiteboard: 3 cr &bull; Capítulo E-book: 5 cr &bull; Kit 360°: 5 cr &bull; Preparar 1-Clique: 15 cr
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/dashboard/billing"
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black shadow-sm transition"
          >
            💎 Planos PRO
          </Link>
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white text-xs font-black shadow-sm transition"
          >
            {wallet.isUnlimited ? '📊 Tabela de Créditos' : '🚀 Recarregar'}
          </button>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="relative w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 sm:p-8 space-y-6">
            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white flex items-center justify-center text-sm font-bold"
            >
              ✕
            </button>

            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-indigo-600">
                ⚡ Motor 8 • Planos &amp; Créditos HOT-M AI Studio
              </span>
              <h3 className="text-2xl font-black text-slate-900 dark:text-white mt-0.5">
                Escale a sua Fábrica de Infoprodutos com IA
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Escolha um plano mensal ou pacote avulso sem fidelidade. Pagamento imediato via Multicaixa Express, Referência, PayPay ou PayPal.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {plans.map((plan) => (
                <div
                  key={plan.name}
                  className={`p-5 rounded-2xl border flex flex-col justify-between space-y-4 ${
                    plan.tier === 'PRO'
                      ? 'border-orange-500 ring-2 ring-orange-500/20 bg-orange-50/40 dark:bg-orange-950/20'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40'
                  }`}
                >
                  <div className="space-y-2">
                    <span className="text-[10px] font-black uppercase tracking-wider text-orange-600">
                      {plan.tier === 'PRO' ? '🔥 Mais Popular' : plan.tier}
                    </span>
                    <h4 className="text-base font-black text-slate-900 dark:text-white">
                      {plan.name}
                    </h4>
                    <div className="text-xl font-black text-slate-900 dark:text-white">
                      {plan.priceLabel}
                    </div>
                    <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 pt-2">
                      {plan.highlights.map((h, i) => (
                        <li key={i} className="flex items-start gap-1.5">
                          <span className="text-emerald-500 font-bold">✓</span>
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {plan.productId ? (
                    <Link
                      href={`/checkout/direct?productId=${encodeURIComponent(plan.productId)}`}
                      className="w-full text-center py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-black transition"
                    >
                      Ativar Agora &rarr;
                    </Link>
                  ) : (
                    <div className="w-full text-center py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold">
                      Plano Gratuito Incluído
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
