'use client';

import React, { useEffect, useState, useCallback, use } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import AiCreditsBanner from '@/components/ai-studio/AiCreditsBanner';
import type { WhiteboardProjectV2 } from '@/modules/whiteboard-studio/types';

const StudioLoader = () => (
  <div className="p-10 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center text-xs font-bold text-slate-500 animate-pulse">
    ⚡ A carregar Estúdio IA sob demanda...
  </div>
);

const WhiteboardStudio2Workspace = dynamic(
  () => import('@/components/whiteboard-studio/WhiteboardStudio2Workspace'),
  { ssr: false, loading: StudioLoader }
);

const EbookStudioWorkspace = dynamic(
  () => import('@/components/ebook-studio/EbookStudioWorkspace'),
  { ssr: false, loading: StudioLoader }
);

const TemplateAgentBuilderPanel = dynamic(
  () => import('@/components/ai-studio/TemplateAgentBuilderPanel'),
  { ssr: false, loading: StudioLoader }
);

interface AvatarPreset {
  id: string;
  name: string;
  role: string;
  style: string;
  voiceLabel: string;
  emoji: string;
  description: string;
}

interface ProviderStatus {
  groqConfigured: boolean;
  heygenConfigured: boolean;
  didConfigured: boolean;
  externalVideoSupported: boolean;
}

interface GeneratedLesson {
  title: string;
  durationMinutes: number;
  avatarScript: string;
  keyTakeaways: string[];
  videoUrl: string;
}

interface GeneratedModule {
  title: string;
  lessons: GeneratedLesson[];
}

interface CourseBlueprint {
  courseTitle: string;
  courseDescription: string;
  avatarPresetId: string;
  avatarName: string;
  generatedBy: 'GROQ_AI' | 'HOTM_TEMPLATE_ENGINE';
  modules: GeneratedModule[];
}

