'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import ProductSalesChartModal from '@/components/analytics/ProductSalesChartModal';
import ProductEconomicsPanel from '@/components/analytics/ProductEconomicsPanel';

interface ProductPerformanceItem {
  productId: string;
  title: string;
  salesCount: number;
  revenueMinor: string;
}

interface DailyRevenueItem {
  date: string;
  revenueMinor: string;
  orderCount: number;
}

interface CreatorAnalytics {
  currency: string;
  grossRevenueMinor: string;
  grossRevenueMajor: string;
  completedOrders: number;
  totalOrders: number;
  refundedOrders: number;
  refundRatePercent: number;
  averageOrderValueMajor: string;
  productPerformance: ProductPerformanceItem[];
  dailyRevenue: DailyRevenueItem[];
}

export default function CreatorAnalyticsPage() {
  const [currency, setCurrency] = useState<'AOA' | 'USD' | 'EUR'>('AOA');
  const [days, setDays] = useState<number>(30);
  const [data, setData] = useState<CreatorAnalytics | null>(null);
  const [chartProduct, setChartProduct] = useState<{ id: string; title: string } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/analytics/creator?currency=${currency}&days=${days}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao carregar analytics');
      setData(json.analytics);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Falha de conexão com o servidor');
    } finally {
      setIsLoading(false);
    }
  }, [currency, days]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const grossMajorNum = Number(data?.grossRevenueMajor || 0);
  const netEstimated = (grossMajorNum * 0.9).toFixed(2);
  const conversionPct =
    data && data.totalOrders > 0
      ? Math.round((data.completedOrders / data.totalOrders) * 100)
      : 0;

  const maxDaily = Math.max(
    1,
    ...(data?.dailyRevenue || []).map((d) => Number(d.revenueMinor) / 100)
  );

  const totalProdRev = Math.max(
    1,
    ...(data?.productPerformance || []).map((p) => Number(p.revenueMinor) / 100)
  );

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      {/* Executive Header */}
      <div className="rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 text-white p-6 sm:p-8 shadow-2xl border border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Link href="/dashboard" className="hover:text-orange-400 transition">
              Painel
            </Link>
            <span>/</span>
            <span className="text-orange-400 font-bold uppercase tracking-wider">Business Intelligence</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
            📊 Analytics Executivo do Produtor
          </h1>
          <p className="text-xs sm:text-sm text-slate-300">
            Faturação real, receita líquida estimada, curva diária de vendas e ranking de performance por infoproduto/SaaS.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-xl bg-slate-800/90 p-1 border border-slate-700">
            {(['AOA', 'USD', 'EUR'] as const).map((cur) => (
              <button
                key={cur}
                onClick={() => setCurrency(cur)}
                className={`px-3 py-1.5 rounded-lg text-xs font-black transition ${
                  currency === cur
                    ? 'bg-orange-600 text-white shadow'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {cur}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-xl bg-slate-800/90 p-1 border border-slate-700">
            {[7, 30, 90, 365].map((d) => (
              <button
                key={d}
                onClick={() => setDays(d)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  days === d
                    ? 'bg-indigo-600 text-white shadow'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {d}d
              </button>
            ))}
          </div>

          <a
            href={`/api/v1/finance/export-csv?currency=${currency}`}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition"
          >
            📄 Exportar CSV
          </a>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-sm">
          ⚠️ {error}
        </div>
      )}

      {/* 5 Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-1.5">
          <span className="text-[11px] font-black uppercase text-slate-400">Faturação Bruta ({currency})</span>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            {isLoading ? '...' : Number(data?.grossRevenueMajor || 0).toLocaleString('pt-AO', { minimumFractionDigits: 2 })}
          </div>
          <p className="text-[11px] text-slate-500">Volume pago nos últimos {days} dias</p>
        </div>

        <div className="p-5 rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20 shadow-sm space-y-1.5">
          <span className="text-[11px] font-black uppercase text-emerald-700 dark:text-emerald-400">
            Receita Líquida (90%)
          </span>
          <div className="text-2xl font-black text-emerald-700 dark:text-emerald-400">
            {isLoading ? '...' : Number(netEstimated).toLocaleString('pt-AO', { minimumFractionDigits: 2 })} {currency}
          </div>
          <p className="text-[11px] text-slate-500">Após taxa padrão HOT-M (10%)</p>
        </div>

        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-1.5">
          <span className="text-[11px] font-black uppercase text-slate-400">Vendas Concluídas</span>
          <div className="text-2xl font-black text-indigo-600 dark:text-indigo-400">
            {isLoading ? '...' : data?.completedOrders ?? 0}
          </div>
          <p className="text-[11px] text-slate-500">
            De {data?.totalOrders ?? 0} iniciados ({conversionPct}% conversão)
          </p>
        </div>

        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-1.5">
          <span className="text-[11px] font-black uppercase text-slate-400">Ticket Médio (AOV)</span>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            {isLoading ? '...' : Number(data?.averageOrderValueMajor || 0).toLocaleString('pt-AO', { minimumFractionDigits: 2 })} {currency}
          </div>
          <p className="text-[11px] text-slate-500">Valor médio por compra paga</p>
        </div>

        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-1.5">
          <span className="text-[11px] font-black uppercase text-slate-400">Taxa de Reembolso</span>
          <div className="text-2xl font-black text-orange-600">
            {isLoading ? '...' : `${data?.refundRatePercent ?? 0}%`}
          </div>
          <p className="text-[11px] text-slate-500">{data?.refundedOrders ?? 0} devoluções processadas</p>
        </div>
      </div>

      {/* Revenue Timeline Chart */}
      <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              📈 Evolução Temporal de Faturação ({currency})
            </h2>
            <p className="text-xs text-slate-500">Receita diária consolidada a partir de pedidos liquidados</p>
          </div>
          <Link
            href="/dashboard/finance"
            className="text-xs font-bold text-orange-600 hover:underline"
          >
            Ver Extrato Ledger &rarr;
          </Link>
        </div>

        {!data || data.dailyRevenue.length === 0 ? (
          <div className="h-52 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 flex flex-col items-center justify-center text-center p-6 space-y-2">
            <span className="text-2xl">📊</span>
            <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
              Ainda sem vendas liquidadas em {currency} nos últimos {days} dias
            </p>
            <p className="text-xs text-slate-500 max-w-md">
              Assim que o primeiro cliente concluir um pagamento (Multicaixa Express, Referência, PayPay ou PayPal), o gráfico de faturação será atualizado automaticamente aqui.
            </p>
          </div>
        ) : (
          <div className="h-56 flex items-end gap-2 pt-6 pb-2 px-2 overflow-x-auto">
            {data.dailyRevenue.map((day) => {
              const revMajor = Number(day.revenueMinor) / 100;
              const heightPct = Math.max(8, Math.round((revMajor / maxDaily) * 100));
              return (
                <div key={day.date} className="flex-1 min-w-[36px] flex flex-col items-center gap-1.5 group">
                  <span className="text-[10px] font-bold text-slate-500 opacity-0 group-hover:opacity-100 transition whitespace-nowrap">
                    {revMajor.toLocaleString('pt-AO')} {currency}
                  </span>
                  <div className="w-full max-w-[44px] h-36 bg-slate-100 dark:bg-slate-800 rounded-t-xl flex items-end overflow-hidden">
                    <div
                      className="w-full rounded-t-xl bg-gradient-to-t from-orange-600 to-amber-400 transition-all duration-500"
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-mono text-slate-400">
                    {day.date.slice(5)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Product Performance Ranking */}
      <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="text-base font-black text-slate-900 dark:text-white">
            🏆 Desempenho por Infoproduto &amp; SaaS ({data?.productPerformance.length ?? 0})
          </h2>
          <Link
            href="/dashboard/products"
            className="text-xs font-bold text-indigo-600 hover:underline"
          >
            Gerir Catálogo &rarr;
          </Link>
        </div>

        {!data || data.productPerformance.length === 0 ? (
          <p className="text-xs text-slate-500">Nenhum produto cadastrado ainda.</p>
        ) : (
          <div className="space-y-3">
            {data.productPerformance.map((item, idx) => {
              const revMajor = Number(item.revenueMinor) / 100;
              const barPct = revMajor > 0 ? Math.max(6, Math.round((revMajor / totalProdRev) * 100)) : 2;
              return (
                <div
                  key={item.productId}
                  className="p-4 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 space-y-2"
                >
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-2.5">
                      <span className="w-6 h-6 rounded-full bg-slate-900 dark:bg-slate-800 text-white text-[11px] font-black flex items-center justify-center">
                        {idx + 1}
                      </span>
                      <span className="font-bold text-sm text-slate-900 dark:text-white">{item.title}</span>
                    </div>
                    <div className="flex items-center gap-3 text-xs">
                      <span className="text-slate-500 font-semibold">{item.salesCount} vendas</span>
                      <span className="font-black text-emerald-600 dark:text-emerald-400">
                        {revMajor.toLocaleString('pt-AO', { minimumFractionDigits: 2 })} {currency}
                      </span>
                      <button
                        type="button"
                        onClick={() => setChartProduct({ id: item.productId, title: item.title })}
                        className="px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-cyan-600 text-white font-bold text-[11px] hover:opacity-90"
                      >
                        📈 Gráfico
                      </button>
                      <Link
                        href={`/dashboard/products/${item.productId}/edit`}
                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-[11px] hover:border-orange-500"
                      >
                        Editar
                      </Link>
                    </div>
                  </div>
                  <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-orange-500"
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Product Economics — Custos Reais de IA & Margem de Contribuição */}
      <ProductEconomicsPanel currency={currency} />

      {chartProduct && (
        <ProductSalesChartModal
          productId={chartProduct.id}
          productTitle={chartProduct.title}
          onClose={() => setChartProduct(null)}
        />
      )}
    </div>
  );
}
