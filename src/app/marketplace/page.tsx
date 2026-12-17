'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { HotplaceMediaPreview } from '@/components/marketplace/HotplaceMediaPreview';
import { HotmSponsoredBanner } from '@/components/ads/HotmSponsoredBanner';
import { UxQuickControls } from '@/components/ux/UxQuickControls';

interface MarketplaceProduct {
  id: string;
  rank?: number;
  title: string;
  slug: string;
  description: string;
  category: string;
  productType: 'COURSE' | 'DIGITAL_DOWNLOAD' | 'SAAS' | 'WEBSITE' | 'AI_AGENT' | 'SUBSCRIPTION';
  isSaas?: boolean;
  isBundle?: boolean;
  isFree?: boolean;
  coverImageUrl: string;
  previewVideoUrl?: string;
  creatorName: string;
  temperature: number;
  blueprintScore?: number;
  salesCount?: number;
  affiliateCommissionPercent?: number;
  affiliateProgramId?: string;
  rating: number;
  reviewCount: number;
  guaranteeDays: number;
  badge?: string;
  priceAmountMinor: string;
  priceFormatted: string;
  currency: string;
  offerId?: string;
  features: string[];
  modulesCount?: number;
  durationHours?: number;
  isCurated?: boolean;
  isSponsored?: boolean;
}

