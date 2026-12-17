'use client';

import React, { use, useEffect, useState } from 'react';
import Link from 'next/link';

interface StorefrontProduct {
  id: string;
  title: string;
  slug: string;
  description: string;
  productType: string;
  coverImageUrl: string | null;
  priceAoaMinor: number;
}

interface StorefrontCreator {
  id: string;
  fullName: string;
  memberSince: string;
}

export default function CreatorBioStorefrontPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [creator, setCreator] = useState<StorefrontCreator | null>(null);
  const [products, setProducts] = useState<StorefrontProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch(`/api/v1/creators/${encodeURIComponent(id)}/storefront`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Loja não encontrada.');
        setCreator(data.creator);
        setProducts(data.products || []);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Erro ao carregar loja.');
      })
      .finally(() => setLoading(false));
  }, [id]);

  const handleCopyStoreLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // ignore
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 text-sm text-slate-500 animate-pulse">
        A carregar vitrine oficial do criador...
      </div>
    );
  }

  if (error || !creator) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center space-y-4">
        <div className="text-4xl">🏪</div>
        <h1 className="text-xl font-black">Vitrine não encontrada</h1>
        <p className="text-sm text-slate-500">{error}</p>
        <Link href="/marketplace" className="px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-black">
          Explorar Hotplace HOT-M →
        </Link>
      </div>
    );
  }

  const initials = creator.fullName
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-10 px-4">
      <div className="max-w-4xl mx-auto space-y-8">
        {/* Cabeçalho estilo Link da Bio */}
        <div className="rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-orange-950 text-white p-8 text-center shadow-2xl border border-orange-500/25 space-y-4">
          <div className="w-20 h-20 rounded-full bg-gradient-to-br from-orange-500 to-amber-400 text-slate-950 font-black text-2xl flex items-center justify-center mx-auto shadow-lg ring-4 ring-orange-500/30">
            {initials || 'H'}
          </div>
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-[10px] font-black uppercase tracking-wider">
              ✅ Criador Oficial Verificado • HOT-M
            </span>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">{creator.fullName}</h1>
            <p className="text-xs text-slate-300">
              {products.length} {products.length === 1 ? 'produto disponível' : 'produtos disponíveis'} • Pagamento seguro Multicaixa Express, Referência, PayPay &amp; PayPal
            </p>
          </div>
          <div className="flex items-center justify-center gap-2.5 flex-wrap pt-1">
            <button
              type="button"
              onClick={handleCopyStoreLink}
              className="px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold backdrop-blur-xs transition"
            >
              {copied ? '✅ Link Copiado!' : '📋 Copiar Link da Bio'}
            </button>
            <Link
              href="/marketplace"
              className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-black transition"
            >
              🔥 Explorar Hotplace
            </Link>
          </div>
        </div>

        {/* Catálogo do Criador */}
        {products.length === 0 ? (
          <div className="p-12 text-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 text-slate-500 text-sm">
            Este criador ainda não publicou produtos nesta vitrine.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {products.map((p) => {
              const priceLabel =
                p.priceAoaMinor === 0
                  ? 'GRÁTIS (0 Kz)'
                  : `${(p.priceAoaMinor / 100).toLocaleString('pt-AO', { maximumFractionDigits: 0 })} Kz`;
              return (
                <Link
                  key={p.id}
                  href={`/p/${p.slug}`}
                  className="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm hover:shadow-xl hover:border-orange-500/60 transition flex flex-col justify-between"
                >
                  <div>
                    <div className="relative h-40 bg-gradient-to-br from-slate-800 to-indigo-950 flex items-center justify-center overflow-hidden">
                      <span className="text-4xl">{p.productType === 'COURSE' ? '🎓' : '📘'}</span>
                      {p.coverImageUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={p.coverImageUrl}
                          alt={p.title}
                          className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition duration-500"
                        />
                      )}
                    </div>
                    <div className="p-4 space-y-1.5">
                      <h2 className="font-black text-base text-slate-900 dark:text-white line-clamp-2 group-hover:text-orange-600 transition">
                        {p.title}
                      </h2>
                      {p.description && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                          {p.description}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="px-4 pb-4 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <span className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                      {priceLabel}
                    </span>
                    <span className="px-3 py-1.5 rounded-xl bg-orange-600 text-white text-xs font-black">
                      Ver Oferta →
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
