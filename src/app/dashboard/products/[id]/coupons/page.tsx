'use client';

import React, { useEffect, useState, useCallback, use } from 'react';
import Link from 'next/link';

interface CouponItem {
  id: string;
  code: string;
  discountType: 'PERCENTAGE' | 'FIXED_AMOUNT';
  discountValue: number;
  currency: string | null;
  maxUses: number | null;
  timesUsed: number;
  validUntil: string | null;
  isActive: boolean;
}

export default function ProductCouponsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: productId } = use(params);
  const [productTitle, setProductTitle] = useState('');
  const [coupons, setCoupons] = useState<CouponItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Form
  const [code, setCode] = useState('');
  const [discountType, setDiscountType] = useState<'PERCENTAGE' | 'FIXED_AMOUNT'>('PERCENTAGE');
  const [discountValue, setDiscountValue] = useState('20');
  const [maxUses, setMaxUses] = useState('');
  const [validUntil, setValidUntil] = useState('');

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [prodRes, coupRes] = await Promise.all([
        fetch(`/api/v1/products/${productId}`),
        fetch(`/api/v1/products/${productId}/coupons`),
      ]);
      const prodData = await prodRes.json();
      if (prodRes.ok && prodData.product) setProductTitle(prodData.product.title);

      const coupData = await coupRes.json();
      if (coupRes.ok) {
        setCoupons(coupData.coupons || []);
      } else {
        setError(coupData.error || 'Erro ao carregar cupons');
      }
    } catch {
      setError('Erro de conexão ao carregar cupons.');
    } finally {
      setIsLoading(false);
    }
  }, [productId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleCreateCoupon(e: React.FormEvent) {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      const res = await fetch(`/api/v1/products/${productId}/coupons`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: code.trim().toUpperCase(),
          discountType,
          discountValue: Number(discountValue),
          currency: 'AOA',
          maxUses: maxUses ? Number(maxUses) : null,
          validUntil: validUntil ? new Date(validUntil).toISOString() : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao criar cupom');

      setSuccess(`🎟️ Cupom ${data.coupon.code} criado com sucesso!`);
      setCode('');
      setMaxUses('');
      setValidUntil('');
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao criar cupom');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleToggle(couponId: string, currentActive: boolean) {
    try {
      await fetch(`/api/v1/products/${productId}/coupons`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ couponId, isActive: !currentActive }),
      });
      await loadData();
    } catch {
      setError('Falha ao atualizar status do cupom.');
    }
  }

  async function handleDelete(couponId: string) {
    if (!confirm('Deseja excluir este cupom permanentemente?')) return;
    try {
      await fetch(`/api/v1/products/${productId}/coupons?couponId=${couponId}`, {
        method: 'DELETE',
      });
      await loadData();
    } catch {
      setError('Falha ao excluir cupom.');
    }
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <Link href="/dashboard/products" className="text-xs text-orange-600 hover:underline">
            &larr; Voltar aos Produtos
          </Link>
          <h1 className="text-2xl font-black mt-1">🎟️ Cupons de Desconto</h1>
          <p className="text-sm text-slate-500">
            Produto: <strong>{productTitle || productId}</strong>
          </p>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-sm">
          ⚠️ {error}
        </div>
      )}
      {success && (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 text-sm">
          ✅ {success}
        </div>
      )}

      {/* Formulário de Criação */}
      <form
        onSubmit={handleCreateCoupon}
        className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4"
      >
        <h2 className="font-bold text-base">Criar Novo Cupom Promocional</h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">Código do Cupom *</label>
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="Ex: LANCAMENTO20"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm font-mono uppercase"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">Tipo de Desconto</label>
            <select
              value={discountType}
              onChange={(e) => setDiscountType(e.target.value as 'PERCENTAGE' | 'FIXED_AMOUNT')}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            >
              <option value="PERCENTAGE">Percentagem (%)</option>
              <option value="FIXED_AMOUNT">Valor Fixo (Kz)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">
              {discountType === 'PERCENTAGE' ? 'Desconto (%)' : 'Valor em Kwanzas (Kz)'}
            </label>
            <input
              type="number"
              required
              min={1}
              max={discountType === 'PERCENTAGE' ? 95 : undefined}
              value={discountValue}
              onChange={(e) => setDiscountValue(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">Limite de Usos (Opcional)</label>
            <input
              type="number"
              min={1}
              value={maxUses}
              onChange={(e) => setMaxUses(e.target.value)}
              placeholder="Ilimitado se deixar vazio"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">Válido Até (Opcional)</label>
            <input
              type="datetime-local"
              value={validUntil}
              onChange={(e) => setValidUntil(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="px-6 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-bold transition disabled:opacity-50"
        >
          {isSubmitting ? 'Criando Cupom...' : '+ Criar Cupom'}
        </button>
      </form>

      {/* Lista de Cupons */}
      <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
        <h2 className="font-bold text-base">Cupons Cadastrados</h2>

        {isLoading ? (
          <p className="text-sm text-slate-500">Carregando cupons...</p>
        ) : coupons.length === 0 ? (
          <p className="text-sm text-slate-500">Nenhum cupom cadastrado para este produto.</p>
        ) : (
          <div className="space-y-3">
            {coupons.map((c) => (
              <div
                key={c.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-black text-base text-orange-600">{c.code}</span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        c.isActive
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400'
                          : 'bg-slate-100 text-slate-500 dark:bg-slate-800'
                      }`}
                    >
                      {c.isActive ? 'ATIVO' : 'PAUSADO'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Desconto:{' '}
                    <strong>
                      {c.discountType === 'PERCENTAGE'
                        ? `${c.discountValue}%`
                        : `${(c.discountValue / 100).toLocaleString('pt-AO')} Kz`}
                    </strong>{' '}
                    &bull; Usos: {c.timesUsed}
                    {c.maxUses ? ` / ${c.maxUses}` : ' (ilimitado)'}
                    {c.validUntil && ` • Expira em ${new Date(c.validUntil).toLocaleDateString('pt-AO')}`}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleToggle(c.id, c.isActive)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {c.isActive ? 'Pausar' : 'Ativar'}
                  </button>
                  <button
                    onClick={() => handleDelete(c.id)}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                  >
                    Excluir
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
