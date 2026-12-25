'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { SharedAssetsLibraryPanel } from '@/components/ai-studio/SharedAssetsLibraryPanel';

interface ProductSummary {
  id: string;
  title: string;
  product_type?: string;
  status?: string;
}

interface StudioProjectSummary {
  id: string;
  productId: string | null;
  title: string;
  mode: string;
  topic: string;
  summary: string | null;
  niche: string | null;
  suggestedPriceMinor: number | null;
  currency: string;
  productionStatus: string;
  activeStudios: string[];
  updatedAt: string;
}

const STUDIO_MODES = [
  {
    tab: 'WHITEBOARD',
    mode: 'WHITEBOARD',
    emoji: '✏️',
    title: 'Whiteboard Studio 2.0',
    desc: 'Vídeos animados com mão virtual, 258 ilustrações em 12 nichos, voz neural limpa e exportação MP4.',
    badge: '258 VETORES',
  },
  {
    tab: 'EBOOK',
    mode: 'EBOOK',
    emoji: '📘',
    title: 'Estúdio Editorial (eBook & YouTube)',
    desc: 'Capítulos até 12.000 palavras, Auto-Ilustrar IA, Brand DNA 360°, YouTube → eBook e PDF/EPUB/DOCX.',
    badge: 'BRAND DNA',
  },
  {
    tab: 'HYBRID',
    mode: 'HYBRID',
    emoji: '🎬',
    title: 'Hybrid Studio (Cursos + Avatares)',
    desc: 'Gera módulos, aulas, roteiros e capas estilo Netflix prontos para publicar na Área de Membros.',
    badge: 'NETFLIX LMS',
  },
  {
    tab: 'TEMPLATES_AGENTS',
    mode: 'TEMPLATES',
    emoji: '🧩',
    title: 'Templates & Agentes IA',
    desc: '65 Templates Oficiais prontos para vender a 0 créditos (IA, Software, E-books e Web Design).',
    badge: '65 GRÁTIS',
  },
] as const;

function mapModeToTab(mode: string): string {
  if (mode === 'TEMPLATES') return 'TEMPLATES_AGENTS';
  if (mode === 'EBOOK' || mode === 'HYBRID' || mode === 'WHITEBOARD') return mode;
  return 'WHITEBOARD';
}

function AiStudioHubContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab = searchParams.get('tab') || 'WHITEBOARD';

  const [selectedTab, setSelectedTab] = useState<string>(initialTab);
  const [products, setProducts] = useState<ProductSummary[]>([]);
  const [projects, setProjects] = useState<StudioProjectSummary[]>([]);
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [projectTitle, setProjectTitle] = useState('');
  const [projectTopic, setProjectTopic] = useState('');
  const [projectNiche, setProjectNiche] = useState('BUSINESS');
  const [suggestedPriceKz, setSuggestedPriceKz] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [promotingId, setPromotingId] = useState<string | null>(null);
  const [publishingProductId, setPublishingProductId] = useState<string | null>(null);
  const [deletingProjectId, setDeletingProjectId] = useState<string | null>(null);
  const [projectsViewMode, setProjectsViewMode] = useState<'MOSAIC' | 'DETAILS'>('MOSAIC');
  const [activeHubTab, setActiveHubTab] = useState<'CREATE' | 'PROJECTS' | 'ASSETS'>('CREATE');
  const [showAdvancedCreate, setShowAdvancedCreate] = useState(false);
  const [projectSearch, setProjectSearch] = useState('');
  const [projectModeFilter, setProjectModeFilter] = useState<'ALL' | 'EBOOK' | 'WHITEBOARD' | 'TEMPLATES' | 'HYBRID'>('ALL');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleDeleteProject(proj: StudioProjectSummary) {
    if (
      !confirm(
        `Tem a certeza que deseja APAGAR o projeto "${proj.title}" do Project Hub?\n\nEsta ação remove o projeto do estúdio (produtos já publicados na loja não são afetados).`
      )
    ) {
      return;
    }
    setDeletingProjectId(proj.id);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/ai-studio/projects/${proj.id}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Não foi possível apagar o projeto.');
      setProjects((prev) => prev.filter((item) => item.id !== proj.id));
      setFeedback(`🗑️ Projeto "${proj.title}" removido do Project Hub.`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao apagar projeto.');
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } finally {
      setDeletingProjectId(null);
    }
  }

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('hotm_aistudio_projects_view_v1');
      if (saved === 'MOSAIC' || saved === 'DETAILS') setProjectsViewMode(saved);
    } catch {
      // ignore
    }
  }, []);

  const changeProjectsViewMode = (mode: 'MOSAIC' | 'DETAILS') => {
    setProjectsViewMode(mode);
    try {
      window.localStorage.setItem('hotm_aistudio_projects_view_v1', mode);
    } catch {
      // ignore
    }
  };

  async function handlePublishLinkedProduct(productId: string, projectTitleLabel: string, projectId?: string) {
    setPublishingProductId(productId);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/products/${productId}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'PUBLISHED', reason: 'Publicação directa a partir do Project Hub' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 404 && projectId) {
          // Produto comercial vinculado foi eliminado — recria automaticamente o produto comercial para o utilizador editar/publicar
          const promoRes = await fetch(`/api/v1/ai-studio/projects/${projectId}/promote-to-product`, {
            method: 'POST',
          });
          const promoData = await promoRes.json().catch(() => ({}));
          if (promoRes.ok && promoData.product?.id) {
            setFeedback(`✨ Produto comercial recriado para "${projectTitleLabel}"! A abrir Edição para definir o preço e publicar...`);
            router.push(`/dashboard/products/${promoData.product.id}/edit`);
            return;
          }
        }
        throw new Error(data.error || 'Não foi possível publicar o produto. Verifique preço e entregável.');
      }
      setFeedback(`🚀 "${projectTitleLabel}" publicado com sucesso! A abrir no Hotplace...`);
      router.push('/marketplace');
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao publicar produto.');
    } finally {
      setPublishingProductId(null);
    }
  }

  async function loadData() {
    setIsLoading(true);
    try {
      const [prodRes, projRes] = await Promise.all([
        fetch('/api/v1/products'),
        fetch('/api/v1/ai-studio/projects'),
      ]);
      const prodData = await prodRes.json().catch(() => ({}));
      const projData = await projRes.json().catch(() => ({}));

      if (prodRes.ok && Array.isArray(prodData.products)) {
        setProducts(prodData.products);
        if (prodData.products.length > 0 && !selectedProductId) {
          setSelectedProductId(String(prodData.products[0].id));
        }
      }
      if (projRes.ok && Array.isArray(projData.projects)) {
        setProjects(projData.projects);
      }
    } catch {
      setError('Não foi possível carregar os seus projetos e produtos.');
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function openStudio(productId: string, tab = selectedTab) {
    router.push(`/dashboard/products/${productId}/ai-studio?tab=${encodeURIComponent(tab)}`);
  }

  async function handleCreateStandaloneProject(e: React.FormEvent) {
    e.preventDefault();
    if (!projectTitle.trim()) return;
    setIsCreating(true);
    setError(null);
    setFeedback(null);
    try {
      const selectedModeObj = STUDIO_MODES.find((m) => m.tab === selectedTab) || STUDIO_MODES[0];
      const parsedPriceMajor = suggestedPriceKz.trim() === '' ? null : Number(suggestedPriceKz);
      if (parsedPriceMajor !== null && (!Number.isFinite(parsedPriceMajor) || parsedPriceMajor < 0)) {
        throw new Error('Informe um preço sugerido válido (0 ou superior) ou deixe em branco.');
      }

      const res = await fetch('/api/v1/ai-studio/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: null,
          title: projectTitle.trim(),
          topic: (projectTopic.trim() || projectTitle.trim()).slice(0, 240),
          summary: projectTopic.trim() || null,
          niche: projectNiche,
          mode: selectedModeObj.mode,
          suggestedPriceMinor: parsedPriceMajor !== null ? Math.round(parsedPriceMajor * 100) : null,
          currency: 'AOA',
          productionStatus: 'IDEATION',
          activeStudios: [selectedModeObj.mode],
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.project?.id) {
        throw new Error(data.error || 'Falha ao criar projeto no Project Hub.');
      }
      setProjectTitle('');
      setProjectTopic('');
      setSuggestedPriceKz('');
      setFeedback(`Projeto "${data.project.title}" criado no Project Hub! Já pode convertê-lo em produto quando estiver pronto.`);
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao criar projeto.');
    } finally {
      setIsCreating(false);
    }
  }

  async function handlePromoteProject(project: StudioProjectSummary) {
    setPromotingId(project.id);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/ai-studio/projects/${project.id}/promote-to-product`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey: `promote:${project.id}`,
          priceAmountMinor: project.suggestedPriceMinor,
          currency: (project.currency as 'AOA' | 'USD' | 'EUR' | 'BRL') || 'AOA',
          enableAffiliate: false,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.productId) {
        throw new Error(data.error || 'Falha ao converter projeto em produto.');
      }

      const statusHint =
        data.commercialReadiness === 'PENDENTE'
          ? 'Produto em DRAFT (defina o preço real antes de publicar no Hotplace).'
          : 'Produto criado/sincronizado com oferta e preço reais em DRAFT.';

      setFeedback(`✅ ${statusHint}`);
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao converter projeto em produto.');
    } finally {
      setPromotingId(null);
    }
  }

  const filteredProjects = projects.filter((proj) => {
    const matchesMode =
      projectModeFilter === 'ALL' ||
      proj.mode === projectModeFilter ||
      proj.activeStudios.includes(projectModeFilter);
    const q = projectSearch.trim().toLowerCase();
    const matchesQuery =
      !q ||
      proj.title.toLowerCase().includes(q) ||
      (proj.topic || '').toLowerCase().includes(q) ||
      (proj.summary || '').toLowerCase().includes(q);
    return matchesMode && matchesQuery;
  });

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <Link href="/dashboard" className="text-xs font-bold text-orange-600 hover:underline">
            ← Voltar ao Painel Geral
          </Link>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight mt-1">
            ✨ Project Hub &amp; Estúdio IA HOT-M
          </h1>
          <p className="text-sm text-slate-500">
            Crie projetos livres no Estúdio IA, combine múltiplos Studios e converta em produto comercial sem repetir dados.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/dashboard/creative-agent"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-orange-600 to-rose-600 hover:from-orange-500 hover:to-rose-500 text-white text-xs font-black shadow-sm transition"
          >
            <span>✨</span>
            <span>HOT-M AI Agent (Creative) →</span>
          </Link>
          <button
            type="button"
            disabled={isLoading}
            onClick={() => {
              const targetId = selectedProductId || products[0]?.id;
              if (targetId) {
                openStudio(targetId, selectedTab);
              } else {
                router.push('/dashboard/products/new');
              }
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white text-xs font-black shadow-sm transition disabled:opacity-50"
          >
            <span>🤖</span>
            <span>Estúdio IA &amp; Avatares HOT-M →</span>
          </button>
          <Link
            href="/dashboard/products"
            className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            Ver Meus Produtos ({products.length})
          </Link>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-semibold border border-rose-200 dark:border-rose-900">
          ⚠️ {error}
        </div>
      )}

      {feedback && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-semibold border border-emerald-200 dark:border-emerald-900">
          {feedback}
        </div>
      )}

      {/* Navegação Limpa em 3 Abas */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-1.5 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        {[
          { id: 'CREATE' as const, label: '✨ 1. Criar Novo' },
          { id: 'PROJECTS' as const, label: `📁 2. Meus Projetos (${projects.length})` },
          { id: 'ASSETS' as const, label: '🗂️ 3. Produtos & Ativos' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveHubTab(t.id)}
            className={`py-2.5 px-4 rounded-xl text-xs font-black transition ${
              activeHubTab === t.id
                ? 'bg-orange-600 text-white shadow-md'
                : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ABA 1: Criar Novo Projeto */}
      {activeHubTab === 'CREATE' && (
      <div className="space-y-5">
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

      {/* 2. Criar Projeto Livre (Essencial primeiro + opções extras colapsáveis) */}
      <form
        onSubmit={handleCreateStandaloneProject}
        className="p-5 rounded-2xl border border-orange-300/80 dark:border-orange-900 bg-orange-50/40 dark:bg-orange-950/20 space-y-3"
      >
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="font-black text-base">Começar Novo Projeto</h2>
          <button
            type="button"
            onClick={() => setShowAdvancedCreate((v) => !v)}
            className="text-[11px] font-bold text-orange-700 dark:text-orange-300 hover:underline"
          >
            {showAdvancedCreate ? '▲ Esconder opções extras' : '⚙️ Mais opções (Nicho & Preço)'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <input
            type="text"
            required
            value={projectTitle}
            onChange={(e) => {
              const val = e.target.value;
              setProjectTitle(val);
              if (val.trim() === '') {
                setProjectTopic('');
                setSuggestedPriceKz('');
              }
            }}
            placeholder="Título do projeto (ex: Guia Prático de Finanças BODIVA)"
            className="sm:col-span-5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm"
          />
          <input
            type="text"
            value={projectTopic}
            onChange={(e) => setProjectTopic(e.target.value)}
            placeholder="Resumo curto do tema (opcional)"
            className="sm:col-span-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm"
          />
          <button
            type="submit"
            disabled={isCreating || !projectTitle.trim()}
            className="sm:col-span-3 px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-black shadow-sm transition disabled:opacity-50"
          >
            {isCreating ? 'A criar...' : '✨ Criar Projeto'}
          </button>
        </div>

        {showAdvancedCreate && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <select
              value={projectNiche}
              onChange={(e) => setProjectNiche(e.target.value)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm font-semibold"
            >
              <option value="BUSINESS">🚀 Negócios &amp; Empreendedorismo</option>
              <option value="MARKETING">📈 Marketing &amp; Vendas</option>
              <option value="FINANCE">💰 Finanças &amp; BODIVA</option>
              <option value="TECH">💻 Tecnologia &amp; IA</option>
              <option value="EDUCATION">📚 Educação &amp; Idiomas</option>
            </select>

            <input
              type="number"
              min="0"
              step="100"
              value={suggestedPriceKz}
              onChange={(e) => setSuggestedPriceKz(e.target.value)}
              placeholder="Preço sugerido em Kz (opcional)"
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm"
            />
          </div>
        )}
      </form>
      </div>
      )}

      {/* ABA 2: Os Meus Projetos do Estúdio */}
      {activeHubTab === 'PROJECTS' && (
      <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-black text-base">Os Meus Projetos do Estúdio ({projects.length})</h2>
            <span className="text-xs text-slate-500">Filtre, abra ou converta em produto comercial</span>
          </div>
          <div
            role="group"
            aria-label="Modo de visualização dos projetos"
            className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 p-1 gap-1"
          >
            <button
              type="button"
              onClick={() => changeProjectsViewMode('MOSAIC')}
              aria-pressed={projectsViewMode === 'MOSAIC'}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                projectsViewMode === 'MOSAIC'
                  ? 'bg-orange-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              ⊞ Mosaico
            </button>
            <button
              type="button"
              onClick={() => changeProjectsViewMode('DETAILS')}
              aria-pressed={projectsViewMode === 'DETAILS'}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                projectsViewMode === 'DETAILS'
                  ? 'bg-orange-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              ☰ Linhas em Detalhes
            </button>
          </div>
        </div>

        {/* Busca rápida + Filtro por Estúdio */}
        <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
          <input
            type="search"
            value={projectSearch}
            onChange={(e) => setProjectSearch(e.target.value)}
            placeholder="🔍 Pesquisar projeto por título ou tema..."
            className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-xs"
          />
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            {(
              [
                { id: 'ALL', label: 'Todos' },
                { id: 'EBOOK', label: '📘 E-books' },
                { id: 'WHITEBOARD', label: '✏️ Whiteboard' },
                { id: 'TEMPLATES', label: '🧩 Templates' },
                { id: 'HYBRID', label: '🎬 Hybrid' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setProjectModeFilter(f.id)}
                className={`px-2.5 py-1.5 rounded-lg font-bold transition ${
                  projectModeFilter === f.id
                    ? 'bg-orange-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <p className="text-xs text-slate-400">A carregar projetos...</p>
        ) : filteredProjects.length === 0 ? (
          <p className="text-xs text-slate-500">
            {projects.length === 0
              ? 'Ainda não tem projetos no Project Hub. Crie o seu primeiro projeto na aba Criar Novo.'
              : 'Nenhum projeto encontrado para este filtro/pesquisa.'}
          </p>
        ) : projectsViewMode === 'MOSAIC' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredProjects.map((proj) => {
              const priceLabel =
                proj.suggestedPriceMinor !== null
                  ? `${(proj.suggestedPriceMinor / 100).toLocaleString('pt-AO')} ${proj.currency === 'AOA' ? 'Kz' : proj.currency}`
                  : 'Sem preço definido (DRAFT)';

              return (
                <div
                  key={proj.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {proj.activeStudios.join(' + ')}
                      </span>
                      <span
                        className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                          proj.productId
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                            : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                        }`}
                      >
                        {proj.productId ? '✓ Produto Associado' : proj.productionStatus}
                      </span>
                    </div>
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white">{proj.title}</h3>
                    <p className="text-xs text-slate-500 line-clamp-2">{proj.summary || proj.topic}</p>
                    <p className="text-xs font-semibold text-orange-600 dark:text-orange-400">
                      💰 {priceLabel}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-800">
                    <button
                      type="button"
                      disabled={promotingId === proj.id}
                      onClick={() => handlePromoteProject(proj)}
                      className="flex-1 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-orange-600 hover:bg-slate-800 dark:hover:bg-orange-500 text-white text-xs font-bold transition disabled:opacity-50"
                    >
                      {promotingId === proj.id
                        ? 'A processar...'
                        : proj.productId
                        ? '🔄 Sincronizar Produto'
                        : '🚀 Converter em Produto'}
                    </button>

                    {proj.productId && (() => {
                      const linked = products.find((item) => item.id === proj.productId) as
                        | { id: string; status?: string; is_ready_to_publish?: boolean }
                        | undefined;
                      const isPublished = linked?.status === 'PUBLISHED';
                      const isReady = Boolean(linked && linked.is_ready_to_publish !== false && proj.suggestedPriceMinor !== null);

                      return (
                        <>
                          {isPublished ? (
                            <span className="px-3 py-1.5 rounded-lg bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 text-xs font-black">
                              ✅ Publicado
                            </span>
                          ) : isReady ? (
                            <button
                              type="button"
                              disabled={publishingProductId === proj.productId}
                              onClick={() => void handlePublishLinkedProduct(proj.productId!, proj.title, proj.id)}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition disabled:opacity-50"
                            >
                              {publishingProductId === proj.productId ? 'A publicar...' : '🚀 Publicar'}
                            </button>
                          ) : (
                            <Link
                              href={`/dashboard/products/${proj.productId}/edit`}
                              title="Produto ainda em criação (falta preço ou material pronto). Clique para concluir."
                              className="px-3 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 text-xs font-black transition"
                            >
                              🛠️ Produto em criação
                            </Link>
                          )}
                          <button
                            type="button"
                            onClick={() => openStudio(proj.productId!, mapModeToTab(proj.mode))}
                            className="px-3 py-1.5 rounded-lg border border-orange-300 dark:border-orange-800 text-orange-700 dark:text-orange-300 text-xs font-bold hover:bg-orange-50 dark:hover:bg-orange-950/30 transition"
                          >
                            Abrir Studio
                          </button>
                          <Link
                            href={`/dashboard/products/${proj.productId}/edit`}
                            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                          >
                            Configurar
                          </Link>
                        </>
                      );
                    })()}

                    <button
                      type="button"
                      disabled={deletingProjectId === proj.id}
                      onClick={() => void handleDeleteProject(proj)}
                      title="Apagar este projeto do Project Hub"
                      className="px-3 py-1.5 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-xs font-bold transition disabled:opacity-50"
                    >
                      {deletingProjectId === proj.id ? '...' : '🗑️ Apagar'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden">
            {filteredProjects.map((proj) => {
              const priceLabel =
                proj.suggestedPriceMinor !== null
                  ? `${(proj.suggestedPriceMinor / 100).toLocaleString('pt-AO')} ${proj.currency === 'AOA' ? 'Kz' : proj.currency}`
                  : 'Sem preço definido (DRAFT)';

              return (
                <div
                  key={proj.id}
                  className="p-4 bg-slate-50/40 dark:bg-slate-950/40 hover:bg-slate-50 dark:hover:bg-slate-800/40 flex flex-col lg:flex-row lg:items-center justify-between gap-3 transition"
                >
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex items-center flex-wrap gap-2">
                      <h3 className="font-black text-sm text-slate-900 dark:text-white">{proj.title}</h3>
                      <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {proj.activeStudios.join(' + ')}
                      </span>
                      <span
                        className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                          proj.productId
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                            : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                        }`}
                      >
                        {proj.productId ? '✓ Produto Associado' : proj.productionStatus}
                      </span>
                      <span className="text-xs font-bold text-orange-600 dark:text-orange-400">
                        💰 {priceLabel}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 line-clamp-2">{proj.summary || proj.topic}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={promotingId === proj.id}
                      onClick={() => handlePromoteProject(proj)}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-orange-600 hover:bg-slate-800 dark:hover:bg-orange-500 text-white text-xs font-bold transition disabled:opacity-50"
                    >
                      {promotingId === proj.id
                        ? 'A processar...'
                        : proj.productId
                        ? '🔄 Sincronizar'
                        : '🚀 Converter'}
                    </button>
                    {proj.productId && (() => {
                      const linked = products.find((item) => item.id === proj.productId) as
                        | { id: string; status?: string; is_ready_to_publish?: boolean }
                        | undefined;
                      const isPublished = linked?.status === 'PUBLISHED';
                      const isReady = Boolean(linked && linked.is_ready_to_publish !== false && proj.suggestedPriceMinor !== null);

                      return (
                        <>
                          {isPublished ? (
                            <span className="px-3 py-1.5 rounded-lg bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 text-xs font-black">
                              ✅ Publicado
                            </span>
                          ) : isReady ? (
                            <button
                              type="button"
                              disabled={publishingProductId === proj.productId}
                              onClick={() => void handlePublishLinkedProduct(proj.productId!, proj.title, proj.id)}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition disabled:opacity-50"
                            >
                              {publishingProductId === proj.productId ? 'A publicar...' : '🚀 Publicar'}
                            </button>
                          ) : (
                            <Link
                              href={`/dashboard/products/${proj.productId}/edit`}
                              title="Produto ainda em criação (falta preço ou material pronto). Clique para concluir."
                              className="px-3 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 text-xs font-black transition"
                            >
                              🛠️ Produto em criação
                            </Link>
                          )}
                          <button
                            type="button"
                            onClick={() => openStudio(proj.productId!, mapModeToTab(proj.mode))}
                            className="px-3 py-1.5 rounded-lg border border-orange-300 dark:border-orange-800 text-orange-700 dark:text-orange-300 text-xs font-bold transition"
                          >
                            Studio
                          </button>
                          <Link
                            href={`/dashboard/products/${proj.productId}/edit`}
                            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold transition"
                          >
                            Configurar
                          </Link>
                        </>
                      );
                    })()}
                    <button
                      type="button"
                      disabled={deletingProjectId === proj.id}
                      onClick={() => void handleDeleteProject(proj)}
                      title="Apagar este projeto do Project Hub"
                      className="px-3 py-1.5 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-xs font-bold transition disabled:opacity-50"
                    >
                      {deletingProjectId === proj.id ? '...' : '🗑️ Apagar'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      )}

      {/* ABA 3: Produtos Existentes & Biblioteca de Ativos */}
      {activeHubTab === 'ASSETS' && (
      <div className="space-y-5">
      {/* 5. Abrir Diretamente num Produto Existente */}
      <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
        <h2 className="font-black text-base">Abrir Estúdio num Produto Existente</h2>
        {isLoading ? (
          <p className="text-xs text-slate-400">A carregar os seus produtos...</p>
        ) : products.length === 0 ? (
          <p className="text-xs text-slate-500">
            Ainda não tem produtos. Crie um projeto na Aba 1 e clique em &quot;Converter em Produto&quot;.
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

      {/* 4. Biblioteca Partilhada entre Studios */}
      <SharedAssetsLibraryPanel
        projects={projects.map((p) => ({ id: p.id, title: p.title }))}
        products={products.map((p) => ({ id: p.id, title: p.title }))}
      />
      </div>
      )}
    </div>
  );
}

export default function DashboardAiStudioHubPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-slate-500">A carregar Project Hub...</div>}>
      <AiStudioHubContent />
    </Suspense>
  );
}
