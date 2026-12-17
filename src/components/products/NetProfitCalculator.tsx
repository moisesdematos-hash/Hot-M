'use client';

import React, { useState } from 'react';

interface NetProfitCalculatorProps {
  priceAoa: number;
  platformFeePercent?: number;
}

export function NetProfitCalculator({
  priceAoa,
  platformFeePercent = 9.9,
}: NetProfitCalculatorProps) {
  const [affiliatePct, setAffiliatePct] = useState(30);
  const safePrice = Number.isFinite(priceAoa) && priceAoa > 0 ? priceAoa : 0;

  const platformFee = Math.round(safePrice * (platformFeePercent / 100));
  const netDirect = Math.max(0, Math.round(safePrice - platformFee));
  const affiliateShare = Math.round(safePrice * (affiliatePct / 100));
  const netWithAffiliate = Math.max(0, Math.round(safePrice - platformFee - affiliateShare));

  const fmt = (val: number) =>
    `${val.toLocaleString('pt-AO', { maximumFractionDigits: 0 })} Kz`;

  return (
    <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 p-3.5 space-y-2.5 text-xs">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="font-black text-emerald-800 dark:text-emerald-300">
          🧮 Calculadora de Lucro Líquido (AOA)
        </span>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          Taxa plataforma: <strong>{platformFeePercent}%</strong>
        </span>
      </div>

      {safePrice === 0 ? (
        <p className="text-[11px] text-slate-600 dark:text-slate-400">
          Preço <strong>0 Kz (Isca Digital Gratuita)</strong> — zero taxas. Ideal para atrair leads e oferecer Upsell!
        </p>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-emerald-200/80 dark:border-emerald-900/50">
              <div className="text-[10px] font-bold uppercase text-slate-400">Venda Directa (Líquido)</div>
              <div className="text-base font-black text-emerald-600 dark:text-emerald-400">
                {fmt(netDirect)}
              </div>
              <div className="text-[10px] text-slate-500">Taxa: -{fmt(platformFee)}</div>
            </div>

            <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-[10px] font-bold uppercase text-slate-400">
                Com Afiliado ({affiliatePct}%)
              </div>
              <div className="text-base font-black text-orange-600 dark:text-orange-400">
                {fmt(netWithAffiliate)}
              </div>
              <div className="text-[10px] text-slate-500">Afiliado recebe: {fmt(affiliateShare)}</div>
            </div>

            <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-center">
              <label className="text-[10px] font-bold uppercase text-slate-400 mb-1">
                Simular Comissão Afiliado
              </label>
              <select
                value={affiliatePct}
                onChange={(e) => setAffiliatePct(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-xs font-bold"
              >
                <option value={20}>20%</option>
                <option value={30}>30% (Padrão)</option>
                <option value={40}>40%</option>
                <option value={50}>50%</option>
                <option value={60}>60%</option>
              </select>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
