'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';

interface ProductSummary {
  id: string;
  title: string;
  product_type?: string;
  status?: string;
}

const STUDIO_MODES = [
  {
    tab: 'WHITEBOARD',
    emoji: '✏️',
    title: 'Whiteboard Studio 2.0',
    desc: 'Vídeos animados com mão virtual, 8 estilos, voz neural HD e exportação MP4 até 4K.',
    badge: 'NOVO 2.0',
  },
  {
    tab: 'EBOOK',
    emoji: '📘',
    title: 'Estúdio Editorial (eBook & YouTube)',
    desc: '10 temas editoriais, capas, YouTube → eBook Original e exportação PDF, EPUB e DOCX.',
    badge: 'PREMIUM',
  },
  {
    tab: 'HYBRID',
    emoji: '🎬',
    title: 'Hybrid Studio (Cursos + Avatares)',
    desc: 'Gera módulos, aulas, roteiros e vídeos Whiteboard 2.0 prontos para publicar no LMS.',
    badge: 'LMS',
  },
  {
    tab: 'TEMPLATES_AGENTS',
    emoji: '🧩',
    title: 'Templates & Agentes IA',
    desc: 'Cria pacotes vendáveis de templates Notion/CSV, prompts e SKILL.md em segundos.',
    badge: 'RÁPIDO',
  },
] as const;

function AiStudioHubContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab = searchParams.get('tab') || 'WHITEBOARD';

  const [selectedTab, setSelectedTab] = useState<string>(initialTab);
  const [products, setProducts] = useState<ProductSummary[]>([]);
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [quickTitle, setQuickTitle] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch('/api/v1/products');
        const data = await res.json();
        if (res.ok && Array.isArray(data.products)) {
          setProducts(data.products);
          if (data.products.length > 0) {
            setSelectedProductId(String(data.products[0].id));
          }
        }
      } catch {
        setError('Não foi possível carregar os seus produtos.');
      } finally {
        setIsLoading(false);
      }
    }
    void load();
  }, []);

  function openStudio(productId: string, tab = selectedTab) {
    router.push(`/dashboard/products/${productId}/ai-studio?tab=${encodeURIComponent(tab)}`);
  }

  async function handleQuickCreateAndOpen(e: React.FormEvent) {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    setIsCreating(true);
    setError(null);
    try {
      const productType = selectedTab === 'HYBRID' || selectedTab === 'WHITEBOARD' ? 'COURSE' : 'DIGITAL_DOWNLOAD';
      const res = await fetch('/api/v1/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: quickTitle.trim(),
          description: `Produto criado diretamente no Estúdio IA HOT-M (${selectedTab}).`,
          productType,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.product?.id) {
        throw new Error(data.error || 'Falha ao criar produto rápido.');
      }
      openStudio(String(data.product.id), selectedTab);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao criar produto.');
    } finally {
      setIsCreating(false);
    }
  }

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <Link href="/dashboard" className="text-xs font-bold text-orange-600 hover:underline">
            ← Voltar ao Painel Geral
          </Link>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight mt-1">
            ✨ Estúdio IA HOT-M
          </h1>
          <p className="text-sm text-slate-500">
            Escolha a ferramenta de criação e o produto para abrir diretamente o estúdio completo.
          </p>
        </div>
        <Link
          href="/dashboard/products"
          className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition"
        >
          Ver Meus Produtos ({products.length})
        </Link>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 text-rose-700 text-xs font-semibold border border-rose-200">
          ⚠️ {error}
        </div>
      )}

      {/* 1. Escolher Ferramenta do Estúdio IA */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {STUDIO_MODES.map((m) => {
          const active = selectedTab === m.tab;
          return (
            <button
              key={m.tab}
              type="button"
              onClick={() => setSelectedTab(m.tab)}
              className={`p-4 rounded-2xl border-2 text-left transition ${
                active
                  ? 'border-orange-600 bg-orange-50/70 dark:bg-orange-950/30 shadow-sm'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-orange-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-2xl">{m.emoji}</span>
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-orange-600 text-white">
                  {m.badge}
                </span>
              </div>
              <div className="font-black text-sm mt-2">{m.title}</div>
              <p className="text-xs text-slate-500 mt-1">{m.desc}</p>
            </button>
          );
        })}
      </div>

      {/* 2. Abrir num Produto Existente */}
      <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
        <h2 className="font-black text-base">1. Abrir num Produto Existente</h2>
        {isLoading ? (
          <p className="text-xs text-slate-400">A carregar os seus produtos...</p>
        ) : products.length === 0 ? (
          <p className="text-xs text-slate-500">
            Ainda não tem produtos criados. Use a criação rápida abaixo para começar em segundos!
          </p>
        ) : (
          <div className="flex flex-col sm:flex-row gap-3">
            <select
              value={selectedProductId}
              onChange={(e) => setSelectedProductId(e.target.value)}
              className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm font-bold"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} {p.status ? `(${p.status})` : ''}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!selectedProductId}
              onClick={() => openStudio(selectedProductId, selectedTab)}
              className="px-6 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-black shadow-sm transition disabled:opacity-50"
            >
              🚀 Abrir Estúdio IA Agora
            </button>
          </div>
        )}
      </div>

      {/* 3. Criar Produto Rápido e Entrar Direto no Estúdio */}
      <form
        onSubmit={handleQuickCreateAndOpen}
        className="p-5 rounded-2xl border border-dashed border-orange-300 dark:border-orange-800 bg-orange-50/40 dark:bg-orange-950/20 space-y-3"
      >
        <h2 className="font-black text-base">2. Ou Criar Produto Novo e Entrar Direto no Estúdio</h2>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            required
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            placeholder="Ex: Curso Completo de Finanças em Angola ou E-book de Culinária..."
            className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm"
          />
          <button
            type="submit"
            disabled={isCreating || !quickTitle.trim()}
            className="px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-black transition disabled:opacity-50"
          >
            {isCreating ? 'A criar...' : '✨ Criar e Abrir Estúdio'}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function DashboardAiStudioHubPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-slate-500">A carregar Estúdio IA...</div>}>
      <AiStudioHubContent />
    </Suspense>
  );
}
