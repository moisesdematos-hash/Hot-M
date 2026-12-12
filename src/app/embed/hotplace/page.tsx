'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';

interface EmbedProduct {
  id: string;
  title: string;
  slug: string;
  description: string;
  priceFormatted: string;
  coverImageUrl: string;
  temperature: number;
  isFree?: boolean;
  isBundle?: boolean;
  isSaas?: boolean;
  productType: string;
  checkoutUrl?: string;
}

function EmbedHotplaceContent() {
  const params = useSearchParams();
  const category = params.get('category') || 'ALL';
  const type = params.get('type') || 'ALL';
  const sort = params.get('sort') || 'trending';
  const limit = params.get('limit') || '6';
  const refCode = params.get('ref') || '';
  const theme = params.get('theme') === 'dark' ? 'dark' : 'light';
  const customTitle = params.get('title') || 'Vitrine Oficial HOT-M';

  const [products, setProducts] = useState<EmbedProduct[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const query = new URLSearchParams({
      category,
      type,
      sort,
      limit,
      ...(refCode ? { ref: refCode } : {}),
    });

    fetch(`/api/v1/marketplace?${query.toString()}`)
      .then((r) => r.json())
      .then((data) => {
        if (data?.products) setProducts(data.products);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [category, type, sort, limit, refCode]);

  const isDark = theme === 'dark';

  return (
    <div
      className={`min-h-screen p-4 sm:p-5 font-sans ${
        isDark ? 'bg-slate-950 text-white' : 'bg-slate-50 text-slate-900'
      }`}
    >
      <div className="max-w-5xl mx-auto space-y-4">
        {/* Compact Partner Storefront Header */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-orange-600 to-amber-500 text-white font-black text-sm flex items-center justify-center shadow">
              H
            </span>
            <div>
              <h1 className="text-sm sm:text-base font-black leading-tight">{customTitle}</h1>
              <p className={`text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Pagamentos seguros via Multicaixa Express, Referência, PayPay &amp; PayPal
              </p>
            </div>
          </div>
          <a
            href={refCode ? `/marketplace?ref=${encodeURIComponent(refCode)}` : '/marketplace'}
            target="_blank"
            rel="noreferrer"
            className="text-[11px] font-bold text-orange-600 hover:underline"
          >
            Ver catálogo completo &rarr;
          </a>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className={`h-60 rounded-2xl animate-pulse ${
                  isDark ? 'bg-slate-900' : 'bg-slate-200'
                }`}
              />
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 rounded-2xl border border-dashed border-slate-300">
            Nenhum produto encontrado para este filtro.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {products.map((item) => {
              const targetUrl =
                item.checkoutUrl ||
                `/checkout/direct?productId=${encodeURIComponent(item.id)}${
                  refCode ? `&ref=${encodeURIComponent(refCode)}` : ''
                }`;
              return (
                <div
                  key={item.id}
                  className={`rounded-2xl border overflow-hidden flex flex-col justify-between shadow-sm transition hover:shadow-md ${
                    isDark
                      ? 'bg-slate-900 border-slate-800'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  <div>
                    <div className="relative h-36 bg-gradient-to-br from-slate-800 to-indigo-950 flex items-center justify-center overflow-hidden">
                      <span className="text-4xl opacity-80">
                        {item.isSaas ? '🚀' : item.productType === 'COURSE' ? '🎓' : '📘'}
                      </span>
                      {item.coverImageUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.coverImageUrl}
                          alt=""
                          loading="lazy"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                          className="absolute inset-0 w-full h-full object-cover"
                        />
                      )}
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/75 text-orange-400 text-[10px] font-black">
                        🔥 {item.temperature}°
                      </span>
                    </div>

                    <div className="p-3.5 space-y-1.5">
                      <h2 className="text-xs sm:text-sm font-black line-clamp-2 leading-snug">
                        {item.title}
                      </h2>
                      <p
                        className={`text-[11px] line-clamp-2 ${
                          isDark ? 'text-slate-400' : 'text-slate-600'
                        }`}
                      >
                        {item.description}
                      </p>
                    </div>
                  </div>

                  <div className="px-3.5 pb-3.5 pt-2 flex items-center justify-between gap-2 border-t border-slate-200/60 dark:border-slate-800">
                    <span className="text-sm font-black text-orange-600">
                      {item.priceFormatted}
                    </span>
                    <a
                      href={targetUrl}
                      target="_blank"
                      rel="noreferrer"
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-black text-white transition ${
                        item.isFree
                          ? 'bg-emerald-600 hover:bg-emerald-500'
                          : 'bg-orange-600 hover:bg-orange-500'
                      }`}
                    >
                      {item.isFree ? '🎁 Grátis' : item.isBundle ? '📦 Combo' : 'Comprar →'}
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export default function EmbedHotplacePage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-slate-500">A carregar Vitrine HOT-M...</div>}>
      <EmbedHotplaceContent />
    </Suspense>
  );
}
