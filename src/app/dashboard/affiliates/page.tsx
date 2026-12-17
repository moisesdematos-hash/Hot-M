'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import Link from 'next/link';

interface AffiliateLinkItem {
  id: string;
  programId: string;
  code: string;
  program?: {
    commissionPercentage: number;
    cookieDurationDays: number;
    product?: {
      id: string;
      title: string;
      slug: string;
      coverImageUrl: string | null;
    };
  };
  stats?: {
    conversionsCount: number;
    totalEarningsAmount: string;
    currency: string;
  };
}

interface MarketplaceProgramItem {
  id: string;
  productId: string;
  commissionPercentage: number;
  cookieDurationDays: number;
  product?: {
    id: string;
    title: string;
    slug: string;
    description: string | null;
    coverImageUrl: string | null;
    creatorId?: string;
    priceAmount?: string;
    currency?: string;
  };
}

interface CreatorProductAffiliateItem {
  id: string;
  title: string;
  slug: string;
  status: string;
  coverImageUrl: string | null;
  affiliateProgram: {
    id: string;
    isActive: boolean;
    commissionPercentage: number;
    cookieDurationDays: number;
  } | null;
}

function isVideoCover(url?: string | null): boolean {
  const lower = (url || '').toLowerCase();
  return (
    lower.endsWith('.mp4') ||
    lower.endsWith('.webm') ||
    lower.includes('.mp4?') ||
    lower.includes('.webm?')
  );
}

