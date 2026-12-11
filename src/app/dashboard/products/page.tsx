'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import ProductSalesChartModal from '@/components/analytics/ProductSalesChartModal';

interface ProductItem {
  id: string;
  title: string;
  slug: string;
  description?: string | null;
  cover_image_url?: string | null;
  product_type: string;
  status: string;
  created_at: string;
}

export default function CreatorProductsPage() {
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [viewMode, setViewMode] = useState<'MOSAIC' | 'DETAILS'>('MOSAIC');
  const [chartProduct, setChartProduct] = useState<{ id: string; title: string } | null>(null);
  const [preparingId, setPreparingId] = useState<string | null>(null);
  const [prepareNotice, setPrepareNotice] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function handleAutoPrepare(productId: string, productTitle: string) {
    if (
      !confirm(
        `Preparar "${productTitle}" automaticamente em 1 clique?\n\nA IA vai:\n1. Criar e publicar a Página de Vendas (/p/[slug])\n2. Gerar o E-book/Guia Oficial e vincular à entrega privada pós-compra.`
      )
    ) {
      return;
    }
    setPreparingId(productId);
    setError(null);
    setPrepareNotice(null);
    try {
      const res = await fetch('/api/v1/ai-studio/auto-prepare-product', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao preparar produto');
      setPrepareNotice(data.message || `⚡ "${productTitle}" preparado com sucesso!`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao preparar produto');
    } finally {
      setPreparingId(null);
    }
  }

  useEffect(() => {
    async function loadProducts() {
      try {
        const res = await fetch('/api/v1/products');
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

          <Link
            href="/dashboard/products/new"
            className="inline-flex items-center justify-center rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-orange-700 transition shadow"
          >
            + Criar Novo Produto
          </Link>
        </div>
      </div>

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
          {products.map((p) => {
            const safeTitle = p.title || 'Produto sem título';
            const safeSlug = p.slug || '';
            const isSaas = safeTitle.toLowerCase().includes('saas') || safeSlug.toLowerCase().includes('saas');
            const createdLabel = p.created_at ? new Date(p.created_at).toLocaleDateString('pt-AO') : '—';
            return (
              <div
                key={p.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm hover:shadow-lg transition flex flex-col justify-between"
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
                    <div className="absolute top-2.5 left-2.5 z-10 flex gap-1.5">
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
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      disabled={preparingId === p.id}
                      onClick={() => handleAutoPrepare(p.id, safeTitle)}
                      className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition disabled:opacity-50"
                      title="Gera Página de Vendas + E-book de entrega em 1 clique"
                    >
                      {preparingId === p.id ? '⚡...' : '⚡ Preparar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setChartProduct({ id: p.id, title: safeTitle })}
                      className="w-full py-2 rounded-xl bg-slate-900 dark:bg-cyan-600 hover:bg-slate-800 dark:hover:bg-cyan-500 text-white text-[11px] font-bold transition"
                    >
                      📈 Gráfico
                    </button>
                    <Link
                      href={`/dashboard/products/${p.id}/edit`}
                      className="w-full py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-[11px] font-bold text-center transition"
                    >
                      ✏️ Editar
                    </Link>
                  </div>

                  <div className="flex items-center justify-between text-[11px] font-semibold gap-1.5 flex-wrap pt-1">
                    <Link href={`/dashboard/products/${p.id}/ai-studio`} className="text-indigo-600 hover:underline">
                      🤖 Estúdio IA
                    </Link>
                    <Link href={`/dashboard/products/${p.id}/sales-page`} className="text-pink-600 hover:underline">
                      🌐 Vendas
                    </Link>
                    <Link href={`/dashboard/products/${p.id}/funnel`} className="text-amber-600 hover:underline">
                      ⚡ Funil
                    </Link>
                    <Link href={`/dashboard/products/${p.id}/subscriptions`} className="text-teal-600 hover:underline">
                      🔄 SaaS
                    </Link>
                    <Link href={`/dashboard/products/${p.id}/coupons`} className="text-emerald-600 hover:underline">
                      🎟️ Cupons
                    </Link>
                    <Link href={`/dashboard/products/${p.id}/pixels`} className="text-orange-600 hover:underline">
                      🎯 Pixels
                    </Link>
                    <Link href={`/dashboard/products/${p.id}/webhooks`} className="text-cyan-600 hover:underline">
                      🔌 Webhooks
                    </Link>
                    {p.product_type === 'COURSE' && (
                      <Link href={`/dashboard/products/${p.id}/course`} className="text-blue-600 hover:underline">
                        📚 Aulas
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* VISTA DETALHES */
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950 uppercase text-slate-500 font-bold border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="p-4">Produto / Descrição</th>
                  <th className="p-4">Tipo</th>
                  <th className="p-4">Estado</th>
                  <th className="p-4">Criado em</th>
                  <th className="p-4 text-right">Controlo &amp; Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {products.map((p) => {
                  const safeTitle = p.title || 'Produto sem título';
                  const safeSlug = p.slug || '';
                  const isSaas = safeTitle.toLowerCase().includes('saas') || safeSlug.toLowerCase().includes('saas');
                  const createdLabel = p.created_at ? new Date(p.created_at).toLocaleDateString('pt-AO') : '—';
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition">
                      <td className="p-4 max-w-md">
                        <div className="flex items-center gap-3">
                          {p.cover_image_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={p.cover_image_url}
                              alt={p.title}
                              className="w-14 h-10 rounded-lg object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                            />
                          ) : (
                            <div className="w-14 h-10 rounded-lg bg-slate-800 text-white flex items-center justify-center shrink-0">
                              {isSaas ? '🚀' : p.product_type === 'COURSE' ? '🎓' : '📘'}
                            </div>
                          )}
                          <div>
                            <div className="font-black text-sm text-slate-900 dark:text-white line-clamp-1">
                              {p.title}
                            </div>
                            <div className="text-[11px] text-slate-500 line-clamp-1">
                              {p.description || `slug: ${p.slug}`}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="p-4 font-bold">
                        {isSaas ? '🚀 SaaS' : p.product_type === 'COURSE' ? '🎓 Curso' : '📘 E-book / Digital'}
                      </td>
                      <td className="p-4">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                            p.status === 'PUBLISHED'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {p.status}
                        </span>
                      </td>
                      <td className="p-4 text-slate-500 font-mono">
                        {createdLabel}
                      </td>
                      <td className="p-4 text-right">
                        <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                          <button
                            type="button"
                            onClick={() => setChartProduct({ id: p.id, title: p.title })}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-cyan-600 text-white font-bold hover:opacity-90"
                          >
                            📈 Gráfico
                          </button>
                          <Link
                            href={`/dashboard/products/${p.id}/edit`}
                            className="px-2.5 py-1.5 rounded-lg bg-orange-600 text-white font-bold hover:bg-orange-700"
                          >
                            ✏️ Editar
                          </Link>
                          <Link
                            href={`/dashboard/products/${p.id}/ai-studio`}
                            className="px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white font-bold hover:bg-indigo-700"
                          >
                            🤖 IA
                          </Link>
                          <Link
                            href={`/dashboard/products/${p.id}/sales-page`}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-bold"
                          >
                            🌐 Página
                          </Link>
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
    </div>
  );
}
