'use client';

import React, { useCallback, useEffect, useState } from 'react';
import type {
  ProductEconomicsReport,
  ReferenceCurrency,
} from '@/modules/analytics/product-economics-service';

interface ProductEconomicsPanelProps {
  currency: ReferenceCurrency;
}

function formatMinor(minor: number | null, currency: ReferenceCurrency): string {
  if (minor === null || !Number.isFinite(minor)) return '—';
  return `${(minor / 100).toLocaleString('pt-AO', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${currency}`;
}

export default function ProductEconomicsPanel({ currency }: ProductEconomicsPanelProps) {
  const [scope, setScope] = useState<'CREATOR' | 'ADMIN'>('CREATOR');
  const [canViewAdminScope, setCanViewAdminScope] = useState(false);
  const [report, setReport] = useState<ProductEconomicsReport | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadEconomics = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/analytics/product-economics?currency=${currency}&scope=${scope}`
      );
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Erro ao carregar Product Economics');
      }
      setReport(json.economics);
      setCanViewAdminScope(Boolean(json.canViewAdminScope));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro de rede ao carregar Product Economics');
    } finally {
      setIsLoading(false);
    }
  }, [currency, scope]);

  useEffect(() => {
    void loadEconomics();
  }, [loadEconomics]);

  return (
    <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-base font-black text-slate-900 dark:text-white">
            💰 Product Economics — Custos Reais de IA &amp; Margem de Contribuição ({currency})
          </h2>
          <p className="text-xs text-slate-500">
            Separa créditos HOT-M consumidos, custos reais vs. estimados de fornecedores de IA e
            margem de contribuição (consulta somente-leitura ao ledger; não representa lucro líquido contabilístico).
          </p>
        </div>

        {canViewAdminScope && (
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200 dark:border-slate-700 self-start">
            <button
              type="button"
              onClick={() => setScope('CREATOR')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                scope === 'CREATOR'
                  ? 'bg-slate-900 text-white dark:bg-orange-600'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Meus Produtos
            </button>
            <button
              type="button"
              onClick={() => setScope('ADMIN')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                scope === 'ADMIN'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Visão Global Admin
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs">
          ⚠️ {error}
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 space-y-1">
          <span className="text-[10px] font-black uppercase text-slate-400">
            Créditos HOT-M Consumidos
          </span>
          <div className="text-xl font-black text-slate-900 dark:text-white">
            {isLoading ? '...' : report?.summary.totalCreditsConsumed ?? 0}
          </div>
          <p className="text-[11px] text-slate-500">
            {report?.summary.totalAiOperations ?? 0} operações IA registadas
          </p>
        </div>

        <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/40 dark:bg-emerald-950/20 space-y-1">
          <span className="text-[10px] font-black uppercase text-emerald-700 dark:text-emerald-400">
            Custo IA Real (ACTUAL)
          </span>
          <div className="text-xl font-black text-emerald-700 dark:text-emerald-400">
            {isLoading ? '...' : formatMinor(report?.summary.totalAiActualCostMinor ?? 0, currency)}
          </div>
          <p className="text-[11px] text-slate-500">Tokens/tarifário histórico confirmado</p>
        </div>

        <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/20 space-y-1">
          <span className="text-[10px] font-black uppercase text-amber-700 dark:text-amber-400">
            Custo IA Estimado
          </span>
          <div className="text-xl font-black text-amber-700 dark:text-amber-400">
            {isLoading
              ? '...'
              : formatMinor(report?.summary.totalAiEstimatedCostMinor ?? 0, currency)}
          </div>
          <p className="text-[11px] text-slate-500">
            {report?.summary.totalAiUnavailableOperations ?? 0} ops sem custo calculável
          </p>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 space-y-1">
          <span className="text-[10px] font-black uppercase text-slate-400">
            Margem de Contribuição
          </span>
          <div className="text-xl font-black text-indigo-600 dark:text-indigo-400">
            {isLoading
              ? '...'
              : formatMinor(report?.summary.totalContributionMarginMinor ?? 0, currency)}
          </div>
          <p className="text-[11px] text-slate-500">
            Receita − custos variáveis identificados
          </p>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 space-y-1">
          <span className="text-[10px] font-black uppercase text-slate-400">
            Margem Incompleta
          </span>
          <div className="text-xl font-black text-orange-600">
            {isLoading ? '...' : report?.summary.productsWithIncompleteMargin ?? 0}
          </div>
          <p className="text-[11px] text-slate-500">
            de {report?.summary.totalProducts ?? 0} produtos analisados
          </p>
        </div>
      </div>

      {/* Unassigned Usage Notice */}
      {report &&
        (report.unassignedUsage.creditsConsumed > 0 ||
          report.unassignedUsage.projectOnlyOperations > 0 ||
          report.unassignedUsage.unattributedOperations > 0) && (
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>Utilização IA não atribuída a produto:</strong>{' '}
              {report.unassignedUsage.projectOnlyOperations} ops em projetos sem produto +{' '}
              {report.unassignedUsage.unattributedOperations} ops gerais ({report.unassignedUsage.creditsConsumed}{' '}
              créditos HOT-M).
            </span>
            <span className="font-mono text-[11px]">
              Real: {formatMinor(report.unassignedUsage.actualCostMinor, currency)} | Est.:{' '}
              {formatMinor(report.unassignedUsage.estimatedCostMinor, currency)}
            </span>
          </div>
        )}

      {/* Per-product table */}
      {isLoading ? (
        <p className="text-xs text-slate-500">A calcular economia por produto...</p>
      ) : !report || report.products.length === 0 ? (
        <p className="text-xs text-slate-500">
          Nenhum produto encontrado para análise económica neste escopo.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] uppercase text-slate-400">
                <th className="py-2.5 pr-3">Produto</th>
                <th className="py-2.5 px-2 text-right">Créditos IA</th>
                <th className="py-2.5 px-2 text-right">Custo IA Real</th>
                <th className="py-2.5 px-2 text-right">Custo IA Est.</th>
                <th className="py-2.5 px-2 text-right">Receita Bruta</th>
                <th className="py-2.5 px-2 text-right">Custos Var.</th>
                <th className="py-2.5 pl-2 text-right">Margem Contrib.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {report.products.map((p) => {
                const variableCosts =
                  p.discountsMinor +
                  p.refundsMinor +
                  p.affiliateCommissionsMinor +
                  p.platformFeesFromLedgerMinor +
                  p.sponsorshipsMinor +
                  p.aiActualCostMinor +
                  p.aiEstimatedCostMinor;
                return (
                  <tr key={p.productId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="py-3 pr-3 font-bold text-slate-900 dark:text-white">
                      <div>{p.productTitle}</div>
                      <div className="text-[10px] font-normal text-slate-500">
                        {p.aiOperationsCount} ops IA
                        {p.aiUnavailableOperations > 0 &&
                          ` · ${p.aiUnavailableOperations} sem custo`}
                      </div>
                    </td>
                    <td className="py-3 px-2 text-right font-mono">{p.creditsConsumed}</td>
                    <td className="py-3 px-2 text-right font-mono text-emerald-700 dark:text-emerald-400">
                      {formatMinor(p.aiActualCostMinor, currency)}
                    </td>
                    <td className="py-3 px-2 text-right font-mono text-amber-700 dark:text-amber-400">
                      {formatMinor(p.aiEstimatedCostMinor, currency)}
                    </td>
                    <td className="py-3 px-2 text-right font-mono">
                      {formatMinor(p.grossRevenueMinor, currency)}
                    </td>
                    <td className="py-3 px-2 text-right font-mono text-slate-500">
                      {formatMinor(variableCosts, currency)}
                    </td>
                    <td className="py-3 pl-2 text-right">
                      {p.marginStatus === 'INCOMPLETE' ? (
                        <span
                          title={p.incompleteReasons.join(' | ')}
                          className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
                        >
                          MARGEM INCOMPLETA
                        </span>
                      ) : (
                        <div className="font-mono font-black text-indigo-700 dark:text-indigo-400">
                          {formatMinor(p.contributionMarginMinor, currency)}
                          {p.contributionMarginPercent !== null && (
                            <span className="ml-1 text-[10px] text-slate-500">
                              ({p.contributionMarginPercent}%)
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Admin Global Breakdown */}
      {report?.adminGlobal && (
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              🛡️ Visão Administrativa Global — Fornecedores &amp; Tarifários ({report.adminGlobal.activeTariffsCount} ativos)
            </h3>
          </div>
          {report.adminGlobal.byProvider.length === 0 ? (
            <p className="text-xs text-slate-500">Sem eventos de custo IA registados globalmente.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {report.adminGlobal.byProvider.map((prov) => (
                <div
                  key={prov.provider}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 text-xs space-y-1"
                >
                  <div className="font-black text-slate-900 dark:text-white">{prov.provider}</div>
                  <div className="text-slate-500">{prov.operations} operações</div>
                  <div className="font-mono text-[11px]">
                    Real: {formatMinor(prov.actualCostMinor, currency)} · Est.:{' '}
                    {formatMinor(prov.estimatedCostMinor, currency)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