export default function ProductAiStudioPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: productId } = use(params);
  const router = useRouter();

  const [productTitle, setProductTitle] = useState('');
  const [myProducts, setMyProducts] = useState<Array<{ id: string; title: string }>>([]);
  const [activeStudioTab, setActiveStudioTab] = useState<
    'WHITEBOARD' | 'AVATAR' | 'HYBRID' | 'EBOOK' | 'TEMPLATES_AGENTS'
  >('WHITEBOARD');
  const [studioPreset, setStudioPreset] = useState<'hotplace8s' | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    const t = sp.get('tab');
    if (
      t === 'WHITEBOARD' ||
      t === 'AVATAR' ||
      t === 'HYBRID' ||
      t === 'EBOOK' ||
      t === 'TEMPLATES_AGENTS'
    ) {
      setActiveStudioTab(t);
    }
    if (sp.get('preset') === 'hotplace8s') {
      setActiveStudioTab('WHITEBOARD');
      setStudioPreset('hotplace8s');
    }
  }, []);
  const [providers, setProviders] = useState<ProviderStatus | null>(null);
  const [avatars, setAvatars] = useState<AvatarPreset[]>([]);

  // Generator Form
  const [topic, setTopic] = useState('');
  const [targetAudience, setTargetAudience] = useState('Empreendedores e profissionais em Angola');
  const [modulesCount, setModulesCount] = useState(3);
  const [lessonsPerModule, setLessonsPerModule] = useState(3);
  const [tone, setTone] = useState<'PROFISSIONAL' | 'DINAMICO' | 'DIDATICO' | 'EXECUTIVO'>('PROFISSIONAL');
  const [selectedAvatarId, setSelectedAvatarId] = useState('angola-exec-male');

  // Generated Blueprint
  const [blueprint, setBlueprint] = useState<CourseBlueprint | null>(null);

  // UI Feedback
  const [isLoading, setIsLoading] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [renderingKey, setRenderingKey] = useState<string | null>(null);
  const [expandingKey, setExpandingKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);

  // Whiteboard Studio 2.0 modal state for Hybrid & Avatar lessons
  const [activeWhiteboard, setActiveWhiteboard] = useState<{
    modIdx: number;
    lesIdx: number;
    project: WhiteboardProjectV2;
  } | null>(null);
  const [whiteboardLoadingKey, setWhiteboardLoadingKey] = useState<string | null>(null);

  const loadInitialData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [prodRes, statusRes, mineRes] = await Promise.all([
        fetch(`/api/v1/products/${productId}`),
        fetch('/api/v1/ai-studio/status'),
        fetch('/api/v1/products?mine=1'),
      ]);

      const prodData = await prodRes.json();
      if (prodRes.ok && prodData.product) {
        setProductTitle(prodData.product.title);
        setTopic((prev) => prev || prodData.product.title);
      }

      const mineData = await mineRes.json().catch(() => ({}));
      if (mineRes.ok && Array.isArray(mineData.products)) {
        setMyProducts(
          mineData.products.map((item: { id: string; title?: string }) => ({
            id: String(item.id),
            title: String(item.title || 'Produto sem título'),
          }))
        );
      }

      const statusData = await statusRes.json();
      if (statusRes.ok) {
        setProviders(statusData.providers);
        setAvatars(statusData.avatars || []);
      } else {
        setError(statusData.error || 'Erro ao carregar Estúdio IA.');
      }
    } catch {
      setError('Falha de conexão com o servidor.');
    } finally {
      setIsLoading(false);
    }
  }, [productId]);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  async function handleGenerateBlueprint(e: React.FormEvent) {
    e.preventDefault();
    if (!topic.trim()) {
      setError('Informe o tema do curso para gerar a estrutura.');
      return;
    }

    setIsGenerating(true);
    setError(null);
    setSuccess(null);
    setInfoNotice(null);

    try {
      const res = await fetch('/api/v1/ai-studio/generate-course', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: topic.trim(),
          targetAudience: targetAudience.trim(),
          modulesCount,
          lessonsPerModule,
          tone,
          avatarPresetId: selectedAvatarId,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Falha ao gerar estrutura do curso.');
      }

      setBlueprint(data.blueprint);
      setSuccess(
        data.blueprint.generatedBy === 'GROQ_AI'
          ? '✨ Estrutura e roteiros de avatar gerados com sucesso via Groq IA!'
          : '✨ Estrutura e roteiros de teleprompter gerados com sucesso pelo motor HOT-M Studio!'
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar curso.');
    } finally {
      setIsGenerating(false);
    }
  }

  function updateLessonField(
    modIdx: number,
    lesIdx: number,
    field: 'title' | 'avatarScript' | 'videoUrl',
    value: string
  ) {
    setBlueprint((prev) => {
      if (!prev) return prev;
      const nextModules = prev.modules.map((mod, mI) => {
        if (mI !== modIdx) return mod;
        return {
          ...mod,
          lessons: mod.lessons.map((les, lI) => (lI === lesIdx ? { ...les, [field]: value } : les)),
        };
      });
      return { ...prev, modules: nextModules };
    });
  }

  async function handleCopyScript(key: string, script: string) {
    try {
      await navigator.clipboard.writeText(script);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setError('Não foi possível copiar o roteiro automaticamente.');
    }
  }

  async function handleRenderWithProvider(
    modIdx: number,
    lesIdx: number,
    provider: 'HEYGEN' | 'DID'
  ) {
    if (!blueprint) return;
    const lesson = blueprint.modules[modIdx]?.lessons[lesIdx];
    if (!lesson) return;

    const key = `${modIdx}-${lesIdx}-${provider}`;
    setRenderingKey(key);
    setError(null);
    setInfoNotice(null);

    try {
      const res = await fetch('/api/v1/ai-studio/render-avatar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          script: lesson.avatarScript,
          avatarPresetId: blueprint.avatarPresetId,
          provider,
          lessonTitle: lesson.title,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Falha ao acionar provedor de avatar.');
      }

      setInfoNotice(data.result.message);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao conectar provedor de vídeo.');
    } finally {
      setRenderingKey(null);
    }
  }

  async function handleGenerateWhiteboard(modIdx: number, lesIdx: number) {
    if (!blueprint) return;
    const lesson = blueprint.modules[modIdx]?.lessons[lesIdx];
    if (!lesson) return;

    const key = `${modIdx}-${lesIdx}`;
    setWhiteboardLoadingKey(key);
    setError(null);
    setInfoNotice(null);

    try {
      const res = await fetch('/api/v1/ai-studio/whiteboard/v2/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          creationMode: 'SCRIPT',
          title: lesson.title,
          topic: `${blueprint.courseTitle} — ${lesson.title}`,
          sourceText: lesson.avatarScript,
          styleId: 'EDUCATIONAL',
          targetDurationMinutes: Math.max(1, Math.min(10, Math.round(lesson.durationMinutes || 2))),
          presenterName: blueprint.avatarName,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.project) {
        throw new Error(data.error || 'Falha ao gerar cenas no Whiteboard Studio 2.0.');
      }

      setActiveWhiteboard({
        modIdx,
        lesIdx,
        project: data.project as WhiteboardProjectV2,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao abrir Whiteboard Studio 2.0.');
    } finally {
      setWhiteboardLoadingKey(null);
    }
  }

  async function handleExpandLesson(modIdx: number, lesIdx: number) {
    if (!blueprint) return;
    const mod = blueprint.modules[modIdx];
    const lesson = mod?.lessons[lesIdx];
    if (!mod || !lesson) return;

    const key = `${modIdx}-${lesIdx}`;
    setExpandingKey(key);
    setError(null);
    setSuccess(null);

    try {
      const res = await fetch('/api/v1/ai-studio/expand-lesson', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseTitle: blueprint.courseTitle,
          moduleTitle: mod.title,
          lessonTitle: lesson.title,
          currentScript: lesson.avatarScript,
          avatarName: blueprint.avatarName,
          targetAudience,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao aprofundar aula');

      setBlueprint((prev) => {
        if (!prev) return prev;
        const modules = prev.modules.map((m, mi) => {
          if (mi !== modIdx) return m;
          return {
            ...m,
            lessons: m.lessons.map((l, li) =>
              li === lesIdx
                ? {
                    ...l,
                    avatarScript: data.avatarScript || l.avatarScript,
                    keyTakeaways:
                      Array.isArray(data.keyTakeaways) && data.keyTakeaways.length > 0
                        ? data.keyTakeaways
                        : l.keyTakeaways,
                    durationMinutes: data.durationMinutes || l.durationMinutes,
                  }
                : l
            ),
          };
        });
        return { ...prev, modules };
      });

      setSuccess(`✨ Aula "${lesson.title}" aprofundada para formato Masterclass!`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao aprofundar aula.');
    } finally {
      setExpandingKey(null);
    }
  }

  async function handlePublishToLms() {
    if (!blueprint) return;

    setIsPublishing(true);
    setError(null);
    setSuccess(null);

    try {
      const res = await fetch('/api/v1/ai-studio/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId,
          courseTitle: blueprint.courseTitle,
          courseDescription: blueprint.courseDescription,
          avatarName: blueprint.avatarName,
          modules: blueprint.modules,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Erro ao publicar módulos na Área de Membros.');
      }

      setSuccess(
        `🚀 Publicado na Área de Membros! ${data.modulesCreated} módulos e ${data.lessonsCreated} aulas adicionados ao curso.`
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao publicar no LMS.');
    } finally {
      setIsPublishing(false);
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-8">
      {/* Banner de Planos & Créditos AI Studio (Motor 8) */}
      <AiCreditsBanner />

      {/* Header */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 flex-wrap text-xs text-slate-500">
          <Link href="/dashboard" className="hover:text-slate-800 dark:hover:text-slate-200">
            Painel
          </Link>
          <span>/</span>
          <Link href="/dashboard/products" className="hover:text-slate-800 dark:hover:text-slate-200">
            Produtos
          </Link>
          <span>/</span>
          {myProducts.length > 0 ? (
            <select
              aria-label="Selecionar produto ativo no Estúdio IA"
              value={productId}
              onChange={(e) => {
                const nextVal = e.target.value;
                if (nextVal === '__NEW__') {
                  router.push('/dashboard/products/new');
                  return;
                }
                if (nextVal && nextVal !== productId) {
                  router.push(`/dashboard/products/${nextVal}/ai-studio?tab=${encodeURIComponent(activeStudioTab)}`);
                }
              }}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-bold text-slate-800 dark:text-slate-100 max-w-[260px] truncate cursor-pointer hover:border-indigo-500 transition"
              title="Trocar de produto no Estúdio IA"
            >
              {!myProducts.some((item) => item.id === productId) && (
                <option value={productId}>📦 {productTitle || productId}</option>
              )}
              {myProducts.map((item) => (
                <option key={item.id} value={item.id}>
                  📦 {item.title}
                </option>
              ))}
              <option value="__NEW__">➕ Criar Novo Produto...</option>
            </select>
          ) : (
            <span className="text-slate-700 dark:text-slate-300 font-semibold truncate max-w-xs">
              {productTitle || productId}
            </span>
          )}
          <span>/</span>
          <span className="text-indigo-600 dark:text-indigo-400 font-bold">Estúdio IA &amp; Avatares</span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white flex items-center gap-2">
              <span>🤖</span> Estúdio IA &amp; Avatares HOT-M
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Crie cursos inteiros apresentados por avatares virtuais: gere módulos e roteiros com IA, associe vídeos externos ou renderize via HeyGen / D-ID e publique direto no LMS.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <Link
              href={`/dashboard/products/${productId}/course`}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition"
            >
              📚 Ver Grade do Curso
            </Link>
            <Link
              href="/dashboard/products"
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              &larr; Voltar
            </Link>
          </div>
        </div>
      </div>

      {/* Status dos Motores Híbridos */}
      {!isLoading && providers && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold uppercase text-slate-400 block">Roteiros &amp; Grade</span>
              <span className="text-sm font-bold text-slate-900 dark:text-white">Groq IA / Studio</span>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                providers.groqConfigured
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400'
                  : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400'
              }`}
            >
              {providers.groqConfigured ? '● GROQ ATIVO' : '● MODO TEMPLATE'}
            </span>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold uppercase text-slate-400 block">Opção A (Externo)</span>
              <span className="text-sm font-bold text-slate-900 dark:text-white">Link Vídeo / MP4</span>
            </div>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400">
              ● PRONTO
            </span>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold uppercase text-slate-400 block">Opção B (API)</span>
              <span className="text-sm font-bold text-slate-900 dark:text-white">HeyGen Avatars</span>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                providers.heygenConfigured
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400'
                  : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
              }`}
            >
              {providers.heygenConfigured ? '● CONECTADO' : '○ AGUARDANDO KEY'}
            </span>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold uppercase text-slate-400 block">Opção B (API)</span>
              <span className="text-sm font-bold text-slate-900 dark:text-white">D-ID Talks</span>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                providers.didConfigured
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400'
                  : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
              }`}
            >
              {providers.didConfigured ? '● CONECTADO' : '○ AGUARDANDO KEY'}
            </span>
          </div>
        </div>
      )}

      {/* Navegação das 5 Modalidades do HOT-M AI Studio */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5">
        {[
          {
            id: 'WHITEBOARD' as const,
            emoji: '✏️',
            name: 'Whiteboard Studio 2.0',
            desc: 'Mão Virtual • 8 Estilos • MP4 4K',
            featured: true,
          },
          {
            id: 'HYBRID' as const,
            emoji: '✨',
            name: 'Hybrid Studio',
            desc: 'Curso Completo + Avatar + Whiteboard 2.0',
            featured: false,
          },
          {
            id: 'AVATAR' as const,
            emoji: '🎙️',
            name: 'Avatar Studio',
            desc: 'HeyGen • D-ID • Vídeos Externos',
            featured: false,
          },
          {
            id: 'EBOOK' as const,
            emoji: '📘',
            name: 'Estúdio Editorial',
            desc: 'eBooks • 10 Estilos • PDF',
            featured: true,
          },
          {
            id: 'TEMPLATES_AGENTS' as const,
            emoji: '🧩',
            name: 'Templates & Agentes',
            desc: 'Notion • CSV • SKILL.md • JSON',
            featured: true,
          },
        ].map((tab) => {
          const active = activeStudioTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveStudioTab(tab.id)}
              className={`p-3.5 rounded-2xl border-2 text-left transition ${
                active
                  ? 'border-orange-500 bg-orange-50/60 dark:bg-orange-950/30 ring-2 ring-orange-500/20 shadow-sm'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xl">{tab.emoji}</span>
                {tab.featured && (
                  <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-orange-600 text-white">
                    DESTAQUE
                  </span>
                )}
              </div>
              <span className="font-black text-sm block mt-1 text-slate-900 dark:text-white">
                {tab.name}
              </span>
              <span className="text-[11px] text-slate-500 block">{tab.desc}</span>
            </button>
          );
        })}
      </div>

      {/* Barra rápida Módulo Anterior / Próximo Módulo */}
      {(() => {
        const order: Array<{
          id: 'WHITEBOARD' | 'HYBRID' | 'AVATAR' | 'EBOOK' | 'TEMPLATES_AGENTS';
          label: string;
        }> = [
          { id: 'WHITEBOARD', label: 'Whiteboard Studio 2.0' },
          { id: 'HYBRID', label: 'Hybrid Studio' },
          { id: 'AVATAR', label: 'Avatar Studio' },
          { id: 'EBOOK', label: 'Estúdio Editorial (eBook)' },
          { id: 'TEMPLATES_AGENTS', label: 'Templates & Agentes' },
        ];
        const idx = order.findIndex((o) => o.id === activeStudioTab);
        const prev = idx > 0 ? order[idx - 1] : null;
        const next = idx >= 0 && idx < order.length - 1 ? order[idx + 1] : null;
        return (
          <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs">
            <button
              type="button"
              disabled={!prev}
              onClick={() => prev && setActiveStudioTab(prev.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:border-orange-500 font-bold disabled:opacity-40 transition"
            >
              ← {prev ? `Anterior: ${prev.label}` : 'Início dos Módulos'}
            </button>
            <span className="text-[11px] font-bold text-slate-500 hidden sm:inline">
              Módulo {idx + 1} de {order.length}
            </span>
            <button
              type="button"
              disabled={!next}
              onClick={() => next && setActiveStudioTab(next.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white font-bold disabled:opacity-40 transition"
            >
              {next ? `Seguinte: ${next.label}` : 'Último Módulo'} →
            </button>
          </div>
        );
      })()}

      {/* Modalidade Whiteboard Studio 2.0 */}
      {activeStudioTab === 'WHITEBOARD' && (
        <WhiteboardStudio2Workspace
          productId={productId}
          productTitle={productTitle}
          initialPreset={studioPreset}
        />
      )}

      {/* Modalidade Estúdio Editorial de eBooks (Novo Workspace Desacoplado) */}
      {activeStudioTab === 'EBOOK' && (
        <EbookStudioWorkspace
          productId={productId}
          productTitle={productTitle}
        />
      )}

      {/* Modalidade 5: Gerador de Templates & Agentes de IA + Skills */}
      {activeStudioTab === 'TEMPLATES_AGENTS' && (
        <TemplateAgentBuilderPanel productId={productId} productTitle={productTitle} />
      )}

      {/* Modalidade Avatar Studio & Hybrid Studio (Curso Completo + LMS) */}
      {(activeStudioTab === 'AVATAR' || activeStudioTab === 'HYBRID') && (
        <>
      {/* Alertas */}
      {error && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-sm">
          ⚠️ {error}
        </div>
      )}

      {success && (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 text-sm">
          ✅ {success}
        </div>
      )}

      {infoNotice && (
        <div className="p-4 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-900 text-indigo-800 dark:text-indigo-200 text-sm">
          🎬 {infoNotice}
        </div>
      )}

      {/* Passo 1: Escolher Avatar + Configurar Curso */}
      <form
        onSubmit={handleGenerateBlueprint}
        className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-6"
      >
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            1. Escolha o Instrutor Virtual (Avatar) e o Tema do Curso
          </h2>
          <p className="text-xs text-slate-500">
            O Estúdio gera a grade curricular completa e os roteiros de teleprompter adaptados ao estilo do avatar escolhido.
          </p>
        </div>

        {/* Cards de Avatares */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {avatars.map((av) => {
            const isSelected = selectedAvatarId === av.id;
            return (
              <div
                key={av.id}
                onClick={() => setSelectedAvatarId(av.id)}
                className={`cursor-pointer p-4 rounded-xl border-2 transition space-y-2 ${
                  isSelected
                    ? 'border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/30 ring-2 ring-indigo-500/20'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-2xl">{av.emoji}</span>
                  <input
                    type="radio"
                    name="avatarPreset"
                    checked={isSelected}
                    onChange={() => setSelectedAvatarId(av.id)}
                    className="accent-indigo-600"
                  />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">{av.name}</h3>
                  <p className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">{av.role}</p>
                </div>
                <p className="text-[11px] text-slate-500 leading-snug">{av.description}</p>
                <span className="inline-block text-[10px] font-semibold text-slate-400">{av.voiceLabel}</span>
              </div>
            );
          })}
        </div>

        {/* Inputs do Curso */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Tema Principal do Curso *
            </label>
            <input
              type="text"
              required
              value={topic}
              onChange={(e) => {
                const val = e.target.value;
                setTopic(val);
                if (val.trim() === '') {
                  setTargetAudience('');
                  setBlueprint(null);
                }
              }}
              placeholder="Ex: Automação de Vendas com IA e Multicaixa Express"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Público-Alvo
            </label>
            <input
              type="text"
              value={targetAudience}
              onChange={(e) => setTargetAudience(e.target.value)}
              placeholder="Ex: Empreendedores, criadores e estudantes em Angola"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Quantidade de Módulos (1–20)
            </label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setModulesCount((v) => Math.max(1, v - 1))}
                className="w-9 h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-black text-sm hover:border-orange-500 transition"
                aria-label="Diminuir módulos"
              >
                −
              </button>
              <input
                type="number"
                min={1}
                max={20}
                data-no-clear="true"
                value={modulesCount}
                onChange={(e) => {
                  const raw = e.target.value;
                  if (raw === '') return;
                  const n = Number(raw);
                  if (Number.isFinite(n)) setModulesCount(Math.min(20, Math.max(1, Math.round(n))));
                }}
                className="w-full text-center rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-black"
              />
              <button
                type="button"
                onClick={() => setModulesCount((v) => Math.min(20, v + 1))}
                className="w-9 h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-black text-sm hover:border-orange-500 transition"
                aria-label="Aumentar módulos"
              >
                +
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Aulas por Módulo (1–12 • Total: {modulesCount * lessonsPerModule} aulas)
            </label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setLessonsPerModule((v) => Math.max(1, v - 1))}
                className="w-9 h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-black text-sm hover:border-orange-500 transition"
                aria-label="Diminuir aulas por módulo"
              >
                −
              </button>
              <input
                type="number"
                min={1}
                max={12}
                data-no-clear="true"
                value={lessonsPerModule}
                onChange={(e) => {
                  const raw = e.target.value;
                  if (raw === '') return;
                  const n = Number(raw);
                  if (Number.isFinite(n)) setLessonsPerModule(Math.min(12, Math.max(1, Math.round(n))));
                }}
                className="w-full text-center rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-black"
              />
              <button
                type="button"
                onClick={() => setLessonsPerModule((v) => Math.min(12, v + 1))}
                className="w-9 h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-black text-sm hover:border-orange-500 transition"
                aria-label="Aumentar aulas por módulo"
              >
                +
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Tom de Apresentação
            </label>
            <select
              value={tone}
              onChange={(e) =>
                setTone(e.target.value as 'PROFISSIONAL' | 'DINAMICO' | 'DIDATICO' | 'EXECUTIVO')
              }
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm"
            >
              <option value="PROFISSIONAL">Profissional e Claro</option>
              <option value="DINAMICO">Dinâmico e Envolvente</option>
              <option value="DIDATICO">Didático Passo a Passo</option>
              <option value="EXECUTIVO">Executivo / Corporativo</option>
            </select>
          </div>
        </div>

        <button
          type="submit"
          disabled={isGenerating}
          className="w-full sm:w-auto px-6 py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white font-bold text-sm shadow-md transition disabled:opacity-50"
        >
          {isGenerating ? '✨ Gerando Módulos e Roteiros...' : '✨ Gerar Estrutura e Roteiros do Avatar'}
        </button>
      </form>

      {/* Passo 2: Revisar Roteiros, Anexar Vídeos de Avatar e Publicar */}
      {blueprint && (
        <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                2. Revisão de Roteiros &amp; Vídeos do Avatar ({blueprint.avatarName})
              </span>
              <h2 className="text-xl font-black text-slate-900 dark:text-white">{blueprint.courseTitle}</h2>
              <p className="text-xs text-slate-500 mt-0.5">{blueprint.courseDescription}</p>
            </div>

            <button
              onClick={handlePublishToLms}
              disabled={isPublishing}
              className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md transition disabled:opacity-50 whitespace-nowrap"
            >
              {isPublishing ? 'Publicando no LMS...' : '🚀 Publicar na Área de Membros'}
            </button>
          </div>

          <div className="space-y-6">
            {blueprint.modules.map((mod, mIdx) => (
              <div
                key={mIdx}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-4 space-y-4"
              >
                <h3 className="font-bold text-base text-slate-900 dark:text-white">{mod.title}</h3>

                <div className="space-y-4">
                  {mod.lessons.map((lesson, lIdx) => {
                    const copyId = `${mIdx}-${lIdx}`;
                    return (
                      <div
                        key={lIdx}
                        className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <input
                            type="text"
                            value={lesson.title}
                            onChange={(e) => updateLessonField(mIdx, lIdx, 'title', e.target.value)}
                            className="font-bold text-sm text-slate-900 dark:text-white bg-transparent border-b border-transparent focus:border-indigo-500 focus:outline-none flex-1"
                          />
                          <div className="flex items-center gap-2 flex-wrap">
                            <button
                              type="button"
                              disabled={expandingKey === copyId}
                              onClick={() => handleExpandLesson(mIdx, lIdx)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 transition disabled:opacity-50"
                            >
                              {expandingKey === copyId ? '✨ Aprofundando...' : '✨ Aprofundar Aula'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopyScript(copyId, lesson.avatarScript)}
                              className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 transition"
                            >
                              {copiedKey === copyId ? '✓ Roteiro Copiado!' : '📋 Copiar Roteiro'}
                            </button>
                            <button
                              type="button"
                              disabled={whiteboardLoadingKey === copyId}
                              onClick={() => handleGenerateWhiteboard(mIdx, lIdx)}
                              className="px-2.5 py-1 rounded-lg bg-orange-50 dark:bg-orange-950/60 hover:bg-orange-100 text-[11px] font-bold text-orange-700 dark:text-orange-300 transition"
                            >
                              {whiteboardLoadingKey === copyId
                                ? 'A abrir 2.0...'
                                : '✏️ Whiteboard Studio 2.0'}
                            </button>
                            <button
                              type="button"
                              disabled={renderingKey === `${mIdx}-${lIdx}-HEYGEN`}
                              onClick={() => handleRenderWithProvider(mIdx, lIdx, 'HEYGEN')}
                              className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 transition"
                            >
                              {renderingKey === `${mIdx}-${lIdx}-HEYGEN` ? 'Enviando...' : '🎬 Gerar HeyGen'}
                            </button>
                            <button
                              type="button"
                              disabled={renderingKey === `${mIdx}-${lIdx}-DID`}
                              onClick={() => handleRenderWithProvider(mIdx, lIdx, 'DID')}
                              className="px-2.5 py-1 rounded-lg bg-purple-50 dark:bg-purple-950/60 hover:bg-purple-100 text-[11px] font-bold text-purple-700 dark:text-purple-300 transition"
                            >
                              {renderingKey === `${mIdx}-${lIdx}-DID` ? 'Enviando...' : '🎭 Gerar D-ID'}
                            </button>
                          </div>
                        </div>

                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="block text-[11px] font-bold text-slate-400 uppercase">
                              Roteiro Completo da Aula (Teleprompter &amp; Conteúdo)
                            </label>
                            <span className="text-[11px] font-semibold text-slate-400">
                              {lesson.avatarScript.trim().split(/\s+/).filter(Boolean).length} palavras &bull; ~{lesson.durationMinutes} min
                            </span>
                          </div>
                          <textarea
                            rows={8}
                            value={lesson.avatarScript}
                            onChange={(e) => updateLessonField(mIdx, lIdx, 'avatarScript', e.target.value)}
                            className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-xs leading-relaxed text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                        </div>

                        {lesson.keyTakeaways && lesson.keyTakeaways.length > 0 && (
                          <div className="rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200/70 dark:border-slate-800 p-3">
                            <span className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">
                              ✅ Pontos-Chave &amp; Ações Práticas
                            </span>
                            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                              {lesson.keyTakeaways.map((item, kIdx) => (
                                <li key={kIdx} className="flex items-start gap-1.5">
                                  <span className="text-emerald-600 font-bold">•</span>
                                  <span>{item}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 uppercase mb-1">
                            URL do Vídeo do Avatar (Opção A — HeyGen / Synthesia / Vimeo / YouTube / MP4)
                          </label>
                          <input
                            type="url"
                            value={lesson.videoUrl}
                            onChange={(e) => updateLessonField(mIdx, lIdx, 'videoUrl', e.target.value)}
                            placeholder="Opcional: cole aqui o link do vídeo pronto (se deixar vazio, a aula é publicada em texto + roteiro)"
                            className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-end">
            <button
              onClick={handlePublishToLms}
              disabled={isPublishing}
              className="px-8 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md transition disabled:opacity-50"
            >
              {isPublishing ? 'Publicando na Área de Membros...' : '🚀 Publicar Todos os Módulos no Curso'}
            </button>
          </div>
        </div>
      )}
      {/* Modal Whiteboard Studio 2.0 para Aulas do Hybrid Studio & Avatar Studio */}
      {activeWhiteboard && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm overflow-y-auto p-3 sm:p-6">
          <div className="max-w-7xl mx-auto">
            <WhiteboardStudio2Workspace
              productId={productId}
              productTitle={productTitle}
              initialProject={activeWhiteboard.project}
              onClose={() => setActiveWhiteboard(null)}
              onVideoLinked={(videoUrl) => {
                updateLessonField(activeWhiteboard.modIdx, activeWhiteboard.lesIdx, 'videoUrl', videoUrl);
                setSuccess(
                  '✏️ Vídeo MP4 do Whiteboard Studio 2.0 vinculado à aula! Clique em "Publicar na Área de Membros" para guardar no curso.'
                );
                setActiveWhiteboard(null);
              }}
            />
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}