export default function AffiliateDashboardPage() {
  const [activeTab, setActiveTab] = useState<'links' | 'marketplace' | 'creator' | 'embed'>('links');
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [myLinks, setMyLinks] = useState<AffiliateLinkItem[]>([]);
  const [marketplace, setMarketplace] = useState<MarketplaceProgramItem[]>([]);
  const [creatorProducts, setCreatorProducts] = useState<CreatorProductAffiliateItem[]>([]);
  const [marketSearch, setMarketSearch] = useState('');

  const [isLoading, setIsLoading] = useState(true);
  const [isJoining, setIsJoining] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [marketViewMode, setMarketViewMode] = useState<'MOSAIC' | 'DETAILS'>('MOSAIC');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('hotm_affiliates_market_view_v1');
      if (saved === 'MOSAIC' || saved === 'DETAILS') setMarketViewMode(saved);
    } catch {
      // ignore
    }
  }, []);

  const changeMarketViewMode = (mode: 'MOSAIC' | 'DETAILS') => {
    setMarketViewMode(mode);
    try {
      window.localStorage.setItem('hotm_affiliates_market_view_v1', mode);
    } catch {
      // ignore
    }
  };

  // Producer program editor modal
  const [configProduct, setConfigProduct] = useState<CreatorProductAffiliateItem | null>(null);
  const [configActive, setConfigActive] = useState(true);
  const [configCommission, setConfigCommission] = useState(30);
  const [configCookieDays, setConfigCookieDays] = useState(30);
  const [isSavingConfig, setIsSavingConfig] = useState(false);

  // Embed state
  const [embedCategory, setEmbedCategory] = useState('ALL');
  const [embedType, setEmbedType] = useState('ALL');
  const [embedLimit, setEmbedLimit] = useState('6');
  const [embedTheme, setEmbedTheme] = useState<'light' | 'dark'>('light');
  const [embedRef, setEmbedRef] = useState('');

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [linksRes, marketRes] = await Promise.all([
        fetch('/api/v1/affiliates/links'),
        fetch('/api/v1/affiliates/programs'),
      ]);

      const linksData = await linksRes.json().catch(() => ({}));
      const marketData = await marketRes.json().catch(() => ({}));

      if (linksRes.ok) setMyLinks(linksData.links || []);
      if (marketRes.ok) {
        setMarketplace(marketData.programs || []);
        setCurrentUserId(marketData.currentUserId || null);
        setCreatorProducts(marketData.creatorProducts || []);
      }
    } catch {
      setError('Falha de conexão com o servidor de afiliados');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleJoinProgram(programId: string) {
    setIsJoining(programId);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/v1/affiliates/programs/${programId}/join`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Erro ao afiliar-se ao produto');
      }

      setSuccess('✅ Afiliação realizada com sucesso! Seu link exclusivo /r/ já está pronto.');
      await loadData();
      setActiveTab('links');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Falha na afiliação';
      setError(msg);
    } finally {
      setIsJoining(null);
    }
  }

  async function handleSaveCreatorProgram(e: React.FormEvent) {
    e.preventDefault();
    if (!configProduct) return;
    setIsSavingConfig(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch('/api/v1/affiliates/programs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: configProduct.id,
          isActive: configActive,
          commissionPercentage: Number(configCommission),
          cookieDurationDays: Number(configCookieDays),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao salvar programa de afiliados');

      setSuccess(
        configActive
          ? `🤝 Programa de Afiliados ativado para "${configProduct.title}" (${configCommission}% comissão • ${configCookieDays} dias cookie)!`
          : `⏸️ Programa de Afiliados pausado para "${configProduct.title}".`
      );
      setConfigProduct(null);
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Falha ao salvar configuração');
    } finally {
      setIsSavingConfig(false);
    }
  }

  function handleCopyLink(code: string) {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://hot-m.vercel.app';
    const link = `${origin}/r/${code}`;
    void navigator.clipboard?.writeText(link);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2500);
  }

  function handleShareWhatsApp(item: AffiliateLinkItem) {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://hot-m.vercel.app';
    const link = `${origin}/r/${item.code}`;
    const title = item.program?.product?.title || 'este produto na HOT-M';
    const text = `Recomendo muito *${title}*! Acesso imediato e pagamento seguro via Multicaixa Express aqui: ${link}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  }

  // Summary stats
  const totalConversions = myLinks.reduce((acc, l) => acc + (l.stats?.conversionsCount || 0), 0);
  const totalEarningsAoa = myLinks.reduce((acc, l) => {
    const cur = l.stats?.currency || 'AOA';
    if (cur !== 'AOA') return acc;
    return acc + (parseFloat(l.stats?.totalEarningsAmount || '0') || 0);
  }, 0);
  const maxCookieDays = myLinks.reduce(
    (mx, l) => Math.max(mx, l.program?.cookieDurationDays || 0),
    30
  );

  const filteredMarketplace = useMemo(() => {
    const q = marketSearch.trim().toLowerCase();
    if (!q) return marketplace;
    return marketplace.filter(
      (p) =>
        p.product?.title?.toLowerCase().includes(q) ||
        p.product?.description?.toLowerCase().includes(q)
    );
  }, [marketplace, marketSearch]);

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-8">
      {/* Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-400 mb-1">
            <Link href="/dashboard" className="hover:text-orange-600 transition">
              Painel Geral
            </Link>
            <span>/</span>
            <span className="text-orange-600 font-bold">Afiliados</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">Central de Afiliados</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Divulgue produtos com links seguros /r/, acompanhe ganhos em Kz e ative afiliados nos seus próprios produtos.
          </p>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap rounded-xl bg-slate-100 dark:bg-slate-800 p-1 gap-1">
          <button
            onClick={() => setActiveTab('links')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
              activeTab === 'links'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            🔗 Meus Links ({myLinks.length})
          </button>
          <button
            onClick={() => setActiveTab('marketplace')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
              activeTab === 'marketplace'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            🔥 Mercado ({marketplace.length})
          </button>
          <button
            onClick={() => setActiveTab('creator')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
              activeTab === 'creator'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            🏷️ Meus Produtos ({creatorProducts.length})
          </button>
          <button
            onClick={() => setActiveTab('embed')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
              activeTab === 'embed'
                ? 'bg-orange-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            🔌 Vitrine &amp; API
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 text-sm">
          ⚠️ {error}
        </div>
      )}

      {success && (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 text-sm">
          {success}
        </div>
      )}

      {/* Tab: My Links */}
      {activeTab === 'links' && (
        <div className="space-y-6">
          {/* Performance Overview Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Links Ativos
              </span>
              <div className="text-2xl font-black text-slate-900 dark:text-white">
                {isLoading ? '...' : myLinks.length}
              </div>
              <p className="text-[11px] text-slate-400">Produtos em divulgação</p>
            </div>

            <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Vendas Atribuídas
              </span>
              <div className="text-2xl font-black text-cyan-600 dark:text-cyan-400">
                {isLoading ? '...' : totalConversions}
              </div>
              <p className="text-[11px] text-slate-400">Conversões confirmadas</p>
            </div>

            <div className="p-5 rounded-2xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/40 dark:bg-emerald-950/20 shadow-sm space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                Comissões Ganhas
              </span>
              <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                {isLoading ? '...' : `${totalEarningsAoa.toLocaleString('pt-AO', { minimumFractionDigits: 2 })} Kz`}
              </div>
              <p className="text-[11px] text-emerald-700/70 dark:text-emerald-400/70">
                Creditado no Ledger &amp; Carteira
              </p>
            </div>

            <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Janela de Cookie
              </span>
              <div className="text-2xl font-black text-slate-900 dark:text-white">
                {isLoading ? '...' : `Até ${maxCookieDays} dias`}
              </div>
              <p className="text-[11px] text-slate-400">Cookie seguro HttpOnly + checkout</p>
            </div>
          </div>

          {/* Links Table */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap justify-between items-center gap-2">
              <div>
                <h2 className="font-black text-lg text-slate-900 dark:text-white">Meus Links de Divulgação</h2>
                <p className="text-xs text-slate-500">
                  Cada clique abre diretamente a página completa do produto (/p/[slug]) com o seu rastreio ativo.
                </p>
              </div>
              <button
                onClick={() => setActiveTab('marketplace')}
                className="px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-xs font-bold text-white transition"
              >
                + Explorar Mercado de Afiliação
              </button>
            </div>

            {isLoading ? (
              <div className="py-12 text-center text-sm text-slate-500">Carregando seus links...</div>
            ) : myLinks.length === 0 ? (
              <div className="py-16 text-center text-sm text-slate-500 space-y-3">
                <p>Você ainda não possui nenhum link de afiliação ativo.</p>
                <button
                  onClick={() => setActiveTab('marketplace')}
                  className="inline-block rounded-xl bg-orange-600 px-4 py-2 text-xs font-bold text-white hover:bg-orange-700"
                >
                  Ir para o Mercado de Afiliação
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs uppercase font-bold text-slate-500">
                    <tr>
                      <th className="py-3 px-4">Produto</th>
                      <th className="py-3 px-4">Comissão</th>
                      <th className="py-3 px-4">Link /r/</th>
                      <th className="py-3 px-4">Vendas</th>
                      <th className="py-3 px-4">Ganhos</th>
                      <th className="py-3 px-4 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {myLinks.map((item) => {
                      const prod = item.program?.product;
                      return (
                        <tr key={item.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3">
                              {prod?.coverImageUrl && !isVideoCover(prod.coverImageUrl) ? (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img
                                  src={prod.coverImageUrl}
                                  alt={prod.title}
                                  className="w-10 h-10 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                                />
                              ) : (
                                <span className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-base shrink-0">
                                  📦
                                </span>
                              )}
                              <div>
                                {prod?.slug ? (
                                  <Link
                                    href={`/p/${prod.slug}?ref=${encodeURIComponent(item.code)}`}
                                    target="_blank"
                                    className="font-bold text-slate-900 dark:text-white hover:text-orange-600 transition line-clamp-1"
                                  >
                                    {prod.title} ↗
                                  </Link>
                                ) : (
                                  <span className="font-bold text-slate-900 dark:text-white">Produto</span>
                                )}
                                <span className="text-[11px] text-slate-400 block">
                                  Cookie: {item.program?.cookieDurationDays || 30} dias
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-black bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                              {item.program?.commissionPercentage || 20}%
                            </span>
                          </td>
                          <td className="py-3.5 px-4 font-mono text-xs text-slate-600 dark:text-slate-300">
                            /r/{item.code}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-slate-900 dark:text-white">
                            {item.stats?.conversionsCount || 0}
                          </td>
                          <td className="py-3.5 px-4 font-black text-emerald-600 dark:text-emerald-400">
                            {Number(item.stats?.totalEarningsAmount || 0).toLocaleString('pt-AO', {
                              minimumFractionDigits: 2,
                            })}{' '}
                            {item.stats?.currency === 'AOA' ? 'Kz' : item.stats?.currency || 'Kz'}
                          </td>
                          <td className="py-3.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleCopyLink(item.code)}
                              className="inline-flex items-center rounded-lg bg-orange-50 dark:bg-orange-950/50 px-3 py-1.5 text-xs font-bold text-orange-600 dark:text-orange-400 hover:bg-orange-100 transition"
                            >
                              {copiedCode === item.code ? '✓ Copiado!' : '📋 Copiar'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleShareWhatsApp(item)}
                              className="inline-flex items-center rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white transition"
                            >
                              📲 WhatsApp
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab: Marketplace */}
      {activeTab === 'marketplace' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-black text-xl text-slate-900 dark:text-white">
                Vitrine de Produtos para Afiliação
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Escolha produtos de alta conversão, gere seu link /r/ e ganhe comissões automáticas por venda.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div
                role="group"
                aria-label="Modo de visualização da vitrine de afiliados"
                className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 p-1 gap-1"
              >
                <button
                  type="button"
                  onClick={() => changeMarketViewMode('MOSAIC')}
                  aria-pressed={marketViewMode === 'MOSAIC'}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                    marketViewMode === 'MOSAIC'
                      ? 'bg-orange-600 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  ⊞ Mosaico
                </button>
                <button
                  type="button"
                  onClick={() => changeMarketViewMode('DETAILS')}
                  aria-pressed={marketViewMode === 'DETAILS'}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                    marketViewMode === 'DETAILS'
                      ? 'bg-orange-600 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  ☰ Linhas em Detalhes
                </button>
              </div>
              <input
                type="text"
                value={marketSearch}
                onChange={(e) => setMarketSearch(e.target.value)}
                placeholder="Pesquisar produto para divulgar..."
                className="w-full sm:w-64 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>
          </div>

          {isLoading ? (
            <div className="py-16 text-center text-sm text-slate-500">Carregando vitrine...</div>
          ) : filteredMarketplace.length === 0 ? (
            <div className="py-20 text-center border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl text-sm text-slate-500">
              Nenhum infoproduto encontrado no mercado de afiliação.
            </div>
          ) : marketViewMode === 'MOSAIC' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredMarketplace.map((prog) => {
                const isAlreadyJoined = myLinks.some((l) => l.programId === prog.id);
                const isOwnProduct = Boolean(
                  currentUserId && prog.product?.creatorId === currentUserId
                );
                const priceNum = parseFloat(prog.product?.priceAmount || '0') || 0;
                const estCommissionKz = Math.round((priceNum * prog.commissionPercentage) / 100);
                const coverUrl = prog.product?.coverImageUrl;

                return (
                  <div
                    key={prog.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm hover:shadow-md transition"
                  >
                    <div>
                      <div className="relative h-40 bg-gradient-to-tr from-slate-800 to-slate-900 flex items-center justify-center text-3xl text-white overflow-hidden">
                        <span>📦</span>
                        {coverUrl && !isVideoCover(coverUrl) && (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={coverUrl}
                            alt={prog.product?.title || 'Produto'}
                            className="absolute inset-0 w-full h-full object-cover"
                          />
                        )}
                        {coverUrl && isVideoCover(coverUrl) && (
                          <video
                            src={coverUrl}
                            autoPlay
                            loop
                            muted
                            playsInline
                            className="absolute inset-0 w-full h-full object-cover"
                          />
                        )}
                        <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-600 text-white shadow">
                          {prog.commissionPercentage}% Comissão
                        </span>
                        <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-black/70 text-slate-200">
                          Cookie {prog.cookieDurationDays}d
                        </span>
                      </div>

                      <div className="p-5 space-y-2.5">
                        <h3 className="font-black text-base text-slate-900 dark:text-white line-clamp-1">
                          {prog.product?.title || 'Produto'}
                        </h3>

                        {prog.product?.description && (
                          <p className="text-xs text-slate-500 line-clamp-2">
                            {prog.product.description}
                          </p>
                        )}

                        <div className="pt-2 flex items-center justify-between text-xs border-t border-slate-100 dark:border-slate-800">
                          <div>
                            <span className="text-slate-400 block text-[10px]">Preço Final</span>
                            <span className="font-bold text-slate-900 dark:text-white">
                              {priceNum.toLocaleString('pt-AO', { minimumFractionDigits: 2 })}{' '}
                              {prog.product?.currency === 'AOA' ? 'Kz' : prog.product?.currency || 'Kz'}
                            </span>
                          </div>
                          <div className="text-right">
                            <span className="text-emerald-600 dark:text-emerald-400 block text-[10px] font-bold">
                              Você ganha / venda
                            </span>
                            <span className="font-black text-emerald-600 dark:text-emerald-400 text-sm">
                              ~{estCommissionKz.toLocaleString('pt-AO')}{' '}
                              {prog.product?.currency === 'AOA' ? 'Kz' : prog.product?.currency || 'Kz'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="p-4 pt-0 flex gap-2">
                      {prog.product?.slug && (
                        <Link
                          href={`/p/${prog.product.slug}`}
                          target="_blank"
                          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:border-orange-400 transition shrink-0"
                        >
                          Ver ↗
                        </Link>
                      )}
                      {isOwnProduct ? (
                        <button
                          type="button"
                          onClick={() => setActiveTab('creator')}
                          className="flex-1 rounded-xl bg-slate-100 dark:bg-slate-800 py-2 text-xs font-bold text-slate-600 dark:text-slate-300"
                        >
                          🏷️ Seu Produto (Gerir Comissão)
                        </button>
                      ) : isAlreadyJoined ? (
                        <button
                          type="button"
                          onClick={() => setActiveTab('links')}
                          className="flex-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-300"
                        >
                          ✓ Já Afiliado (Ver Link)
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleJoinProgram(prog.id)}
                          disabled={isJoining === prog.id}
                          className="flex-1 rounded-xl bg-orange-600 py-2 text-xs font-black text-white hover:bg-orange-500 disabled:opacity-50 transition shadow-sm"
                        >
                          {isJoining === prog.id ? 'Gerando link...' : 'Afiliar-se Agora'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden">
              {filteredMarketplace.map((prog) => {
                const isAlreadyJoined = myLinks.some((l) => l.programId === prog.id);
                const isOwnProduct = Boolean(
                  currentUserId && prog.product?.creatorId === currentUserId
                );
                const priceNum = parseFloat(prog.product?.priceAmount || '0') || 0;
                const estCommissionKz = Math.round((priceNum * prog.commissionPercentage) / 100);
                const curLabel = prog.product?.currency === 'AOA' ? 'Kz' : prog.product?.currency || 'Kz';

                return (
                  <div
                    key={prog.id}
                    className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center flex-wrap gap-2">
                        <h3 className="font-black text-sm sm:text-base text-slate-900 dark:text-white">
                          {prog.product?.title || 'Produto'}
                        </h3>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-600 text-white">
                          {prog.commissionPercentage}% Comissão
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          Cookie {prog.cookieDurationDays}d
                        </span>
                      </div>
                      {prog.product?.description && (
                        <p className="text-xs text-slate-500 line-clamp-2">{prog.product.description}</p>
                      )}
                      <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
                        <span className="text-slate-500">
                          Preço: <strong className="text-slate-900 dark:text-white">{priceNum.toLocaleString('pt-AO', { minimumFractionDigits: 2 })} {curLabel}</strong>
                        </span>
                        <span className="text-emerald-600 dark:text-emerald-400 font-black">
                          Ganha ~{estCommissionKz.toLocaleString('pt-AO')} {curLabel} / venda
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {prog.product?.slug && (
                        <Link
                          href={`/p/${prog.product.slug}`}
                          target="_blank"
                          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:border-orange-400 transition"
                        >
                          Ver ↗
                        </Link>
                      )}
                      {isOwnProduct ? (
                        <button
                          type="button"
                          onClick={() => setActiveTab('creator')}
                          className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300"
                        >
                          🏷️ Gerir Comissão
                        </button>
                      ) : isAlreadyJoined ? (
                        <button
                          type="button"
                          onClick={() => setActiveTab('links')}
                          className="px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-xs font-bold text-emerald-700 dark:text-emerald-300"
                        >
                          ✓ Ver Meu Link
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleJoinProgram(prog.id)}
                          disabled={isJoining === prog.id}
                          className="px-4 py-2 rounded-xl bg-orange-600 text-xs font-black text-white hover:bg-orange-500 disabled:opacity-50 transition shadow-sm"
                        >
                          {isJoining === prog.id ? 'Gerando...' : 'Afiliar-se Agora'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab: Creator Affiliate Programs Manager */}
      {activeTab === 'creator' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-black text-xl text-slate-900 dark:text-white">
                🏷️ Meus Produtos Abertos para Afiliados
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Ative a afiliação nos seus produtos e defina a comissão (%) para que centenas de afiliados vendam por si.
              </p>
            </div>
            <Link
              href="/dashboard/products/new"
              className="px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold self-start"
            >
              + Criar Novo Produto
            </Link>
          </div>

          {creatorProducts.length === 0 ? (
            <div className="p-12 text-center border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl text-sm text-slate-500 space-y-3">
              <p>Você ainda não cadastrou nenhum produto próprio para abrir programa de afiliados.</p>
              <Link
                href="/dashboard/products/new"
                className="inline-block px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold"
              >
                Cadastrar Meu Primeiro Produto →
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {creatorProducts.map((prod) => {
                const prog = prod.affiliateProgram;
                const isActive = Boolean(prog?.isActive);
                return (
                  <div
                    key={prod.id}
                    className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-4 shadow-sm"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            isActive
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          {isActive ? '● Afiliação Ativa' : '○ Afiliação Inativa'}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">{prod.status}</span>
                      </div>
                      <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">
                        {prod.title}
                      </h3>
                      <p className="text-xs text-slate-500">
                        {prog
                          ? `Comissão: ${prog.commissionPercentage}% • Cookie: ${prog.cookieDurationDays} dias`
                          : 'Ainda sem programa configurado — ative com 1 clique.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setConfigProduct(prod);
                        setConfigActive(prog ? prog.isActive : true);
                        setConfigCommission(prog?.commissionPercentage ?? 30);
                        setConfigCookieDays(prog?.cookieDurationDays ?? 30);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-orange-600 hover:opacity-90 text-white text-xs font-bold shrink-0 transition"
                    >
                      {prog ? '⚙️ Gerir' : '🚀 Ativar'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab: Vitrine Incorporável & API Pública HOT-M (Motor 5) */}
      {activeTab === 'embed' && (() => {
        const origin = typeof window !== 'undefined' ? window.location.origin : 'https://hot-m.vercel.app';
        const effectiveRef = embedRef.trim() || myLinks[0]?.code || '';
        const query = new URLSearchParams({
          category: embedCategory,
          type: embedType,
          limit: embedLimit,
          theme: embedTheme,
          ...(effectiveRef ? { ref: effectiveRef } : {}),
        }).toString();

        const embedUrl = `${origin}/embed/hotplace?${query}`;
        const apiUrl = `${origin}/api/v1/marketplace?${query}`;
        const iframeSnippet = `<iframe src="${embedUrl}" width="100%" height="720" style="border:0;border-radius:16px;overflow:hidden;" loading="lazy" title="Vitrine Oficial HOT-M"></iframe>`;

        return (
          <div className="space-y-6">
            <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5 shadow-sm">
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-orange-600">
                  🔌 Motor 5 • Distribuição Externa &amp; Parceiros
                </span>
                <h2 className="text-xl font-black text-slate-900 dark:text-white mt-0.5">
                  Vitrine Incorporável HOT-M &amp; API Pública (CORS Ativo)
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Incorpore a prateleira do Hotplace em qualquer blog, jornal online, site parceiro ou app móvel com atribuição automática do seu código de afiliado.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
                <div>
                  <label className="block font-bold mb-1">Nicho</label>
                  <select
                    value={embedCategory}
                    onChange={(e) => setEmbedCategory(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2"
                  >
                    <option value="ALL">Todos os Nichos</option>
                    <option value="BUSINESS">Negócios</option>
                    <option value="MARKETING">Marketing &amp; Vendas</option>
                    <option value="FINANCE">Finanças</option>
                    <option value="TECH">Tecnologia &amp; IA</option>
                    <option value="EDUCATION">Idiomas &amp; Educação</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">Formato</label>
                  <select
                    value={embedType}
                    onChange={(e) => setEmbedType(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2"
                  >
                    <option value="ALL">Todos</option>
                    <option value="BUNDLE">📦 Combos</option>
                    <option value="FREE">🎁 Grátis (0 Kz)</option>
                    <option value="AI_AGENT">🤖 Agentes IA &amp; Skills</option>
                    <option value="TEMPLATE">🧩 Templates &amp; Kits</option>
                    <option value="COURSE">🎓 Cursos</option>
                    <option value="DIGITAL_DOWNLOAD">📘 E-books</option>
                    <option value="SAAS">🚀 SaaS</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">Qtd. Produtos</label>
                  <select
                    value={embedLimit}
                    onChange={(e) => setEmbedLimit(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2"
                  >
                    <option value="3">3 produtos</option>
                    <option value="6">6 produtos</option>
                    <option value="9">9 produtos</option>
                    <option value="12">12 produtos</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">Tema Visual</label>
                  <select
                    value={embedTheme}
                    onChange={(e) => setEmbedTheme(e.target.value as 'light' | 'dark')}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2"
                  >
                    <option value="light">☀️ Claro</option>
                    <option value="dark">🌙 Escuro</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">Seu Código Afiliado</label>
                  <input
                    type="text"
                    placeholder={myLinks[0]?.code || 'Ex: aff_abc123'}
                    value={embedRef}
                    onChange={(e) => setEmbedRef(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2"
                  />
                </div>
              </div>

              {/* Código HTML iframe */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    1. Código HTML para colar em qualquer Site / Blog (1 linha):
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(iframeSnippet);
                      setCopiedCode('embed-iframe');
                      setTimeout(() => setCopiedCode(null), 2000);
                    }}
                    className="px-3 py-1 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold"
                  >
                    {copiedCode === 'embed-iframe' ? '✓ Copiado!' : '📋 Copiar Iframe'}
                  </button>
                </div>
                <pre className="p-3 rounded-xl bg-slate-950 text-emerald-400 text-[11px] overflow-x-auto font-mono">
                  {iframeSnippet}
                </pre>
              </div>

              {/* Endpoint API Pública JSON */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    2. Endpoint JSON Público (para Apps Android/iOS e integrações):
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(apiUrl);
                      setCopiedCode('embed-api');
                      setTimeout(() => setCopiedCode(null), 2000);
                    }}
                    className="px-3 py-1 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-bold"
                  >
                    {copiedCode === 'embed-api' ? '✓ Copiado!' : '📋 Copiar URL da API'}
                  </button>
                </div>
                <pre className="p-3 rounded-xl bg-slate-950 text-sky-400 text-[11px] overflow-x-auto font-mono">
                  GET {apiUrl}
                </pre>
              </div>
            </div>

            {/* Pré-visualização ao vivo do Widget */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900 shadow-sm">
              <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                <span className="font-bold">👁️ Pré-visualização ao Vivo da Vitrine Incorporável</span>
                <a
                  href={embedUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-orange-600 font-bold hover:underline"
                >
                  Abrir em nova aba &rarr;
                </a>
              </div>
              <iframe
                src={`/embed/hotplace?${query}`}
                className="w-full h-[540px] border-0"
                title="Pré-visualização Vitrine HOT-M"
              />
            </div>
          </div>
        );
      })()}

      {/* Creator Affiliate Program Config Modal */}
      {configProduct && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 border border-slate-200 dark:border-slate-800 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="font-black text-base text-slate-900 dark:text-white">
                🏷️ Programa de Afiliados do Produto
              </h3>
              <button
                type="button"
                onClick={() => setConfigProduct(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveCreatorProgram} className="space-y-4 text-xs">
              <div>
                <span className="text-slate-400 block">Produto</span>
                <span className="text-sm font-black text-slate-900 dark:text-white block">
                  {configProduct.title}
                </span>
              </div>

              <label className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={configActive}
                  onChange={(e) => setConfigActive(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Ativar este produto no Mercado de Afiliação</span>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">Comissão (%)</label>
                  <input
                    type="number"
                    min={5}
                    max={80}
                    required
                    value={configCommission}
                    onChange={(e) => setConfigCommission(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Cookie (dias)</label>
                  <select
                    value={configCookieDays}
                    onChange={(e) => setConfigCookieDays(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-bold"
                  >
                    <option value={7}>7 dias</option>
                    <option value={30}>30 dias</option>
                    <option value={60}>60 dias</option>
                    <option value={90}>90 dias</option>
                  </select>
                </div>
              </div>

              <p className="text-[11px] text-slate-500 leading-relaxed">
                Recomendado para Angola/CPLP: <strong>20% a 40% de comissão</strong> e <strong>30 dias de cookie</strong>. A HOT-M retém 10% de taxa e o restante vai direto para a sua carteira de produtor.
              </p>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConfigProduct(null)}
                  className="px-4 py-2 rounded-xl text-slate-500 hover:text-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSavingConfig}
                  className="px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-black disabled:opacity-50"
                >
                  {isSavingConfig ? 'Guardando...' : 'Guardar Programa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
