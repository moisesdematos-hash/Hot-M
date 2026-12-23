'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import ProductSalesChartModal from '@/components/analytics/ProductSalesChartModal';
import { ProductShareModal } from '@/components/products/ProductShareModal';

interface ProductItem {
  id: string;
  title: string;
  slug: string;
  description?: string | null;
  cover_image_url?: string | null;
  asset_file_url?: string | null;
  product_type: string;
  status: string;
  has_active_price?: boolean;
  is_ready_to_publish?: boolean;
  created_at: string;
}

export default function CreatorProductsPage() {
  const router = useRouter();
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [viewMode, setViewMode] = useState<'MOSAIC' | 'DETAILS'>('MOSAIC');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PUBLISHED' | 'IN_CREATION' | 'DRAFT' | 'SUSPENDED'>('ALL');
  const [chartProduct, setChartProduct] = useState<{ id: string; title: string } | null>(null);
  const [shareProduct, setShareProduct] = useState<{ title: string; slug: string } | null>(null);
  const [preparingId, setPreparingId] = useState<string | null>(null);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [openMenuProductId, setOpenMenuProductId] = useState<string | null>(null);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [prepareNotice, setPrepareNotice] = useState<string | null>(null);
  const [batchProgress, setBatchProgress] = useState<{
    running: boolean;
    current: number;
    total: number;
    prepared: number;
    skipped: number;
    failed: number;
    currentTitle: string;
  } | null>(null);
  const stopBatchRef = useRef(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function handleAutoPrepare(productId: string, productTitle: string) {
    if (
      !confirm(
        `Preparar "${productTitle}" automaticamente em 1 clique?\n\nA IA vai:\n1. Criar e publicar a Página de Vendas (/p/[slug])\n2. Gerar a entrega oficial (Agente IA, Template ou E-book ilustrado) e vincular no bucket privado\n3. Ativar o Programa de Afiliados (30%).`
      )
    ) {
      return;
    }
    setPreparingId(productId);
    setError(null);
    setPrepareNotice(null);
    try {
      const idempotencyKey =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? `prep_${crypto.randomUUID()}`
          : `prep_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      const res = await fetch('/api/v1/ai-studio/auto-prepare-product', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({ productId, force: true, enableAffiliate: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao preparar produto');
      setPrepareNotice(data.message || `⚡ "${productTitle}" preparado com sucesso!`);
      if (data.assetPath) {
        setProducts((prev) =>
          prev.map((item) =>
            item.id === productId
              ? { ...item, asset_file_url: data.assetPath, status: 'PUBLISHED' }
              : item
          )
        );
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao preparar produto');
    } finally {
      setPreparingId(null);
    }
  }

  async function handlePublishProduct(productId: string, productTitle: string) {
    setBusyActionId(productId);
    setError(null);
    setPrepareNotice(null);

    try {
      const res = await fetch(`/api/v1/products/${productId}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'PUBLISHED' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Não foi possível publicar o produto');

      setProducts((prev) =>
        prev.map((item) => (item.id === productId ? { ...item, status: 'PUBLISHED' } : item))
      );
      setPrepareNotice(`🚀 "${productTitle}" publicado! A abrir no Hotplace...`);
      router.push('/marketplace');
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao publicar produto');
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } finally {
      setBusyActionId(null);
    }
  }

  async function handleRemoveFromStore(productId: string, productTitle: string) {
    if (
      !confirm(
        `Remover "${productTitle}" da loja pública?\n\nEle deixará de aparecer no HotPlace para novos clientes, mas os compradores atuais mantêm o acesso e você poderá republicá-lo quando quiser.`
      )
    ) {
      return;
    }

    setBusyActionId(productId);
    setError(null);
    setPrepareNotice(null);

    try {
      const res = await fetch(`/api/v1/products/${productId}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'SUSPENDED' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao remover produto da loja');

      setProducts((prev) =>
        prev.map((item) => (item.id === productId ? { ...item, status: 'SUSPENDED' } : item))
      );
      setPrepareNotice(`📦 "${productTitle}" foi removido da loja pública (pausado).`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao remover produto da loja');
    } finally {
      setBusyActionId(null);
    }
  }

  async function handleDuplicateProduct(productId: string, productTitle: string) {
    setBusyActionId(productId);
    setError(null);
    setPrepareNotice(null);

    try {
      const res = await fetch(`/api/v1/products/${productId}/duplicate`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Não foi possível duplicar o produto');

      if (data.product) {
        setProducts((prev) => [data.product as ProductItem, ...prev]);
      }
      setPrepareNotice(data.message || `📋 "${productTitle}" duplicado com sucesso!`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao duplicar produto');
    } finally {
      setBusyActionId(null);
    }
  }

  async function handleDeleteProduct(productId: string, productTitle: string) {
    if (
      !confirm(
        `Tem a certeza que deseja APAGAR DEFINITIVAMENTE "${productTitle}"?\n\nEsta ação elimina o produto e não pode ser desfeita. (Produtos com vendas ativas não podem ser apagados, apenas removidos da loja.)`
      )
    ) {
      return;
    }

    setBusyActionId(productId);
    setError(null);
    setPrepareNotice(null);

    try {
      const res = await fetch(`/api/v1/products/${productId}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Não foi possível apagar o produto');

      setProducts((prev) => prev.filter((item) => item.id !== productId));
      setSelectedProductIds((prev) => prev.filter((id) => id !== productId));
      setPrepareNotice(data.message || `🗑️ "${productTitle}" apagado definitivamente.`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao apagar produto';
      setError(msg);
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } finally {
      setBusyActionId(null);
    }
  }

  function toggleSelectProduct(productId: string) {
    setSelectedProductIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
    );
  }

  function toggleSelectAllVisible() {
    const visibleIds = filteredProducts.map((p) => p.id);
    if (visibleIds.length === 0) return;
    const allVisibleSelected = visibleIds.every((id) => selectedProductIds.includes(id));
    if (allVisibleSelected) {
      setSelectedProductIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedProductIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  }

  function selectPendingVisible() {
    const pendingIds = filteredProducts.filter((p) => !p.asset_file_url).map((p) => p.id);
    setSelectedProductIds(pendingIds);
  }

  function clearSelection() {
    setSelectedProductIds([]);
  }

  async function handleBatchPrepareSelected() {
    const targets = products.filter((p) => selectedProductIds.includes(p.id));
    if (targets.length === 0) {
      setPrepareNotice('☑️ Marque pelo menos 1 produto abaixo para preparar.');
      return;
    }

    const previewLines = targets
      .slice(0, 5)
      .map((t) => `• ${t.title || t.slug}`)
      .join('\n');
    const extraLine = targets.length > 5 ? `\n... e mais ${targets.length - 5} produto(s).` : '';

    if (
      !confirm(
        `Iniciar Preparação Automática para ${targets.length} produto(s) selecionado(s)?\n\n${previewLines}${extraLine}\n\nPara cada produto marcado, a HOT-M vai:\n1. Publicar a Página de Vendas (/p/[slug])\n2. Gerar e anexar a entrega oficial (Agente IA, Template ou E-book ilustrado)\n3. Ativar Afiliados (30%)\n\nPode pausar a qualquer momento.`
      )
    ) {
      return;
    }

    stopBatchRef.current = false;
    setError(null);
    setPrepareNotice(null);

    let prepared = 0;
    let skipped = 0;
    let failed = 0;

    setBatchProgress({
      running: true,
      current: 0,
      total: targets.length,
      prepared: 0,
      skipped: 0,
      failed: 0,
      currentTitle: targets[0]?.title || '',
    });

    for (let i = 0; i < targets.length; i++) {
      if (stopBatchRef.current) break;
      const item = targets[i]!;
      setBatchProgress({
        running: true,
        current: i + 1,
        total: targets.length,
        prepared,
        skipped,
        failed,
        currentTitle: item.title,
      });

      try {
        const batchIdempotencyKey =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? `prep_batch_${crypto.randomUUID()}`
            : `prep_batch_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
        const res = await fetch('/api/v1/ai-studio/auto-prepare-product', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Idempotency-Key': batchIdempotencyKey,
          },
          body: JSON.stringify({ productId: item.id, force: false, enableAffiliate: true }),
        });
        const data = await res.json();
        if (res.ok) {
          if (data.skipped) skipped += 1;
          else prepared += 1;
          if (data.assetPath) {
            setProducts((prev) =>
              prev.map((p) =>
                p.id === item.id
                  ? { ...p, asset_file_url: data.assetPath, status: 'PUBLISHED' }
                  : p
              )
            );
          }
          setSelectedProductIds((prev) => prev.filter((id) => id !== item.id));
        } else {
          failed += 1;
        }
      } catch {
        failed += 1;
      }
    }

    setBatchProgress({
      running: false,
      current: targets.length,
      total: targets.length,
      prepared,
      skipped,
      failed,
      currentTitle: stopBatchRef.current ? 'Pausado pelo utilizador' : 'Concluído!',
    });

    setPrepareNotice(
      `🚀 Lote finalizado: ${prepared} preparados agora, ${skipped} já estavam prontos${failed > 0 ? `, ${failed} com falha` : ''}!`
    );
  }

  useEffect(() => {
    async function loadProducts() {
      try {
        const res = await fetch('/api/v1/products?mine=1');
        const data = await res.json();
        if (res.ok) {
          setProducts(data.products || []);
        } else {
          setError(data.error || 'Erro ao carregar produtos');
        }
      } catch {
        setError('Falha de conexão com o servidor');
      } finally {
        setIsLoading(false);
      }
    }
    void loadProducts();
  }, []);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (statusFilter === 'PUBLISHED' && p.status !== 'PUBLISHED') return false;
      if (statusFilter === 'IN_CREATION' && !(p.status !== 'PUBLISHED' && p.status !== 'ARCHIVED' && p.is_ready_to_publish === false)) return false;
      if (statusFilter === 'DRAFT' && p.status !== 'DRAFT' && p.status !== 'UNDER_REVIEW') return false;
      if (statusFilter === 'SUSPENDED' && p.status !== 'SUSPENDED' && p.status !== 'ARCHIVED') return false;
      if (q) {
        const hay = `${p.title || ''} ${p.slug || ''} ${p.description || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [products, searchQuery, statusFilter]);

  const counts = useMemo(
    () => ({
      all: products.length,
      published: products.filter((p) => p.status === 'PUBLISHED').length,
      inCreation: products.filter((p) => p.status !== 'PUBLISHED' && p.status !== 'ARCHIVED' && p.is_ready_to_publish === false).length,
      draft: products.filter((p) => p.status === 'DRAFT' || p.status === 'UNDER_REVIEW').length,
      paused: products.filter((p) => p.status === 'SUSPENDED' || p.status === 'ARCHIVED').length,
    }),
    [products]
  );

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-3xl font-black tracking-tight">Meus Produtos &amp; SaaS</h1>
          <p className="text-sm text-slate-500 mt-1">
            Gerencie seus infoprodutos, cursos, assinaturas SaaS e acompanhe o gráfico de vendas desde a criação.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Toggle Mosaico vs Detalhes */}
          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 shadow-sm">
            <button
              type="button"
              onClick={() => setViewMode('MOSAIC')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                viewMode === 'MOSAIC'
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
              }`}
            >
              ⊞ Mosaico
            </button>
            <button
              type="button"
              onClick={() => setViewMode('DETAILS')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                viewMode === 'DETAILS'
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
              }`}
            >
              ☰ Detalhes
            </button>
          </div>

          {products.length > 0 && (
            <button
              type="button"
              disabled={Boolean(batchProgress?.running) || selectedProductIds.length === 0}
              onClick={() => void handleBatchPrepareSelected()}
              title={
                selectedProductIds.length === 0
                  ? 'Marque nos cartões abaixo os produtos que deseja preparar'
                  : `Preparar ${selectedProductIds.length} produto(s) selecionado(s)`
              }
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 disabled:opacity-45 disabled:cursor-not-allowed px-4 py-2.5 text-sm font-black text-white transition shadow"
            >
              <span>⚡</span>
              <span>
                {batchProgress?.running
                  ? `Preparando ${batchProgress.current}/${batchProgress.total}...`
                  : selectedProductIds.length > 0
                  ? `Preparar Selecionados (${selectedProductIds.length})`
                  : 'Preparar Selecionados (0)'}
              </span>
            </button>
          )}

          <Link
            href="/dashboard/ai-studio"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 px-4 py-2.5 text-sm font-black text-white transition shadow"
          >
            ✨ Estúdio IA
          </Link>

          <Link
            href="/dashboard/products/new"
            className="inline-flex items-center justify-center rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-orange-700 transition shadow"
          >
            + Criar Novo Produto
          </Link>
        </div>
      </div>

      {/* Barra de Progresso Real da Preparação em Lote */}
      {batchProgress && (
        <div className="p-4 rounded-2xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/70 dark:bg-indigo-950/30 space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
            <span className="font-black text-indigo-900 dark:text-indigo-200">
              {batchProgress.running
                ? `⚡ Preparando ${batchProgress.current} de ${batchProgress.total}: ${batchProgress.currentTitle}`
                : `✅ Lote Concluído (${batchProgress.prepared} preparados • ${batchProgress.skipped} já prontos${batchProgress.failed > 0 ? ` • ${batchProgress.failed} falhas` : ''})`}
            </span>
            {batchProgress.running && (
              <button
                type="button"
                onClick={() => {
                  stopBatchRef.current = true;
                }}
                className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-[11px]"
              >
                ⏹️ Parar Lote
              </button>
            )}
          </div>
          <div className="w-full h-2.5 rounded-full bg-indigo-200/70 dark:bg-indigo-900 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-indigo-600 to-orange-500 transition-all duration-300"
              style={{
                width: `${Math.round((batchProgress.current / Math.max(1, batchProgress.total)) * 100)}%`,
              }}
            />
          </div>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 text-sm">
          ⚠️ {error}
        </div>
      )}
      {prepareNotice && (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-sm font-semibold">
          {prepareNotice}
        </div>
      )}

      {/* #3 Barra de Pesquisa e Filtros por Estado */}
      {products.length > 0 && (
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
          <div className="relative flex-1">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">🔍</span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Pesquisar nos meus produtos por nome ou slug..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500/40"
            />
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {[
              { id: 'ALL' as const, label: `Todos (${counts.all})` },
              { id: 'PUBLISHED' as const, label: `✅ Publicados (${counts.published})` },
              { id: 'IN_CREATION' as const, label: `🛠️ Em criação (${counts.inCreation})` },
              { id: 'DRAFT' as const, label: `📝 Rascunhos (${counts.draft})` },
              { id: 'SUSPENDED' as const, label: `⏸️ Pausados (${counts.paused})` },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  statusFilter === f.id
                    ? 'bg-orange-600 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Barra de Seleção para Preparação Seletiva */}
      {products.length > 0 && filteredProducts.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-2xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/50 dark:bg-indigo-950/20">
          <div className="flex items-center gap-2 flex-wrap text-xs">
            <button
              type="button"
              onClick={toggleSelectAllVisible}
              className="px-3 py-1.5 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 font-bold hover:bg-indigo-100 dark:hover:bg-indigo-900/40 transition"
            >
              {filteredProducts.every((p) => selectedProductIds.includes(p.id))
                ? `☑️ Desmarcar Visíveis (${filteredProducts.length})`
                : `☑️ Selecionar Visíveis (${filteredProducts.length})`}
            </button>
            {filteredProducts.some((p) => !p.asset_file_url) && (
              <button
                type="button"
                onClick={selectPendingVisible}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-bold hover:border-indigo-400 transition"
              >
                ⏳ Apenas Pendentes ({filteredProducts.filter((p) => !p.asset_file_url).length})
              </button>
            )}
            {selectedProductIds.length > 0 ? (
              <>
                <span className="px-2.5 py-1 rounded-full bg-indigo-600 text-white font-black text-[11px]">
                  {selectedProductIds.length} selecionado(s)
                </span>
                <button
                  type="button"
                  onClick={clearSelection}
                  className="px-2.5 py-1 rounded-lg text-slate-500 hover:text-rose-600 font-bold transition"
                >
                  ✕ Limpar seleção
                </button>
              </>
            ) : (
              <span className="text-slate-500 dark:text-slate-400 font-medium">
                Marque nos produtos abaixo apenas os que deseja preparar com IA.
              </span>
            )}
          </div>

          {selectedProductIds.length > 0 && (
            <button
              type="button"
              disabled={Boolean(batchProgress?.running)}
              onClick={() => void handleBatchPrepareSelected()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 disabled:opacity-50 text-white text-xs font-black shadow-sm transition"
            >
              <span>⚡</span>
              <span>Preparar {selectedProductIds.length} Selecionado(s)</span>
            </button>
          )}
        </div>
      )}

      {isLoading ? (
        <div className="text-center py-12 text-slate-500">Carregando catálogo de produtos...</div>
      ) : products.length === 0 ? (
        <div className="text-center py-16 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
          <p className="text-slate-500">Nenhum produto cadastrado ainda.</p>
          <Link
            href="/dashboard/products/new"
            className="text-orange-600 hover:underline font-bold text-sm inline-block"
          >
            Cadastre seu primeiro produto digital ou SaaS
          </Link>
        </div>
      ) : viewMode === 'MOSAIC' ? (
        /* VISTA MOSAICO */
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredProducts.map((p) => {
            const safeTitle = p.title || 'Produto sem título';
            const safeSlug = p.slug || '';
            const isSaas = safeTitle.toLowerCase().includes('saas') || safeSlug.toLowerCase().includes('saas');
            const createdLabel = p.created_at ? new Date(p.created_at).toLocaleDateString('pt-AO') : '—';
            const isSelected = selectedProductIds.includes(p.id);
            return (
              <div
                key={p.id}
                className={`rounded-2xl border bg-white dark:bg-slate-900 overflow-hidden shadow-sm hover:shadow-lg transition flex flex-col justify-between ${
                  isSelected
                    ? 'border-indigo-500 ring-2 ring-indigo-500/70 shadow-indigo-500/10'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div>
                  <div className="relative h-36 bg-gradient-to-br from-slate-800 via-slate-900 to-indigo-950 overflow-hidden flex items-center justify-center">
                    <span className="text-4xl opacity-80 select-none">
                      {isSaas ? '🚀' : p.product_type === 'COURSE' ? '🎓' : '📘'}
                    </span>
                    {p.cover_image_url && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={p.cover_image_url}
                        alt=""
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                        className="absolute inset-0 w-full h-full object-cover opacity-90"
                      />
                    )}
                    <div className="absolute top-2.5 left-2.5 z-10 flex items-center gap-1.5">
                      <label
                        className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-[10px] font-black cursor-pointer select-none shadow-sm backdrop-blur-sm transition ${
                          isSelected
                            ? 'bg-indigo-600 text-white'
                            : 'bg-white/95 dark:bg-slate-900/90 text-slate-800 dark:text-slate-100 hover:bg-indigo-50 dark:hover:bg-slate-800'
                        }`}
                        title="Marcar este produto para preparação em lote"
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectProduct(p.id)}
                          className="w-3.5 h-3.5 rounded accent-indigo-600 cursor-pointer"
                        />
                        <span>{isSelected ? 'Marcado' : 'Preparar'}</span>
                      </label>
                      <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-black/75 text-white backdrop-blur-sm">
                        {isSaas ? '🚀 SaaS' : p.product_type === 'DIGITAL_DOWNLOAD' ? '📘 Download' : '🎓 Curso'}
                      </span>
                    </div>
                    <span
                      className={`absolute top-2.5 right-2.5 text-[10px] font-black px-2.5 py-0.5 rounded-full ${
                        p.status === 'PUBLISHED'
                          ? 'bg-emerald-500 text-white'
                          : p.status === 'UNDER_REVIEW'
                          ? 'bg-amber-500 text-white'
                          : 'bg-slate-800 text-slate-200'
                      }`}
                    >
                      {p.status}
                    </span>
                  </div>

                  <div className="p-4 space-y-2">
                    <h3 className="font-black text-base leading-snug line-clamp-2">{safeTitle}</h3>
                    <p className="text-[11px] text-slate-500 font-mono line-clamp-1">
                      slug: {safeSlug} &bull; {createdLabel}
                    </p>
                  </div>
                </div>

                <div className="px-4 pb-4 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                  {/* Botão dedicado à publicação — só activa quando o produto estiver pronto; caso contrário indica "Produto em criação" */}
                  {p.status !== 'PUBLISHED' && p.status !== 'ARCHIVED' && p.is_ready_to_publish === false ? (
                    <Link
                      href={`/dashboard/products/${p.id}/edit`}
                      title="Este produto ainda está em criação (falta definir preço ou ficheiro de entrega). Clique para concluir e liberar o botão Publicar."
                      className="w-full py-2.5 rounded-xl text-xs font-black transition shadow-xs flex items-center justify-center gap-1.5 bg-amber-100 hover:bg-amber-200 dark:bg-amber-950/50 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800"
                    >
                      🛠️ Produto em criação
                    </Link>
                  ) : (
                    <button
                      type="button"
                      disabled={busyActionId === p.id || p.status === 'PUBLISHED' || p.status === 'ARCHIVED'}
                      onClick={() => handlePublishProduct(p.id, safeTitle)}
                      title={
                        p.status === 'PUBLISHED'
                          ? 'Este produto já está publicado no Hotplace'
                          : p.status === 'ARCHIVED'
                          ? 'Produto arquivado'
                          : 'Publicar este produto imediatamente no Hotplace'
                      }
                      className={`w-full py-2.5 rounded-xl text-xs font-black transition shadow-sm flex items-center justify-center gap-1.5 ${
                        p.status === 'PUBLISHED'
                          ? 'bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 cursor-default'
                          : 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white disabled:opacity-50'
                      }`}
                    >
                      {busyActionId === p.id
                        ? '⏳ A publicar...'
                        : p.status === 'PUBLISHED'
                        ? '✅ Publicado'
                        : '🚀 Publicar'}
                    </button>
                  )}

                  <div className="grid grid-cols-3 gap-1.5">
                    <Link
                      href={`/dashboard/products/${p.id}/edit`}
                      className="w-full py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-[11px] font-bold text-center transition"
                    >
                      ✏️ Editar
                    </Link>
                    <Link
                      href={`/dashboard/products/${p.id}/ai-studio`}
                      className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold text-center transition"
                    >
                      ✨ Estúdio IA
                    </Link>
                    <button
                      type="button"
                      onClick={() => setShareProduct({ title: safeTitle, slug: safeSlug })}
                      className="w-full py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold transition"
                    >
                      📲 Partilhar
                    </button>
                  </div>

                  {/* Menu organizado — todas as ferramentas sem poluição visual */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenMenuProductId((prev) => (prev === p.id ? null : p.id))
                      }
                      aria-expanded={openMenuProductId === p.id}
                      className="w-full py-1.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:border-orange-500 text-slate-700 dark:text-slate-200 text-[11px] font-bold flex items-center justify-between transition"
                    >
                      <span>⋯ Mais opções &amp; ferramentas</span>
                      <span>{openMenuProductId === p.id ? '▲' : '▼'}</span>
                    </button>

                    {openMenuProductId === p.id && (
                      <>
                        <div
                          className="fixed inset-0 z-30"
                          onClick={() => setOpenMenuProductId(null)}
                          aria-hidden="true"
                        />
                        <div className="absolute left-0 right-0 bottom-full mb-1.5 z-40 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl p-2 space-y-2 text-[11px]">
                          <div>
                            <div className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-slate-400">
                              Vendas &amp; Curso
                            </div>
                            <div className="grid grid-cols-2 gap-1 pt-0.5">
                              <button
                                type="button"
                                disabled={preparingId === p.id}
                                onClick={() => {
                                  setOpenMenuProductId(null);
                                  void handleAutoPrepare(p.id, safeTitle);
                                }}
                                className="text-left px-2 py-1.5 rounded-lg hover:bg-indigo-50 dark:hover:bg-indigo-950/40 font-semibold text-indigo-700 dark:text-indigo-300"
                              >
                                ⚡ Preparar 1-Clique
                              </button>
                              <Link
                                href={`/dashboard/products/${p.id}/sales-page`}
                                onClick={() => setOpenMenuProductId(null)}
                                className="px-2 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold"
                              >
                                🌐 Página Vendas
                              </Link>
                              {p.product_type === 'COURSE' && (
                                <Link
                                  href={`/dashboard/products/${p.id}/course`}
                                  onClick={() => setOpenMenuProductId(null)}
                                  className="px-2 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-blue-600 dark:text-blue-400"
                                >
                                  🎬 Aulas (Netflix)
                                </Link>
                              )}
                              <Link
                                href={`/dashboard/products/${p.id}/funnel`}
                                onClick={() => setOpenMenuProductId(null)}
                                className="px-2 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold"
                              >
                                🎯 Funil &amp; Bump
                              </Link>
                              <Link
                                href={`/dashboard/products/${p.id}/coupons`}
                                onClick={() => setOpenMenuProductId(null)}
                                className="px-2 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold"
                              >
                                🎟️ Cupons
                              </Link>
                              <Link
                                href={`/dashboard/products/${p.id}/checkout-customizer`}
                                onClick={() => setOpenMenuProductId(null)}
                                className="px-2 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold"
                              >
                                🎨 Checkout
                              </Link>
                              <Link
                                href={`/dashboard/products/${p.id}/sponsor`}
                                onClick={() => setOpenMenuProductId(null)}
                                className="px-2 py-1.5 rounded-lg hover:bg-amber-50 dark:hover:bg-amber-950/40 font-semibold text-amber-700 dark:text-amber-300"
                              >
                                🚀 Impulsionar 1.ª Pág.
                              </Link>
                            </div>
                          </div>

                          <div className="border-t border-slate-100 dark:border-slate-800 pt-1.5">
                            <div className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-slate-400">
                              SaaS &amp; Técnico
                            </div>
                            <div className="grid grid-cols-2 gap-1 pt-0.5">
                              <Link
                                href={`/dashboard/products/${p.id}/licenses`}
                                onClick={() => setOpenMenuProductId(null)}
                                className="px-2 py-1.5 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-950/40 font-bold text-emerald-700 dark:text-emerald-300"
                              >
                                🔑 Licenças &amp; AI Cloud
                              </Link>
                              <Link
                                href={`/dashboard/products/${p.id}/subscriptions`}
                                onClick={() => setOpenMenuProductId(null)}
                                className="px-2 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold"
                              >
                                🔄 Assinaturas
                              </Link>
                              <Link
                                href={`/dashboard/products/${p.id}/pixels`}
                                onClick={() => setOpenMenuProductId(null)}
                                className="px-2 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold"
                              >
                                🎯 Pixels
                              </Link>
                              <Link
                                href={`/dashboard/products/${p.id}/webhooks`}
                                onClick={() => setOpenMenuProductId(null)}
                                className="px-2 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold"
                              >
                                🔌 Webhooks
                              </Link>
                              <Link
                                href={`/dashboard/products/${p.id}/coproduction`}
                                onClick={() => setOpenMenuProductId(null)}
                                className="px-2 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold"
                              >
                                🤝 Co-produção
                              </Link>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuProductId(null);
                                  setChartProduct({ id: p.id, title: safeTitle });
                                }}
                                className="text-left px-2 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold"
                              >
                                📈 Gráfico Vendas
                              </button>
                            </div>
                          </div>

                          <div className="border-t border-slate-100 dark:border-slate-800 pt-1.5 flex items-center justify-between gap-1">
                            <button
                              type="button"
                              disabled={busyActionId === p.id}
                              onClick={() => {
                                setOpenMenuProductId(null);
                                void handleDuplicateProduct(p.id, safeTitle);
                              }}
                              className="px-2 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold"
                            >
                              📋 Duplicar
                            </button>
                            {p.status === 'PUBLISHED' && (
                              <button
                                type="button"
                                disabled={busyActionId === p.id}
                                onClick={() => {
                                  setOpenMenuProductId(null);
                                  void handleRemoveFromStore(p.id, safeTitle);
                                }}
                                className="px-2 py-1.5 rounded-lg hover:bg-amber-50 dark:hover:bg-amber-950/40 font-semibold text-amber-700 dark:text-amber-300"
                              >
                                📦 Tirar da Loja
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busyActionId === p.id}
                              onClick={() => {
                                setOpenMenuProductId(null);
                                void handleDeleteProduct(p.id, safeTitle);
                              }}
                              className="px-2 py-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 font-bold text-rose-600 dark:text-rose-400"
                            >
                              🗑️ Apagar
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* VISTA DETALHES — Tabela Profissional Compacta (Estilo Enterprise) */
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
          <div className="overflow-x-auto overflow-y-visible">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50/90 dark:bg-slate-950/90 text-[11px] uppercase tracking-wider text-slate-500 font-bold border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3.5 pl-4 pr-2 w-10">
                    <input
                      type="checkbox"
                      aria-label="Selecionar todos os produtos visíveis"
                      checked={
                        filteredProducts.length > 0 &&
                        filteredProducts.every((p) => selectedProductIds.includes(p.id))
                      }
                      onChange={toggleSelectAllVisible}
                      className="w-4 h-4 rounded accent-indigo-600 cursor-pointer align-middle"
                    />
                  </th>
                  <th className="py-3.5 px-3 min-w-[260px]">Produto</th>
                  <th className="py-3.5 px-3 whitespace-nowrap">Tipo</th>
                  <th className="py-3.5 px-3 whitespace-nowrap">Estado</th>
                  <th className="py-3.5 px-3 whitespace-nowrap">Criado em</th>
                  <th className="py-3.5 pl-3 pr-4 text-right whitespace-nowrap">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredProducts.map((p, rowIdx) => {
                  const safeTitle = p.title || 'Produto sem título';
                  const safeSlug = p.slug || '';
                  const isSaas = safeTitle.toLowerCase().includes('saas') || safeSlug.toLowerCase().includes('saas');
                  const createdLabel = p.created_at ? new Date(p.created_at).toLocaleDateString('pt-AO') : '—';
                  const isSelected = selectedProductIds.includes(p.id);
                  const isInCreation =
                    p.status !== 'PUBLISHED' && p.status !== 'ARCHIVED' && p.is_ready_to_publish === false;
                  const openUpward = rowIdx >= filteredProducts.length - 2 && filteredProducts.length > 2;

                  const statusMeta =
                    p.status === 'PUBLISHED'
                      ? {
                          label: 'Publicado',
                          dot: 'bg-emerald-500',
                          pill: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
                        }
                      : isInCreation
                      ? {
                          label: 'Em criação',
                          dot: 'bg-amber-500',
                          pill: 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800',
                        }
                      : p.status === 'UNDER_REVIEW'
                      ? {
                          label: 'Em revisão',
                          dot: 'bg-sky-500',
                          pill: 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800',
                        }
                      : p.status === 'SUSPENDED' || p.status === 'ARCHIVED'
                      ? {
                          label: 'Pausado',
                          dot: 'bg-slate-400',
                          pill: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700',
                        }
                      : {
                          label: 'Rascunho',
                          dot: 'bg-slate-400',
                          pill: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700',
                        };

                  return (
                    <tr
                      key={p.id}
                      className={`group transition-colors ${
                        isSelected
                          ? 'bg-indigo-50/70 dark:bg-indigo-950/30'
                          : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-3.5 pl-4 pr-2 w-10 align-middle">
                        <input
                          type="checkbox"
                          aria-label={`Selecionar ${safeTitle}`}
                          checked={isSelected}
                          onChange={() => toggleSelectProduct(p.id)}
                          className="w-4 h-4 rounded accent-indigo-600 cursor-pointer align-middle"
                        />
                      </td>

                      <td className="py-3.5 px-3 align-middle">
                        <div className="flex items-center gap-3.5 min-w-0">
                          {p.cover_image_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={p.cover_image_url}
                              alt={safeTitle}
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                              }}
                              className="w-12 h-9 rounded-lg object-cover shrink-0 border border-slate-200 dark:border-slate-700 shadow-2xs"
                            />
                          ) : (
                            <div className="w-12 h-9 rounded-lg bg-gradient-to-br from-slate-800 to-indigo-950 text-white flex items-center justify-center shrink-0 text-base shadow-2xs">
                              {isSaas ? '🚀' : p.product_type === 'COURSE' ? '🎓' : '📘'}
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <Link
                              href={`/dashboard/products/${p.id}/edit`}
                              className="font-bold text-[13px] text-slate-900 dark:text-white hover:text-orange-600 dark:hover:text-orange-400 transition line-clamp-1 block"
                              title={safeTitle}
                            >
                              {safeTitle}
                            </Link>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                              {p.description ? p.description : `/${safeSlug}`}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-3 align-middle whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800/90 text-slate-700 dark:text-slate-200 font-semibold text-[11px]">
                          <span>{isSaas ? '🚀' : p.product_type === 'COURSE' ? '🎓' : '📘'}</span>
                          <span>{isSaas ? 'SaaS' : p.product_type === 'COURSE' ? 'Curso' : 'Digital'}</span>
                        </span>
                      </td>

                      <td className="py-3.5 px-3 align-middle whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold ${statusMeta.pill}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dot}`} />
                          <span>{statusMeta.label}</span>
                        </span>
                      </td>

                      <td className="py-3.5 px-3 align-middle whitespace-nowrap text-slate-500 dark:text-slate-400 font-medium tabular-nums">
                        {createdLabel}
                      </td>

                      <td className="py-3.5 pl-3 pr-4 align-middle text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {isInCreation ? (
                            <Link
                              href={`/dashboard/products/${p.id}/edit`}
                              title="Produto ainda em criação (falta preço ou entrega). Clique para concluir."
                              className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 font-bold text-[11px] transition"
                            >
                              🛠️ Concluir
                            </Link>
                          ) : p.status !== 'PUBLISHED' && p.status !== 'ARCHIVED' ? (
                            <button
                              type="button"
                              disabled={busyActionId === p.id}
                              onClick={() => handlePublishProduct(p.id, safeTitle)}
                              title="Publicar este produto no Hotplace"
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] shadow-2xs transition disabled:opacity-50"
                            >
                              {busyActionId === p.id ? '⏳...' : '🚀 Publicar'}
                            </button>
                          ) : null}

                          <Link
                            href={`/dashboard/products/${p.id}/edit`}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-orange-500 hover:text-orange-600 dark:hover:text-orange-400 text-slate-700 dark:text-slate-200 font-bold text-[11px] transition"
                          >
                            ✏️ Editar
                          </Link>

                          <Link
                            href={`/dashboard/products/${p.id}/ai-studio`}
                            className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[11px] transition shadow-2xs"
                          >
                            ✨ IA
                          </Link>

                          <div className="relative inline-block text-left">
                            <button
                              type="button"
                              onClick={() =>
                                setOpenMenuProductId((prev) => (prev === p.id ? null : p.id))
                              }
                              aria-label={`Mais ações para ${safeTitle}`}
                              aria-expanded={openMenuProductId === p.id}
                              className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-slate-400 dark:hover:border-slate-500 text-slate-700 dark:text-slate-200 font-black text-xs transition"
                              title="Mais ações e ferramentas"
                            >
                              ⋯
                            </button>

                            {openMenuProductId === p.id && (
                              <>
                                <div
                                  className="fixed inset-0 z-30"
                                  onClick={() => setOpenMenuProductId(null)}
                                  aria-hidden="true"
                                />
                                <div
                                  className={`absolute right-0 z-40 w-56 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl p-1.5 space-y-1 text-[11px] whitespace-normal ${
                                    openUpward ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    disabled={preparingId === p.id}
                                    onClick={() => {
                                      setOpenMenuProductId(null);
                                      void handleAutoPrepare(p.id, safeTitle);
                                    }}
                                    className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-indigo-50 dark:hover:bg-indigo-950/40 font-semibold text-indigo-700 dark:text-indigo-300"
                                  >
                                    ⚡ Preparar 1-Clique
                                  </button>
                                  <Link
                                    href={`/dashboard/products/${p.id}/sales-page`}
                                    onClick={() => setOpenMenuProductId(null)}
                                    className="block px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-slate-700 dark:text-slate-200"
                                  >
                                    🌐 Página de Vendas
                                  </Link>
                                  {p.product_type === 'COURSE' && (
                                    <Link
                                      href={`/dashboard/products/${p.id}/course`}
                                      onClick={() => setOpenMenuProductId(null)}
                                      className="block px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-blue-600 dark:text-blue-400"
                                    >
                                      🎬 Aulas (Netflix)
                                    </Link>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuProductId(null);
                                      setChartProduct({ id: p.id, title: safeTitle });
                                    }}
                                    className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-slate-700 dark:text-slate-200"
                                  >
                                    📈 Gráfico de Vendas
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuProductId(null);
                                      setShareProduct({ title: safeTitle, slug: safeSlug });
                                    }}
                                    className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-950/40 font-semibold text-emerald-700 dark:text-emerald-300"
                                  >
                                    📲 Partilhar Link
                                  </button>
                                  <Link
                                    href={`/dashboard/products/${p.id}/licenses`}
                                    onClick={() => setOpenMenuProductId(null)}
                                    className="block px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-slate-700 dark:text-slate-200"
                                  >
                                    🔑 Licenças &amp; AI Cloud
                                  </Link>
                                  <div className="border-t border-slate-100 dark:border-slate-800 my-1" />
                                  <button
                                    type="button"
                                    disabled={busyActionId === p.id}
                                    onClick={() => {
                                      setOpenMenuProductId(null);
                                      void handleDuplicateProduct(p.id, safeTitle);
                                    }}
                                    className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-slate-700 dark:text-slate-200"
                                  >
                                    📋 Duplicar Produto
                                  </button>
                                  {p.status === 'PUBLISHED' && (
                                    <button
                                      type="button"
                                      disabled={busyActionId === p.id}
                                      onClick={() => {
                                        setOpenMenuProductId(null);
                                        void handleRemoveFromStore(p.id, safeTitle);
                                      }}
                                      className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-amber-50 dark:hover:bg-amber-950/40 font-semibold text-amber-700 dark:text-amber-300"
                                    >
                                      📦 Tirar da Loja
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    disabled={busyActionId === p.id}
                                    onClick={() => {
                                      setOpenMenuProductId(null);
                                      void handleDeleteProduct(p.id, safeTitle);
                                    }}
                                    className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 font-bold text-rose-600 dark:text-rose-400"
                                  >
                                    🗑️ Apagar Definitivamente
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {chartProduct && (
        <ProductSalesChartModal
          productId={chartProduct.id}
          productTitle={chartProduct.title}
          onClose={() => setChartProduct(null)}
        />
      )}

      {shareProduct && (
        <ProductShareModal
          title={shareProduct.title}
          slug={shareProduct.slug}
          onClose={() => setShareProduct(null)}
        />
      )}
    </div>
  );
}
