'use client';

import React, { useEffect, useState, useCallback, use } from 'react';
import Link from 'next/link';

interface PlanItem {
  id: string;
  name: string;
  billingInterval: 'MONTHLY' | 'QUARTERLY' | 'ANNUAL';
  priceFormatted: string;
  trialDays: number;
  isActive: boolean;
}

const INTERVAL_LABELS: Record<'MONTHLY' | 'QUARTERLY' | 'ANNUAL', string> = {
  MONTHLY: 'Mensal (30 dias)',
  QUARTERLY: 'Trimestral (90 dias)',
  ANNUAL: 'Anual (365 dias)',
};

export default function ProductSubscriptionsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: productId } = use(params);
  const [productTitle, setProductTitle] = useState('');
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [name, setName] = useState('Clube de Membros VIP');
  const [billingInterval, setBillingInterval] = useState<'MONTHLY' | 'QUARTERLY' | 'ANNUAL'>('MONTHLY');
  const [priceMajor, setPriceMajor] = useState('5000');
  const [trialDays, setTrialDays] = useState('0');

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [prodRes, plansRes] = await Promise.all([
        fetch(`/api/v1/products/${productId}`),
        fetch(`/api/v1/products/${productId}/subscriptions`),
      ]);
      const prodData = await prodRes.json();
      if (prodRes.ok && prodData.product) setProductTitle(prodData.product.title);

      const plansData = await plansRes.json();
      if (plansRes.ok) setPlans(plansData.plans || []);
    } catch {
      setError('Falha ao carregar planos.');
    } finally {
      setIsLoading(false);
    }
  }, [productId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleCreatePlan(e: React.FormEvent) {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      const res = await fetch(`/api/v1/products/${productId}/subscriptions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          billingInterval,
          priceMajor: Number(priceMajor),
          currency: 'AOA',
          trialDays: Number(trialDays),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao criar plano recorrente');

      setSuccess(`🔄 Plano "${data.plan.name}" (${data.plan.priceFormatted}) criado com sucesso!`);
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao criar plano');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">
      <div>
        <Link href="/dashboard/products" className="text-xs text-orange-600 hover:underline">
          &larr; Voltar aos Produtos
        </Link>
        <h1 className="text-2xl font-black mt-1">🔄 Assinaturas &amp; Clube de Membros</h1>
        <p className="text-sm text-slate-500">
          Configure planos recorrentes (Mensal, Trimestral ou Anual) para <strong>{productTitle || productId}</strong>.
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 text-red-700 text-sm">
          ⚠️ {error}
        </div>
      )}
      {success && (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 text-emerald-700 text-sm">
          ✅ {success}
        </div>
      )}

      <form
        onSubmit={handleCreatePlan}
        className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4"
      >
        <h2 className="font-bold text-base">Novo Plano de Recorrência</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">Nome do Plano *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">Ciclo de Cobrança</label>
            <select
              value={billingInterval}
              onChange={(e) =>
                setBillingInterval(e.target.value as 'MONTHLY' | 'QUARTERLY' | 'ANNUAL')
              }
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            >
              <option value="MONTHLY">Mensal (30 dias)</option>
              <option value="QUARTERLY">Trimestral (90 dias)</option>
              <option value="ANNUAL">Anual (365 dias)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">Valor por Ciclo (Kwanzas)</label>
            <input
              type="number"
              required
              min={500}
              value={priceMajor}
              onChange={(e) => setPriceMajor(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">Dias Grátis de Teste (0 a 30)</label>
            <input
              type="number"
              min={0}
              max={30}
              value={trialDays}
              onChange={(e) => setTrialDays(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="px-6 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-bold transition disabled:opacity-50"
        >
          {isSubmitting ? 'Salvando Plano...' : '+ Criar Plano de Assinatura'}
        </button>
      </form>

      <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
        <h2 className="font-bold text-base">Planos Ativos</h2>
        {isLoading ? (
          <p className="text-sm text-slate-500">Carregando...</p>
        ) : plans.length === 0 ? (
          <p className="text-sm text-slate-500">Nenhum plano de recorrência configurado ainda.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {plans.map((p) => (
              <div
                key={p.id}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm">{p.name}</span>
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
                    {INTERVAL_LABELS[p.billingInterval]}
                  </span>
                </div>
                <p className="text-xl font-black text-orange-600">{p.priceFormatted}</p>
                {p.trialDays > 0 && (
                  <p className="text-xs text-slate-500">Inclui {p.trialDays} dias grátis de teste</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
