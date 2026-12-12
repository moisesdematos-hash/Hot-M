'use client';

import React, { useEffect, useState, use } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import OfficialTrustBar from '@/components/trust/OfficialTrustBar';

interface SalesPagePayload {
  product: {
    id: string;
    title: string;
    slug: string;
    description: string | null;
    productType: string;
    coverImageUrl: string;
    creatorName: string;
    offerId: string | null;
    priceFormatted: string;
    currency: string;
  };
  salesPage: {
    headline: string;
    subheadline: string;
    vslVideoUrl: string;
    ctaText: string;
    accentColor: string;
    guaranteeDays: number;
    benefits: string[];
    faq: Array<{ question: string; answer: string }>;
  };
  reviews: Array<{
    id: string;
    author_name: string;
    rating: number;
    comment: string;
  }>;
}

export default function PublicSalesPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const router = useRouter();
  const [data, setData] = useState<SalesPagePayload | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(`/api/v1/sales-pages/${encodeURIComponent(slug)}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Página não encontrada');
        setData(json);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Erro ao carregar página de vendas.');
      } finally {
        setIsLoading(false);
      }
    }
    void load();
  }, [slug]);

  async function handleBuyNow() {
    if (!data?.product.offerId) {
      router.push('/marketplace');
      return;
    }

    setIsCheckingOut(true);
    try {
      const res = await fetch('/api/v1/pricing/quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          offerId: data.product.offerId,
          currency: data.product.currency || 'AOA',
        }),
      });
      const json = await res.json();
      if (res.ok && json.quote?.quoteId) {
        router.push(`/checkout/${json.quote.quoteId}`);
      } else {
        setError(json.error || 'Não foi possível iniciar o checkout.');
      }
    } catch {
      setError('Erro de conexão ao iniciar checkout.');
    } finally {
      setIsCheckingOut(false);
    }
  }

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-400 text-sm">
        Carregando oferta oficial...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-950 text-white p-6 text-center space-y-4">
        <h1 className="text-2xl font-black">Oferta não encontrada</h1>
        <p className="text-sm text-slate-400">{error}</p>
        <Link href="/marketplace" className="text-orange-400 font-bold text-sm hover:underline">
          Explorar o Hotplace HOT-M &rarr;
        </Link>
      </div>
    );
  }

  const { product, salesPage, reviews } = data;
  const accent = salesPage.accentColor || '#ea580c';

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      {/* Top Bar */}
      <header className="border-b border-slate-800/80 py-3 px-4 bg-slate-950/90 backdrop-blur sticky top-0 z-30">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <Link href="/marketplace" className="font-black text-lg tracking-tight text-orange-500">
            HOT-M
          </Link>
          <button
            onClick={handleBuyNow}
            disabled={isCheckingOut}
            style={{ backgroundColor: accent }}
            className="px-4 py-2 rounded-xl text-xs font-black text-white shadow-md hover:opacity-90 transition"
          >
            {isCheckingOut ? 'Abrindo Checkout...' : `Comprar • ${product.priceFormatted}`}
          </button>
        </div>
      </header>

      {/* Hero + VSL */}
      <section className="max-w-4xl mx-auto px-4 pt-12 pb-16 text-center space-y-6">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-white/10 text-orange-300 border border-white/10">
          🇦🇴 Oferta Oficial por {product.creatorName}
        </span>

        <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-tight">
          {salesPage.headline}
        </h1>

        <p className="text-slate-300 text-base sm:text-lg max-w-2xl mx-auto leading-relaxed">
          {salesPage.subheadline}
        </p>

        {/* VSL Video or Cover */}
        <div className="max-w-3xl mx-auto rounded-2xl overflow-hidden border border-slate-800 shadow-2xl bg-slate-900 aspect-video">
          {salesPage.vslVideoUrl ? (
            salesPage.vslVideoUrl.includes('youtube.com') ||
            salesPage.vslVideoUrl.includes('youtu.be') ||
            salesPage.vslVideoUrl.includes('vimeo.com') ? (
              <iframe
                src={
                  salesPage.vslVideoUrl.includes('youtube.com/watch?v=')
                    ? salesPage.vslVideoUrl.replace('watch?v=', 'embed/')
                    : salesPage.vslVideoUrl.includes('youtu.be/')
                    ? salesPage.vslVideoUrl.replace('youtu.be/', 'youtube.com/embed/')
                    : salesPage.vslVideoUrl
                }
                title={product.title}
                className="w-full h-full border-0"
                allowFullScreen
              />
            ) : (
              <video src={salesPage.vslVideoUrl} controls className="w-full h-full object-contain bg-black" />
            )
          ) : (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={product.coverImageUrl}
              alt={product.title}
              className="w-full h-full object-cover"
            />
          )}
        </div>

        {/* Main CTA */}
        <div className="pt-4 space-y-3">
          <div className="text-sm text-slate-400">
            Investimento Único:{' '}
            <strong className="text-2xl font-black text-white">{product.priceFormatted}</strong>
          </div>
          <button
            onClick={handleBuyNow}
            disabled={isCheckingOut}
            style={{ backgroundColor: accent }}
            className="w-full sm:w-auto px-10 py-4 rounded-2xl text-base font-black text-white shadow-xl hover:opacity-95 transition"
          >
            {isCheckingOut ? 'Preparando Checkout Seguro...' : `🚀 ${salesPage.ctaText}`}
          </button>
          <p className="text-xs text-slate-400">
            ✓ Pagamento Instantâneo Multicaixa Express / ATM &bull; ✓ Garantia de {salesPage.guaranteeDays} dias
          </p>
        </div>
      </section>

      {/* Benefits */}
      {salesPage.benefits.length > 0 && (
        <section className="border-t border-slate-800/80 bg-slate-900/50 py-14 px-4">
          <div className="max-w-4xl mx-auto space-y-6">
            <h2 className="text-2xl font-black text-center">O que você vai receber hoje</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {salesPage.benefits.map((b, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-xl bg-slate-900 border border-slate-800 flex items-start gap-3"
                >
                  <span className="text-emerald-400 font-black text-lg">✓</span>
                  <span className="text-sm text-slate-200 leading-relaxed">{b}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Verified Reviews */}
      {reviews.length > 0 && (
        <section className="max-w-4xl mx-auto py-14 px-4 space-y-6">
          <h2 className="text-2xl font-black text-center">⭐ Avaliações de Compradores Verificados</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {reviews.map((r) => (
              <div key={r.id} className="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm">{r.author_name}</span>
                  <span className="text-amber-400 text-xs">{'★'.repeat(r.rating)}</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{r.comment}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* FAQ */}
      {salesPage.faq.length > 0 && (
        <section className="border-t border-slate-800/80 py-14 px-4">
          <div className="max-w-3xl mx-auto space-y-4">
            <h2 className="text-2xl font-black text-center mb-6">Perguntas Frequentes</h2>
            {salesPage.faq.map((item, idx) => (
              <div key={idx} className="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-1.5">
                <h3 className="font-bold text-sm text-orange-400">{item.question}</h3>
                <p className="text-xs text-slate-300 leading-relaxed">{item.answer}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Official Trust, WhatsApp Support & Legal Compliance */}
      <section className="max-w-4xl mx-auto px-4 pb-12">
        <OfficialTrustBar
          productTitle={product.title}
          guaranteeDays={salesPage.guaranteeDays}
          variant="dark"
        />
      </section>

      <footer className="border-t border-slate-800 py-8 text-center text-xs text-slate-500">
        HOT-M &bull; Plataforma Oficial de Infoprodutos em Angola &bull; Garantia de {salesPage.guaranteeDays} dias
      </footer>
    </div>
  );
}
