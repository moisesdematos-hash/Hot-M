'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';

export interface HotplaceDealItem {
  id: string;
  title: string;
  slug: string;
  category: string;
  productType: string;
  priceFormatted: string;
  coverImageUrl: string;
  creatorName: string;
  rating: number;
  reviewCount: number;
  salesCount?: number;
  temperature: number;
  blueprintScore?: number;
  guaranteeDays: number;
  features: string[];
  isFree?: boolean;
  isBundle?: boolean;
}

function getTimeLeftUntilMidnight(): string {
  const now = new Date();
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  const diffSec = Math.max(0, Math.floor((midnight.getTime() - now.getTime()) / 1000));
  const h = String(Math.floor(diffSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
  const s = String(diffSec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export function HotplaceFlashDealsStrip({
  products,
  onSelectProduct,
}: {
  products: HotplaceDealItem[];
  onSelectProduct: (item: HotplaceDealItem) => void;
}) {
  const [countdown, setCountdown] = useState<string>('--:--:--');

  useEffect(() => {
    setCountdown(getTimeLeftUntilMidnight());
    const timer = window.setInterval(() => {
      setCountdown(getTimeLeftUntilMidnight());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const flashItems = products
    .filter((p) => p.isBundle || p.isFree || p.temperature >= 90)
    .slice(0, 4);

  if (flashItems.length === 0) return null;

  return (
    <section className="rounded-2xl border border-rose-300/60 dark:border-rose-900/60 bg-gradient-to-r from-rose-600/10 via-orange-500/10 to-amber-500/10 dark:from-rose-950/40 dark:via-orange-950/30 dark:to-amber-950/20 p-4 sm:p-5 space-y-3.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-black uppercase tracking-wider shadow-sm">
            ⚡ Ofertas Relâmpago do Dia
          </span>
          <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
            Combos, Iscas 0 Kz e Destaques com procura máxima hoje
          </span>
        </div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-900 text-amber-300 font-mono text-xs font-black shadow-sm self-start sm:self-auto">
          <span>⏱️ Termina em</span>
          <span className="text-white">{countdown}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {flashItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectProduct(item)}
            className="text-left p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-rose-400 hover:shadow-md transition flex items-center gap-3"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={item.coverImageUrl}
              alt={item.title}
              className="w-14 h-14 rounded-lg object-cover shrink-0 bg-slate-800"
            />
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex items-center gap-1">
                <span className="text-[10px] font-black text-rose-600 dark:text-rose-400">
                  {item.isFree ? '🎁 GRÁTIS' : item.isBundle ? '📦 COMBO' : `🔥 ${item.temperature}°`}
                </span>
                <span className="text-[10px] text-amber-500 font-bold">★ {item.rating}</span>
              </div>
              <div className="text-xs font-black text-slate-900 dark:text-white line-clamp-1">
                {item.title}
              </div>
              <div className="text-sm font-black text-orange-600 dark:text-orange-400">
                {item.priceFormatted}
              </div>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}

export function HotplaceCompareModal({
  items,
  onRemove,
  onBuy,
  onClose,
}: {
  items: HotplaceDealItem[];
  onRemove: (id: string) => void;
  onBuy: (item: HotplaceDealItem) => void;
  onClose: () => void;
}) {
  if (items.length === 0) return null;

  return (
    <div
      data-hotm-help-ui="true"
      onClick={onClose}
      className="fixed inset-0 z-[75] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 sm:p-6 space-y-5"
      >
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <h3 className="text-lg font-black text-slate-900 dark:text-white">
              ⚖️ Comparador Lado a Lado ({items.length} produtos)
            </h3>
            <p className="text-xs text-slate-500">
              Compare preço em Kwanzas, nota, vendas, garantia e benefícios antes de escolher.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 font-bold text-sm"
          >
            ✕
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800">
                <th className="p-3 w-36 text-slate-400 uppercase font-black">Critério</th>
                {items.map((item) => (
                  <th key={item.id} className="p-3 min-w-[210px] align-top">
                    <div className="space-y-2">
                      <div className="relative h-28 rounded-xl overflow-hidden bg-slate-800">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.coverImageUrl}
                          alt={item.title}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => onRemove(item.id)}
                          title="Remover da comparação"
                          className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/70 text-white text-[10px] font-bold"
                        >
                          ✕
                        </button>
                      </div>
                      <div className="font-black text-sm text-slate-900 dark:text-white line-clamp-2">
                        {item.title}
                      </div>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              <tr>
                <td className="p-3 font-bold text-slate-500">Preço</td>
                {items.map((item) => (
                  <td key={item.id} className="p-3 text-base font-black text-orange-600">
                    {item.priceFormatted}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-3 font-bold text-slate-500">Avaliação</td>
                {items.map((item) => (
                  <td key={item.id} className="p-3 font-bold text-amber-500">
                    ★★★★★ {item.rating} ({item.reviewCount})
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-3 font-bold text-slate-500">Vendas / Temp.</td>
                {items.map((item) => (
                  <td key={item.id} className="p-3 font-semibold text-slate-700 dark:text-slate-300">
                    {item.salesCount ?? 0}+ vendas • 🔥 {item.temperature}°
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-3 font-bold text-slate-500">Formato</td>
                {items.map((item) => (
                  <td key={item.id} className="p-3 font-semibold">
                    {item.productType}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-3 font-bold text-slate-500">Garantia</td>
                {items.map((item) => (
                  <td key={item.id} className="p-3 font-bold text-emerald-600">
                    🛡️ {item.guaranteeDays} dias
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-3 font-bold text-slate-500">Produtor</td>
                {items.map((item) => (
                  <td key={item.id} className="p-3 font-semibold">
                    ✓ {item.creatorName}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-3 font-bold text-slate-500">Acção</td>
                {items.map((item) => (
                  <td key={item.id} className="p-3">
                    <div className="flex flex-col gap-1.5">
                      <button
                        type="button"
                        onClick={() => onBuy(item)}
                        className="w-full py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-black text-xs"
                      >
                        {item.isFree ? '🎁 Baixar Grátis' : '🛒 Comprar Agora'}
                      </button>
                      <Link
                        href={`/p/${item.slug}`}
                        className="w-full py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-center font-bold text-[11px]"
                      >
                        Ver Página ↗
                      </Link>
                    </div>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