export default function HotplaceMarketplacePage() {
  const router = useRouter();
  const [products, setProducts] = useState<MarketplaceProduct[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedType, setSelectedType] = useState('ALL');
  const [sortBy, setSortBy] = useState('trending');
  const [viewMode, setViewMode] = useState<'MOSAIC' | 'DETAILS'>('MOSAIC');
  const [pageSize, setPageSize] = useState<'12' | '24' | '48' | '100' | 'ALL'>('24');
  const [currentPage, setCurrentPage] = useState(1);
  const [showPageSizeMenu, setShowPageSizeMenu] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<MarketplaceProduct | null>(null);
  const [isProcessingCheckout, setIsProcessingCheckout] = useState<string | null>(null);
  const [freeClaimUpsell, setFreeClaimUpsell] = useState<{
    message: string;
    upsell: { title: string; slug: string; productId: string; priceLabel: string };
  } | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('hotm_marketplace_page_size');
      if (saved === '12' || saved === '24' || saved === '48' || saved === '100' || saved === 'ALL') {
        setPageSize(saved);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, selectedCategory, selectedType, sortBy, pageSize]);

  useEffect(() => {
    async function fetchMarketplaceData() {
      setIsLoading(true);
      try {
        const query = new URLSearchParams({
          search,
          category: selectedCategory,
          type: selectedType,
          sort: sortBy,
        });

        const res = await fetch(`/api/v1/marketplace?${query.toString()}`);
        const data = await res.json();
        if (res.ok) {
          setProducts(data.products || []);
        }
      } catch {
        // Fallback silencioso
      } finally {
        setIsLoading(false);
      }
    }

    const timer = setTimeout(() => {
      fetchMarketplaceData();
    }, 250);

    return () => clearTimeout(timer);
  }, [search, selectedCategory, selectedType, sortBy]);

  const handleBuyProduct = async (product: MarketplaceProduct) => {
    setIsProcessingCheckout(product.id);
    try {
      // Isca Digital Gratuita (0 Kz): libera acesso imediato + mostra Upsell especial!
      if (product.isFree || Number(product.priceAmountMinor) === 0) {
        const freeRes = await fetch('/api/v1/marketplace/claim-free', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ productId: product.id }),
        });
        if (freeRes.status === 401) {
          router.push('/auth/signup?redirect=/marketplace');
          return;
        }
        const freeData = await freeRes.json();
        if (freeRes.ok && freeData.upsell) {
          setFreeClaimUpsell({
            message: freeData.message || 'Material gratuito liberado na sua Biblioteca!',
            upsell: freeData.upsell,
          });
          return;
        }
      }

      const res = await fetch('/api/v1/marketplace/instant-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: product.id,
          offerId: product.offerId || undefined,
          currency: product.currency || 'AOA',
        }),
      });

      const data = await res.json();
      if (res.ok && data.quoteId) {
        router.push(`/checkout/${data.quoteId}`);
        return;
      }

      // Garante redirecionamento imediato para a página de opções de pagamento mesmo sem cotação prévia
      router.push(`/checkout/direct?productId=${encodeURIComponent(product.id)}`);
    } catch {
      router.push(`/checkout/direct?productId=${encodeURIComponent(product.id)}`);
    } finally {
      setIsProcessingCheckout(null);
    }
  };

  const filteredCountText = useMemo(() => {
    if (isLoading) return 'Carregando vitrine...';
    if (products.length === 1) return '1 produto encontrado';
    return `${products.length} produtos disponíveis`;
  }, [isLoading, products.length]);

  const totalProducts = products.length;
  const effectivePageSize = pageSize === 'ALL' ? Math.max(totalProducts, 1) : Number(pageSize);
  const totalPages = Math.max(1, Math.ceil(totalProducts / effectivePageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * effectivePageSize;

  const paginatedProducts = useMemo(() => {
    if (pageSize === 'ALL') return products;
    return products.slice(startIndex, startIndex + effectivePageSize);
  }, [products, pageSize, startIndex, effectivePageSize]);

  const showingFrom = totalProducts === 0 ? 0 : startIndex + 1;
  const showingTo = Math.min(startIndex + paginatedProducts.length, totalProducts);

  const paginationItems = useMemo(() => {
    const items: Array<number | 'ellipsis'> = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) items.push(i);
      return items;
    }
    items.push(1);
    if (safePage > 3) items.push('ellipsis');
    const start = Math.max(2, safePage - 1);
    const end = Math.min(totalPages - 1, safePage + 1);
    for (let i = start; i <= end; i++) items.push(i);
    if (safePage < totalPages - 2) items.push('ellipsis');
    items.push(totalPages);
    return items;
  }, [safePage, totalPages]);

  const handleSelectPageSize = (nextSize: '12' | '24' | '48' | '100' | 'ALL') => {
    setPageSize(nextSize);
    setCurrentPage(1);
    setShowPageSizeMenu(false);
    try {
      window.localStorage.setItem('hotm_marketplace_page_size', nextSize);
    } catch {
      // ignore storage errors
    }
  };

  const handlePageChange = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    setCurrentPage(clamped);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col selection:bg-orange-500 selection:text-white">
      {/* 1. Header / Navbar */}
      <header className="sticky top-0 z-50 w-full border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href="/" className="flex items-center gap-2 font-black text-xl tracking-tight text-orange-600">
              <span className="w-8 h-8 rounded-lg bg-orange-600 text-white flex items-center justify-center font-black text-lg shadow-sm">
                H
              </span>
              <span>HOT-M</span>
            </Link>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => router.back()}
                title="Voltar"
                aria-label="Voltar"
                className="w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-xs font-bold transition"
              >
                ←
              </button>
              <button
                type="button"
                onClick={() => router.forward()}
                title="Avançar"
                aria-label="Avançar"
                className="w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-xs font-bold transition"
              >
                →
              </button>
            </div>

            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-orange-100 dark:bg-orange-950/70 border border-orange-200 dark:border-orange-900 text-orange-700 dark:text-orange-400 text-xs font-black tracking-wide uppercase">
              <span>🔥</span>
              <span>HOTPLACE</span>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm font-semibold text-slate-600 dark:text-slate-400">
            <Link href="/marketplace" className="text-orange-600 dark:text-orange-400 font-bold">
              Explorar Catálogo
            </Link>
            <Link href="/library" className="hover:text-slate-900 dark:hover:text-white transition">
              Meus Cursos (Área do Aluno)
            </Link>
            <Link href="/dashboard/affiliates" className="hover:text-slate-900 dark:hover:text-white transition">
              Mercado de Afiliados
            </Link>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            <UxQuickControls compact />
            <Link
              href="/dashboard/products/new"
              className="hidden sm:inline-flex items-center gap-1 text-xs font-semibold px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition"
            >
              <span>+</span> Vender no Hotplace
            </Link>

            <Link
              href="/dashboard"
              className="text-xs sm:text-sm font-bold px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white shadow-sm transition"
            >
              Painel do Produtor
            </Link>
          </div>
        </div>
      </header>

      {/* 2. Barra Compacta Unificada: Pesquisa + Filtros + Nichos (2 linhas) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-6 w-full space-y-3">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 shadow-sm space-y-2.5">
          {/* Linha 1: Pesquisa + Formato + Ordenação + Mosaico/Detalhes */}
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5">
            <div className="relative flex-1 min-w-0">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm">🔍</span>
              <input
                type="text"
                placeholder="Busque por curso, autor, tema (ex: tráfego, importação, finanças)..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-16 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white dark:focus:bg-slate-900 text-xs sm:text-sm transition"
              />
              {search && (
                <button
                  onClick={() => setSearch('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400 hover:text-slate-600"
                >
                  Limpar
                </button>
              )}
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 text-xs shrink-0">
              <select
                aria-label="Formato do produto"
                value={selectedType}
                onChange={(e) => setSelectedType(e.target.value)}
                className="flex-1 sm:flex-none bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-2 font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500"
              >
                <option value="ALL">Todos os Formatos</option>
                <option value="BUNDLE">📦 Combos / Pacotes</option>
                <option value="FREE">🎁 Grátis (0 Kz)</option>
                <option value="AI_AGENT">🤖 Agentes IA &amp; Skills</option>
                <option value="TEMPLATE">🧩 Templates &amp; Kits</option>
                <option value="COURSE">🎓 Cursos (LMS)</option>
                <option value="DIGITAL_DOWNLOAD">📘 E-books &amp; Arquivos</option>
                <option value="SAAS">🚀 Softwares SaaS</option>
              </select>

              <select
                aria-label="Ordenar produtos"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="flex-1 sm:flex-none bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-2 font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500"
              >
                <option value="trending">🔥 Mais Quentes (°C)</option>
                <option value="bestsellers">🏆 Mais Vendidos</option>
                <option value="rating">⭐ Mais Queridos</option>
                <option value="commission">🤝 Maior Comissão</option>
                <option value="newest">🆕 Mais Recentes</option>
                <option value="price_asc">Menor Preço</option>
                <option value="price_desc">Maior Preço</option>
              </select>

              <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setViewMode('MOSAIC')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition ${
                    viewMode === 'MOSAIC'
                      ? 'bg-orange-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                  title="Vista em Mosaico"
                >
                  ⊞ Mosaico
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('DETAILS')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition ${
                    viewMode === 'DETAILS'
                      ? 'bg-orange-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                  title="Vista em Detalhes"
                >
                  ☰ Detalhes
                </button>
              </div>
            </div>
          </div>

          {/* Linha 2: Chips de Nicho compactos + Contador */}
          <div className="flex items-center justify-between gap-3 pt-1 border-t border-slate-100 dark:border-slate-800/80">
            <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
              {[
                { id: 'ALL', label: '🌟 Todos' },
                { id: 'MARKETING', label: '📈 Marketing' },
                { id: 'BUSINESS', label: '🚀 Negócios' },
                { id: 'FINANCE', label: '💰 Finanças' },
                { id: 'TECH', label: '💻 Tecnologia & IA' },
                { id: 'EDUCATION', label: '📚 Idiomas & Carreiras' },
              ].map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition shrink-0 ${
                    selectedCategory === cat.id
                      ? 'bg-orange-600 text-white shadow-sm'
                      : 'bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <span className="hidden sm:inline-block text-xs font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
              {filteredCountText}
            </span>
          </div>
        </div>

        {/* 3.5. Banner Hero Patrocinado HOT-M Ads (B2B Angola & Lançamentos) */}
        <HotmSponsoredBanner placement="HOTPLACE_HERO" />

        {/* 4. Grid de Produtos do Hotplace */}
        {isLoading ? (
          <div className="py-20 text-center space-y-3">
            <div className="w-10 h-10 border-4 border-orange-500 border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-sm font-semibold text-slate-500">Atualizando produtos do Hotplace...</p>
          </div>
        ) : products.length === 0 ? (
          <div className="py-20 text-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 p-8 space-y-4">
            <div className="text-4xl">🔍</div>
            <h3 className="text-lg font-bold">Nenhum produto encontrado</h3>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              Não encontramos resultados para sua busca ou filtros selecionados. Experimente buscar outro termo.
            </p>
            <button
              onClick={() => {
                setSearch('');
                setSelectedCategory('ALL');
                setSelectedType('ALL');
              }}
              className="px-4 py-2 rounded-lg bg-orange-600 text-white font-semibold text-xs hover:bg-orange-500 transition"
            >
              Resetar Filtros
            </button>
          </div>
        ) : viewMode === 'DETAILS' ? (
          <div className="space-y-4">
            {paginatedProducts.map((item) => (
              <div
                key={item.id}
                className={`rounded-2xl border ${item.isSponsored ? 'border-amber-400 ring-1 ring-amber-400/40' : 'border-slate-200 dark:border-slate-800'} bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm hover:shadow-md transition flex flex-col md:flex-row gap-5 items-start md:items-center`}
              >
                <div className="relative w-full md:w-56 h-36 rounded-xl overflow-hidden bg-gradient-to-br from-slate-800 via-slate-900 to-indigo-950 shrink-0 flex items-center justify-center">
                  <span className="text-4xl opacity-80 select-none">
                    {item.isSaas ? '🚀' : item.productType === 'COURSE' ? '🎓' : '📘'}
                  </span>
                  <HotplaceMediaPreview
                    coverImageUrl={item.coverImageUrl}
                    previewVideoUrl={item.previewVideoUrl}
                    alt={item.title}
                    maxPreviewSeconds={8}
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                  <div className="absolute top-2 left-2 flex items-center gap-1">
                    {item.rank && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-400 text-slate-950">
                        #{item.rank}
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-black/75 text-orange-400">
                      🔥 {item.temperature}°
                    </span>
                  </div>
                </div>

                <div className="flex-1 space-y-2">
                  <div className="flex items-center gap-2 flex-wrap text-[11px] font-bold">
                    <span className="px-2 py-0.5 rounded-full bg-orange-100 dark:bg-orange-950 text-orange-700 dark:text-orange-300">
                      {item.isSaas ? '🚀 SaaS' : item.productType === 'COURSE' ? '🎓 Curso' : '📘 E-book / Digital'}
                    </span>
                    <span className="text-slate-500">Por {item.creatorName}</span>
                    <span className="text-amber-500">⭐ {item.rating}</span>
                    <span className="text-slate-400">&bull; {item.salesCount ?? 0} vendas</span>
                    <span className="text-slate-400">&bull; Blueprint {item.blueprintScore ?? 90}%</span>
                  </div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white">{item.title}</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">{item.description}</p>
                </div>

                <div className="w-full md:w-48 flex flex-row md:flex-col items-center md:items-end justify-between gap-2 shrink-0 border-t md:border-t-0 md:border-l border-slate-100 dark:border-slate-800 pt-3 md:pt-0 md:pl-4">
                  <div className="text-left md:text-right">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Investimento</span>
                    <span className="text-xl font-black text-orange-600">{item.priceFormatted}</span>
                  </div>
                  <div className="flex gap-2 w-auto md:w-full">
                    <button
                      type="button"
                      onClick={() => setSelectedProduct(item)}
                      className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      Detalhes
                    </button>
                    <button
                      type="button"
                      disabled={isProcessingCheckout === item.id}
                      onClick={() => handleBuyProduct(item)}
                      className={`flex-1 px-4 py-2 rounded-xl text-white text-xs font-black transition disabled:opacity-50 ${
                        item.isFree
                          ? 'bg-emerald-600 hover:bg-emerald-700'
                          : 'bg-orange-600 hover:bg-orange-700'
                      }`}
                    >
                      {isProcessingCheckout === item.id
                        ? '...'
                        : item.isFree
                          ? '🎁 Baixar Grátis'
                          : item.isBundle
                            ? '📦 Comprar Combo'
                            : 'Comprar'}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {paginatedProducts.map((item) => (
              <div
                key={item.id}
                className={`group rounded-2xl border ${item.isSponsored ? 'border-amber-400 dark:border-amber-500 ring-2 ring-amber-400/40 shadow-lg shadow-amber-500/10' : 'border-slate-200 dark:border-slate-800'} bg-white dark:bg-slate-900 overflow-hidden shadow-sm hover:shadow-xl hover:border-orange-500/50 dark:hover:border-orange-500/50 transition duration-300 flex flex-col justify-between`}
              >
                <div>
                  {/* Capa com Badge e Temperatura */}
                  <div className="relative h-48 w-full overflow-hidden bg-gradient-to-br from-slate-800 via-slate-900 to-indigo-950 flex items-center justify-center">
                    <span className="text-5xl opacity-80 select-none">
                      {item.isSaas ? '🚀' : item.productType === 'COURSE' ? '🎓' : '📘'}
                    </span>
                    <HotplaceMediaPreview
                      coverImageUrl={item.coverImageUrl}
                      previewVideoUrl={item.previewVideoUrl}
                      alt={item.title}
                      maxPreviewSeconds={8}
                      className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition duration-500"
                    />

                    {/* Posição no Ranking + Temperatura Hotmart */}
                    <div className="absolute top-3 left-3 flex items-center gap-1.5 z-10">
                      {item.rank && (
                        <span
                          className={`px-2 py-1 rounded-full text-[11px] font-black shadow-sm ${
                            item.rank === 1
                              ? 'bg-amber-400 text-slate-950'
                              : item.rank === 2
                              ? 'bg-slate-200 text-slate-900'
                              : item.rank === 3
                              ? 'bg-orange-400 text-slate-950'
                              : 'bg-slate-900/80 text-white backdrop-blur-md'
                          }`}
                        >
                          #{item.rank}
                        </span>
                      )}
                      <div className="px-2.5 py-1 rounded-full text-[11px] font-black bg-black/75 text-orange-400 backdrop-blur-md flex items-center gap-1 shadow-sm">
                        <span>🔥</span>
                        <span>{item.temperature}°</span>
                      </div>
                    </div>

                    {/* Badge do Produto */}
                    {item.badge && (
                      <div className={`absolute top-3 right-3 z-10 px-2.5 py-1 rounded-full text-[10px] font-black shadow-sm ${item.isSponsored ? 'bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 font-black ring-1 ring-white/50' : 'bg-orange-600 text-white'}`}>
                        {item.badge}
                      </div>
                    )}

                    {/* Barra Inferior Limpa (Sem Sobreposição): Formato à esquerda + Vendas/Blueprint à direita */}
                    <div className="absolute bottom-2.5 left-3 right-3 z-10 flex items-center justify-between gap-2 text-[10px] font-bold">
                      <span className="px-2 py-0.5 rounded-md bg-white/95 dark:bg-slate-900/95 text-slate-900 dark:text-white backdrop-blur-sm shadow-sm truncate">
                        {item.isSaas
                          ? '🚀 SaaS Assinatura'
                          : item.productType === 'COURSE'
                          ? '🎓 Curso em Vídeo'
                          : '📖 E-book / Digital'}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-black/75 text-white backdrop-blur-sm whitespace-nowrap">
                        {item.affiliateCommissionPercent
                          ? `🤝 ${item.affiliateCommissionPercent}% Afiliado`
                          : `${item.salesCount ?? 0} vendas • ${item.blueprintScore ?? 90}%`}
                      </span>
                    </div>
                  </div>

                  {/* Detalhes do Produto */}
                  <div className="p-5 space-y-3">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="font-semibold text-slate-600 dark:text-slate-300">
                        {item.creatorName}
                      </span>
                      <div className="flex items-center gap-1 text-amber-500 font-bold">
                        <span>⭐</span>
                        <span>{item.rating}</span>
                        <span className="text-slate-400">({item.reviewCount})</span>
                      </div>
                    </div>

                    <h3 className="font-bold text-base sm:text-lg leading-snug line-clamp-2 text-slate-900 dark:text-white group-hover:text-orange-600 transition">
                      {item.title}
                    </h3>

                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                      {item.description}
                    </p>

                    {/* Features Rápidas */}
                    <ul className="space-y-1 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400">
                      {item.features.slice(0, 2).map((feat, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <span className="text-green-500 font-bold">✓</span>
                          <span className="line-clamp-1">{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Footer do Card com Preço e Botão */}
                <div className="p-5 pt-0 space-y-3">
                  <div className="flex items-baseline justify-between border-t border-slate-100 dark:border-slate-800/80 pt-3">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">
                        Preço Oficial
                      </span>
                      <span className="text-xl font-black text-slate-900 dark:text-white">
                        {item.priceFormatted}
                      </span>
                    </div>

                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded">
                      <span>✓</span> Multicaixa Express
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => setSelectedProduct(item)}
                      className="w-full py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 transition text-center"
                    >
                      Ver Detalhes
                    </button>

                    <button
                      onClick={() => handleBuyProduct(item)}
                      disabled={isProcessingCheckout === item.id}
                      className={`w-full py-2.5 rounded-xl text-xs font-bold text-white shadow-sm transition flex items-center justify-center gap-1.5 ${
                        item.isFree
                          ? 'bg-emerald-600 hover:bg-emerald-500'
                          : 'bg-orange-600 hover:bg-orange-500'
                      }`}
                    >
                      {isProcessingCheckout === item.id ? (
                        <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <>
                          <span>{item.isFree ? '🎁 Baixar Grátis' : item.isBundle ? '📦 Comprar Combo' : 'Comprar'}</span>
                          <span>&rarr;</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 4.5 Barra de Paginação e Quantidade Máxima por Página */}
        {!isLoading && totalProducts > 0 && (
          <div className="pt-4 mt-2 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
            {/* Intervalo visível */}
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              A mostrar <span className="font-bold text-slate-800 dark:text-slate-200">{showingFrom} - {showingTo}</span> de{' '}
              <span className="font-bold text-slate-800 dark:text-slate-200">{totalProducts}</span>
            </p>

            {/* Navegação de Páginas */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => handlePageChange(safePage - 1)}
                disabled={safePage <= 1}
                aria-label="Página anterior"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-35 disabled:pointer-events-none transition"
              >
                ‹
              </button>

              {paginationItems.map((item, idx) =>
                item === 'ellipsis' ? (
                  <span
                    key={`ellipsis-${idx}`}
                    className="w-8 h-8 flex items-center justify-center text-xs font-bold text-slate-400 select-none"
                  >
                    &hellip;
                  </span>
                ) : (
                  <button
                    key={item}
                    type="button"
                    onClick={() => handlePageChange(item)}
                    className={`min-w-[32px] h-8 px-2 rounded-lg text-xs font-bold transition ${
                      item === safePage
                        ? 'bg-orange-600 text-white shadow-sm'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                    }`}
                  >
                    {item}
                  </button>
                )
              )}

              <button
                type="button"
                onClick={() => handlePageChange(safePage + 1)}
                disabled={safePage >= totalPages}
                aria-label="Próxima página"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-35 disabled:pointer-events-none transition"
              >
                ›
              </button>
            </div>

            {/* Seletor de Quantidade por Página (estilo Mostrar 24 / 48 / 100 / Todos) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowPageSizeMenu((prev) => !prev)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-orange-500 transition shadow-xs"
              >
                <span>{pageSize === 'ALL' ? 'Mostrar Todos' : `Mostrar ${pageSize}`}</span>
                <svg className="w-3.5 h-3.5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {showPageSizeMenu && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setShowPageSizeMenu(false)}
                  />
                  <div className="absolute right-0 bottom-full mb-2 w-40 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl py-1.5 z-30">
                    {(
                      [
                        { value: '12', label: 'Mostrar 12' },
                        { value: '24', label: 'Mostrar 24' },
                        { value: '48', label: 'Mostrar 48' },
                        { value: '100', label: 'Mostrar 100' },
                        { value: 'ALL', label: 'Mostrar Todos' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => handleSelectPageSize(opt.value)}
                        className={`w-full px-3.5 py-2 text-left text-xs font-semibold flex items-center justify-between transition ${
                          pageSize === opt.value
                            ? 'text-orange-600 dark:text-orange-400 bg-orange-50/70 dark:bg-orange-950/30 font-bold'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {pageSize === opt.value && <span className="text-orange-600 dark:text-orange-400">✓</span>}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </section>

      {/* 5. Modal Interativo de Detalhes do Produto */}
      {selectedProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 sm:p-8 space-y-6">
            <button
              onClick={() => setSelectedProduct(null)}
              className="absolute top-5 right-5 w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white flex items-center justify-center text-sm font-bold"
            >
              ✕
            </button>

            {/* Top Modal Info */}
            <div className="flex flex-col sm:flex-row items-start gap-5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={selectedProduct.coverImageUrl}
                alt={selectedProduct.title}
                loading="lazy"
                decoding="async"
                className="w-full sm:w-36 h-36 object-cover rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm"
              />
              <div className="space-y-2 flex-1">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-orange-100 dark:bg-orange-950 text-orange-600 dark:text-orange-400">
                    {selectedProduct.category}
                  </span>
                  <span className="text-xs text-amber-500 font-bold">
                    ⭐ {selectedProduct.rating} ({selectedProduct.reviewCount} avaliações)
                  </span>
                </div>
                <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
                  {selectedProduct.title}
                </h2>
                <p className="text-xs text-slate-500">
                  Criado por <strong className="text-slate-800 dark:text-slate-200">{selectedProduct.creatorName}</strong>
                </p>
              </div>
            </div>

            {/* Descrição */}
            <div className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
              <h4 className="font-bold text-slate-900 dark:text-white">Sobre este infoproduto</h4>
              <p className="leading-relaxed">{selectedProduct.description}</p>
            </div>

            {/* O que está incluso */}
            <div className="space-y-3">
              <h4 className="font-bold text-sm text-slate-900 dark:text-white">O que você vai receber:</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {selectedProduct.features.map((feat, idx) => (
                  <div key={idx} className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
                    <span className="text-emerald-500 font-bold text-sm">✓</span>
                    <span className="text-slate-700 dark:text-slate-300">{feat}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Garantia & Pagamento */}
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 flex items-center justify-between text-xs">
              <div className="flex items-center gap-3">
                <span className="text-2xl">🛡️</span>
                <div>
                  <h5 className="font-bold text-amber-900 dark:text-amber-200">
                    Garantia Incondicional de {selectedProduct.guaranteeDays} Dias
                  </h5>
                  <p className="text-amber-700 dark:text-amber-400">
                    Se não ficar satisfeito, devolvemos 100% do seu dinheiro sem burocracia.
                  </p>
                </div>
              </div>
            </div>

            {/* CTA Final do Modal */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div>
                <span className="text-xs text-slate-400 font-semibold block">Valor do Acesso:</span>
                <span className="text-2xl font-black text-slate-900 dark:text-white">
                  {selectedProduct.priceFormatted}
                </span>
              </div>

              <div className="flex items-center gap-3 w-full sm:w-auto">
                <button
                  onClick={() => setSelectedProduct(null)}
                  className="px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Continuar Olhando
                </button>
                <button
                  onClick={() => handleBuyProduct(selectedProduct)}
                  disabled={isProcessingCheckout === selectedProduct.id}
                  className={`flex-1 sm:flex-none px-6 py-3 rounded-xl text-white text-xs font-bold shadow-lg transition flex items-center justify-center gap-2 disabled:opacity-60 ${
                    selectedProduct.isFree
                      ? 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-600/30'
                      : 'bg-orange-600 hover:bg-orange-500 shadow-orange-600/30'
                  }`}
                >
                  {isProcessingCheckout === selectedProduct.id ? (
                    <span>{selectedProduct.isFree ? 'Liberando Acesso...' : 'Abrindo Checkout...'}</span>
                  ) : (
                    <>
                      <span>{selectedProduct.isFree ? '🎁 Baixar Grátis Agora' : selectedProduct.isBundle ? '📦 Comprar Combo' : 'Comprar'}</span>
                      <span>&rarr;</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 6. Banner para Produtores */}
      <section className="bg-slate-900 text-white py-14 mt-12 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-8">
          <div className="space-y-3 max-w-2xl">
            <span className="text-xs font-black tracking-widest text-orange-400 uppercase">
              Para Produtores & Professores
            </span>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
              Coloque seu Produto ou Curso no Hotplace Hoje Mesmo
            </h2>
            <p className="text-slate-400 text-sm">
              Ganhe visibilidade para milhares de compradores em Angola, receba pagamentos por Multicaixa Express sem complicação bancária e conte com um exército de afiliados para acelerar suas vendas.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3 w-full md:w-auto">
            <Link
              href="/dashboard/products/new"
              className="w-full sm:w-auto text-center px-6 py-3.5 rounded-xl bg-orange-600 hover:bg-orange-500 font-bold text-sm text-white shadow-lg transition"
            >
              Publicar Novo Produto
            </Link>
            <Link
              href="/dashboard/affiliates"
              className="w-full sm:w-auto text-center px-5 py-3.5 rounded-xl border border-slate-700 hover:bg-slate-800 font-semibold text-sm text-slate-300 transition"
            >
              Programa de Afiliados
            </Link>
          </div>
        </div>
      </section>

      {/* 7. Footer */}
      <footer className="bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-900 py-8 text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p>© 2026 HOT-M. O Ecossistema Canônico de Infoprodutos e Comércio Digital de Angola.</p>
          <div className="flex items-center gap-4">
            <Link href="/" className="hover:text-orange-600 transition">Início</Link>
            <Link href="/marketplace" className="hover:text-orange-600 transition">Hotplace</Link>
            <Link href="/dashboard" className="hover:text-orange-600 transition">Painel</Link>
            <Link href="/dashboard/support" className="hover:text-orange-600 transition">Suporte</Link>
          </div>
        </div>
      </footer>

      {/* 8. Modal de Acesso Gratuito Liberado + Oferta Especial (Upsell Imediato) */}
      {freeClaimUpsell && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="relative w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 border border-emerald-500/40 shadow-2xl p-6 sm:p-8 space-y-6">
            <button
              type="button"
              onClick={() => setFreeClaimUpsell(null)}
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white flex items-center justify-center text-sm font-bold"
            >
              ✕
            </button>

            <div className="text-center space-y-2">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-3xl shadow-inner">
                🎁
              </div>
              <span className="inline-block px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                Acesso Gratuito Liberado!
              </span>
              <h3 className="text-xl font-black text-slate-900 dark:text-white">
                {freeClaimUpsell.message}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                O seu material gratuito já está disponível na sua Biblioteca pessoal.
              </p>
            </div>

            {/* Bloco de Upsell Especial */}
            <div className="p-5 rounded-2xl bg-gradient-to-br from-orange-50 via-amber-50 to-white dark:from-orange-950/40 dark:via-slate-900 dark:to-slate-900 border-2 border-orange-400/60 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-orange-600 dark:text-orange-400">
                  🔥 Oferta Única de Boas-Vindas (Combo)
                </span>
                <span className="px-2 py-0.5 rounded-full bg-orange-600 text-white text-[10px] font-black">
                  ECONOMIZE ATÉ 55%
                </span>
              </div>
              <h4 className="text-base font-black text-slate-900 dark:text-white leading-snug">
                {freeClaimUpsell.upsell.title}
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Leve o pacote completo agora com desconto exclusivo e pagamento imediato via Multicaixa Express, Referência, PayPay ou PayPal.
              </p>
              <div className="flex items-center justify-between pt-2">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Preço Especial do Combo</span>
                  <span className="text-xl font-black text-orange-600 dark:text-orange-400">
                    {freeClaimUpsell.upsell.priceLabel}
                  </span>
                </div>
                <Link
                  href={`/checkout/direct?productId=${encodeURIComponent(freeClaimUpsell.upsell.productId)}`}
                  className="px-5 py-3 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-black shadow-lg shadow-orange-600/30 transition"
                >
                  Aproveitar Oferta &rarr;
                </Link>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
              <Link
                href="/library"
                className="w-full sm:w-auto text-center px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition"
              >
                📚 Abrir na Minha Biblioteca
              </Link>
              <button
                type="button"
                onClick={() => setFreeClaimUpsell(null)}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                Continuar no Hotplace
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
