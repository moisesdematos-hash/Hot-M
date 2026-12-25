'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Sparkles,
  Plus,
  Undo2,
  Redo2,
  Play,
  Download,
  Printer,
  Send,
  Trash2,
  Copy,
  ArrowUp,
  ArrowDown,
  BookOpen,
  History,
  X,
  ChevronLeft,
  ChevronRight,
  Wand2,
  ShieldCheck,
} from 'lucide-react';
import {
  CREATIVE_FORMAT_META,
  CREATIVE_LAYOUT_LABELS,
  CREATIVE_THEMES,
  type CreativeCard,
  type CreativeCardLayout,
  type CreativeDocument,
  type CreativeFormat,
  type CreativeThemeId,
} from '@/modules/creative-agent/types';
import { renderCreativeDocumentStandaloneHtml } from '@/modules/creative-agent/html-exporter';

interface SavedEbookSummary {
  projectId: string;
  productId?: string;
  title: string;
  updatedAt: string;
}

interface AgentMessage {
  id: string;
  role: 'user' | 'agent';
  text: string;
  requiresApproval?: boolean;
  timestamp: string;
}

const QUICK_PROMPTS = [
  'Apresentação executiva de lançamento de um curso de Finanças Pessoais em Angola',
  'Landing page de alta conversão para consultoria de Inteligência Artificial para empresas',
  'Carrossel viral de 6 cartões sobre como criar e vender produtos digitais na HOT-M',
  'Relatório executivo de estratégia comercial e crescimento para o mercado CPLP',
];

const QUICK_DESIGN_COMMANDS = [
  'Redesenha este cartão com layout mais visual',
  'Aplica estilo executivo escuro premium',
  'Melhora a composição visual sem alterar o conteúdo',
  'Adiciona um cartão de métricas de impacto',
  'Transforma este projeto numa apresentação',
  'Transforma este projeto num relatório executivo',
];

export default function CreativeAgentWorkspace() {
  const [creationMode, setCreationMode] = useState<'PROMPT' | 'FROM_EBOOK'>('PROMPT');
  const [prompt, setPrompt] = useState('');
  const [selectedFormat, setSelectedFormat] = useState<CreativeFormat>('PRESENTATION');
  const [selectedTheme, setSelectedTheme] = useState<CreativeThemeId>('HOTM_EDITORIAL');
  const [cardCount, setCardCount] = useState(6);

  const [savedEbooks, setSavedEbooks] = useState<SavedEbookSummary[]>([]);
  const [selectedEbookId, setSelectedEbookId] = useState('');

  // Document + Reversible Version History
  const [doc, setDoc] = useState<CreativeDocument | null>(null);
  const [past, setPast] = useState<CreativeDocument[]>([]);
  const [future, setFuture] = useState<CreativeDocument[]>([]);
  const [activeCardId, setActiveCardId] = useState<string | null>(null);

  // AI Design Agent Chat
  const [designCommand, setDesignCommand] = useState('');
  const [chatHistory, setChatHistory] = useState<AgentMessage[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isDesigning, setIsDesigning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Full-Screen Presentation Mode
  const [presentingIdx, setPresentingIdx] = useState<number | null>(null);
  const [showAuditLog, setShowAuditLog] = useState(false);

  // Load saved e-books for zero-duplication transformation
  useEffect(() => {
    async function loadSavedEbooks() {
      try {
        const res = await fetch('/api/v1/creative-agent/generate');
        const data = await res.json();
        if (res.ok && Array.isArray(data.ebooks)) {
          setSavedEbooks(data.ebooks);
          if (data.ebooks[0]?.projectId) {
            setSelectedEbookId(String(data.ebooks[0].projectId));
          }
        }
      } catch {
        // non-blocking
      }
    }
    void loadSavedEbooks();
  }, []);

  // Keyboard navigation in presentation mode
  useEffect(() => {
    if (presentingIdx === null || !doc) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPresentingIdx(null);
      if (e.key === 'ArrowRight' || e.key === ' ') {
        setPresentingIdx((prev) => (prev === null ? null : Math.min(doc.cards.length - 1, prev + 1)));
      }
      if (e.key === 'ArrowLeft') {
        setPresentingIdx((prev) => (prev === null ? null : Math.max(0, prev - 1)));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [presentingIdx, doc]);

  const activeTheme = useMemo(
    () => CREATIVE_THEMES[doc?.themeId || selectedTheme] || CREATIVE_THEMES.HOTM_EDITORIAL,
    [doc?.themeId, selectedTheme]
  );

  function commitDoc(next: CreativeDocument) {
    setDoc((prev) => {
      if (prev) setPast((p) => [...p.slice(-24), prev]);
      setFuture([]);
      return next;
    });
  }

  function undo() {
    if (past.length === 0 || !doc) return;
    const previous = past[past.length - 1]!;
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [doc, ...f.slice(0, 24)]);
    setDoc(previous);
    setNotice('↩️ Alteração revertida com sucesso.');
  }

  function redo() {
    if (future.length === 0 || !doc) return;
    const next = future[0]!;
    setFuture((f) => f.slice(1));
    setPast((p) => [...p.slice(-24), doc]);
    setDoc(next);
  }

  async function handleGenerate() {
    if (creationMode === 'PROMPT' && prompt.trim().length < 3) {
      setError('Escreva uma ideia ou tema para o HOT-M AI Agent criar.');
      return;
    }
    if (creationMode === 'FROM_EBOOK' && !selectedEbookId) {
      setError('Selecione um e-book existente para transformar.');
      return;
    }

    setIsGenerating(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/v1/creative-agent/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: creationMode,
          prompt: prompt.trim() || undefined,
          format: selectedFormat,
          themeId: selectedTheme,
          cardCount,
          sourceProjectId: creationMode === 'FROM_EBOOK' ? selectedEbookId : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao gerar projeto criativo.');

      const created = data.document as CreativeDocument;
      setDoc(created);
      setPast([]);
      setFuture([]);
      setActiveCardId(created.cards[0]?.id || null);
      setChatHistory([
        {
          id: `msg_${Date.now()}`,
          role: 'agent',
          text: `✨ Projeto "${created.title}" pronto com ${created.cards.length} cartões (${CREATIVE_FORMAT_META[created.format].label}). Pode editar qualquer cartão diretamente ou enviar-me comandos de design aqui!`,
          timestamp: new Date().toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
      setNotice(`✅ Projeto criado via ${data.providerUsed || 'HOT-M AI Core Gateway'}.`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar projeto.');
    } finally {
      setIsGenerating(false);
    }
  }

  async function handleDesignCommand(cmdOverride?: string) {
    const cmd = (cmdOverride ?? designCommand).trim();
    if (!doc || !cmd || isDesigning) return;

    setIsDesigning(true);
    setError(null);
    setNotice(null);
    setDesignCommand('');

    const userMsg: AgentMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: cmd,
      timestamp: new Date().toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit' }),
    };
    setChatHistory((prev) => [...prev, userMsg]);

    try {
      const res = await fetch('/api/v1/creative-agent/design', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          document: doc,
          command: cmd,
          activeCardId: activeCardId || doc.cards[0]?.id,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao executar comando no AI Design Agent.');

      if (!data.requiresApproval && data.document) {
        commitDoc(data.document as CreativeDocument);
      }

      setChatHistory((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'agent',
          text: data.summary || 'Alteração aplicada com sucesso.',
          requiresApproval: Boolean(data.requiresApproval),
          timestamp: new Date().toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro no AI Design Agent.';
      setError(msg);
      setChatHistory((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: 'agent',
          text: `⚠️ ${msg}`,
          timestamp: new Date().toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setIsDesigning(false);
    }
  }

  function updateCard(cardId: string, patch: Partial<CreativeCard>) {
    if (!doc) return;
    commitDoc({
      ...doc,
      cards: doc.cards.map((c) => (c.id === cardId ? { ...c, ...patch } : c)),
      updatedAt: new Date().toISOString(),
    });
  }

  function moveCard(idx: number, dir: -1 | 1) {
    if (!doc) return;
    const target = idx + dir;
    if (target < 0 || target >= doc.cards.length) return;
    const nextCards = [...doc.cards];
    const [moved] = nextCards.splice(idx, 1);
    if (!moved) return;
    nextCards.splice(target, 0, moved);
    commitDoc({ ...doc, cards: nextCards, updatedAt: new Date().toISOString() });
  }

  function addBlankCard() {
    if (!doc) return;
    const newCard: CreativeCard = {
      id: `card_${Date.now().toString(36)}`,
      layout: 'BULLETS_GRID',
      eyebrow: `SECÇÃO ${doc.cards.length + 1}`,
      title: 'Novo Cartão Visual',
      subtitle: 'Clique diretamente para editar ou peça ao AI Design Agent para redesenhar.',
      body: '',
      bullets: ['Primeiro ponto-chave', 'Segundo ponto-chave', 'Terceiro ponto-chave'],
      metrics: [],
      columns: [],
    };
    commitDoc({
      ...doc,
      cards: [...doc.cards, newCard],
      updatedAt: new Date().toISOString(),
    });
    setActiveCardId(newCard.id);
  }

  function duplicateCard(card: CreativeCard) {
    if (!doc) return;
    const copy: CreativeCard = { ...card, id: `card_${Date.now().toString(36)}`, title: `${card.title} (Cópia)` };
    const idx = doc.cards.findIndex((c) => c.id === card.id);
    const nextCards = [...doc.cards];
    nextCards.splice(idx + 1, 0, copy);
    commitDoc({ ...doc, cards: nextCards, updatedAt: new Date().toISOString() });
    setActiveCardId(copy.id);
  }

  function deleteCard(cardId: string) {
    if (!doc || doc.cards.length <= 1) return;
    const nextCards = doc.cards.filter((c) => c.id !== cardId);
    commitDoc({ ...doc, cards: nextCards, updatedAt: new Date().toISOString() });
    if (activeCardId === cardId) setActiveCardId(nextCards[0]?.id || null);
  }

  function handleExportHtml() {
    if (!doc) return;
    const html = renderCreativeDocumentStandaloneHtml(doc);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const slug = doc.title
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .slice(0, 40);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug || 'hotm_projeto'}_${doc.format.toLowerCase()}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setNotice('🌐 Ficheiro HTML Interativo exportado com sucesso!');
  }

  function handlePrintPdf() {
    if (!doc) return;
    const html = renderCreativeDocumentStandaloneHtml(doc);
    const win = window.open('', '_blank');
    if (win) {
      win.document.write(html);
      win.document.close();
      setTimeout(() => win.print(), 350);
    }
  }

  // =========================================================================
  // CREATION HUB (No active document yet)
  // =========================================================================
  if (!doc) {
    return (
      <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-orange-100 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 text-[11px] font-black mb-2">
              <Sparkles className="w-3.5 h-3.5" />
              HOT-M AI AGENT • CREATIVE INTELLIGENCE STUDIO
            </div>
            <h1 className="text-3xl font-black tracking-tight text-slate-900 dark:text-white">
              Criar, Transformar &amp; Editar com Inteligência Visual
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Crie apresentações, documentos executivos, landing pages, carrosséis e infográficos — ou transforme qualquer E-book existente em segundos.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/dashboard/ai-studio"
              className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold hover:border-orange-500 transition"
            >
              ✨ Project Hub
            </Link>
            <Link
              href="/dashboard/products"
              className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold hover:border-orange-500 transition"
            >
              📦 Meus Produtos
            </Link>
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs font-semibold">
            ⚠️ {error}
          </div>
        )}

        {/* Mode Switcher */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setCreationMode('PROMPT')}
            className={`p-4 rounded-2xl border-2 text-left transition ${
              creationMode === 'PROMPT'
                ? 'border-orange-600 bg-orange-50/70 dark:bg-orange-950/30'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-orange-400'
            }`}
          >
            <div className="font-black text-sm flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-orange-600" />
              1. Criar a partir de uma Ideia / Briefing
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Descreva o que precisa e o AI Core Gateway monta a narrativa, os cartões e o design completo.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setCreationMode('FROM_EBOOK')}
            className={`p-4 rounded-2xl border-2 text-left transition ${
              creationMode === 'FROM_EBOOK'
                ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/30'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-400'
            }`}
          >
            <div className="font-black text-sm flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-indigo-600" />
              2. Transformar E-book Existente ({savedEbooks.length} guardados)
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Reutiliza os e-books do Estúdio Editorial HOT-M e converte em Apresentação, Carrossel ou Landing Page.
            </p>
          </button>
        </div>

        {/* Format Picker */}
        <div className="space-y-2">
          <label className="block text-xs font-black uppercase tracking-wider text-slate-500">
            Formato de Saída
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {(Object.keys(CREATIVE_FORMAT_META) as CreativeFormat[]).map((fmt) => {
              const meta = CREATIVE_FORMAT_META[fmt];
              return (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setSelectedFormat(fmt)}
                  className={`p-3 rounded-2xl border-2 text-left transition ${
                    selectedFormat === fmt
                      ? 'border-orange-600 bg-orange-50/70 dark:bg-orange-950/30 shadow-xs'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-400'
                  }`}
                >
                  <div className="text-xl">{meta.emoji}</div>
                  <div className="font-black text-xs mt-1">{meta.label}</div>
                  <p className="text-[10px] text-slate-500 mt-0.5 line-clamp-2">{meta.description}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Theme Picker */}
        <div className="space-y-2">
          <label className="block text-xs font-black uppercase tracking-wider text-slate-500">
            Tema Visual
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {(Object.keys(CREATIVE_THEMES) as CreativeThemeId[]).map((tId) => {
              const t = CREATIVE_THEMES[tId];
              return (
                <button
                  key={tId}
                  type="button"
                  onClick={() => setSelectedTheme(tId)}
                  className={`p-2.5 rounded-xl border-2 text-left transition ${
                    selectedTheme === tId
                      ? 'border-orange-600 ring-2 ring-orange-500/20'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-400'
                  }`}
                  style={{ background: t.cardBg, color: t.textPrimary }}
                >
                  <div className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-full shrink-0" style={{ background: t.accent }} />
                    <span className="font-black text-[11px] truncate">{t.name}</span>
                  </div>
                  <p className="text-[10px] mt-1 line-clamp-1 opacity-75">{t.tagline}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Input Panel */}
        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4 shadow-sm">
          {creationMode === 'PROMPT' ? (
            <>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                  O que deseja criar hoje?
                </label>
                <textarea
                  rows={3}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Ex: Apresentação executiva para captar investidores para uma fintech angolana..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent p-3 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/40"
                />
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-black uppercase text-slate-400">Exemplos:</span>
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setPrompt(q)}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-orange-100 dark:hover:bg-orange-950/40 text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition"
                  >
                    {q.slice(0, 52)}...
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-bold text-slate-500">N.º de Cartões:</span>
                  <select
                    value={cardCount}
                    onChange={(e) => setCardCount(Number(e.target.value))}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 font-bold"
                  >
                    {[4, 5, 6, 8, 10, 12].map((n) => (
                      <option key={n} value={n}>
                        {n} cartões
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={() => void handleGenerate()}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-orange-600 to-indigo-600 hover:from-orange-500 hover:to-indigo-500 text-white text-sm font-black shadow-md transition disabled:opacity-50"
                >
                  <Sparkles className="w-4 h-4" />
                  {isGenerating ? 'A criar composição inteligente...' : 'Gerar com HOT-M AI Agent'}
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              {savedEbooks.length === 0 ? (
                <div className="p-6 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2">
                  <p className="text-xs text-slate-500">
                    Ainda não tem e-books guardados no Estúdio Editorial. Crie um e-book primeiro ou use o modo <strong>Criar a partir de Ideia</strong> acima.
                  </p>
                  <Link
                    href="/dashboard/ai-studio"
                    className="inline-block px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold"
                  >
                    Abrir Estúdio Editorial →
                  </Link>
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                      Selecione o E-book do HOT-M para Transformar
                    </label>
                    <select
                      value={selectedEbookId}
                      onChange={(e) => setSelectedEbookId(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm font-bold"
                    >
                      {savedEbooks.map((eb) => (
                        <option key={eb.projectId} value={eb.projectId}>
                          📘 {eb.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={isGenerating}
                      onClick={() => void handleGenerate()}
                      className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white text-sm font-black shadow-md transition disabled:opacity-50"
                    >
                      <Wand2 className="w-4 h-4" />
                      {isGenerating
                        ? 'A transformar e-book...'
                        : `Transformar em ${CREATIVE_FORMAT_META[selectedFormat].label}`}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // UNIFIED VISUAL EDITOR (3-Column Gamma-Inspired HOT-M Workspace)
  // =========================================================================
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
      {/* Top Studio Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setDoc(null)}
            className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold hover:border-orange-500 transition"
          >
            ← Novo
          </button>
          <input
            type="text"
            value={doc.title}
            onChange={(e) => commitDoc({ ...doc, title: e.target.value })}
            className="bg-transparent font-black text-sm sm:text-base text-slate-900 dark:text-white focus:outline-none truncate max-w-[260px]"
          />
          <select
            value={doc.format}
            onChange={(e) =>
              commitDoc({ ...doc, format: e.target.value as CreativeFormat, updatedAt: new Date().toISOString() })
            }
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-[11px] font-bold"
          >
            {(Object.keys(CREATIVE_FORMAT_META) as CreativeFormat[]).map((f) => (
              <option key={f} value={f}>
                {CREATIVE_FORMAT_META[f].emoji} {CREATIVE_FORMAT_META[f].label}
              </option>
            ))}
          </select>
          <select
            value={doc.themeId}
            onChange={(e) =>
              commitDoc({ ...doc, themeId: e.target.value as CreativeThemeId, updatedAt: new Date().toISOString() })
            }
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-[11px] font-bold"
          >
            {(Object.keys(CREATIVE_THEMES) as CreativeThemeId[]).map((t) => (
              <option key={t} value={t}>
                🎨 {CREATIVE_THEMES[t].name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
            <button
              type="button"
              onClick={undo}
              disabled={past.length === 0}
              className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35"
              title="Desfazer (Reverter)"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={future.length === 0}
              className="p-1.5 border-l border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35"
              title="Refazer"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowAuditLog((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold hover:border-indigo-500"
            title="Histórico Auditável"
          >
            <History className="w-3.5 h-3.5" /> Auditoria ({doc.auditLog?.length || 0})
          </button>

          <button
            type="button"
            onClick={() => setPresentingIdx(0)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black"
          >
            <Play className="w-3.5 h-3.5" /> Apresentar
          </button>

          <button
            type="button"
            onClick={handleExportHtml}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black"
          >
            <Download className="w-3.5 h-3.5" /> HTML
          </button>

          <button
            type="button"
            onClick={handlePrintPdf}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-black"
          >
            <Printer className="w-3.5 h-3.5" /> PDF
          </button>
        </div>
      </header>

      {(error || notice) && (
        <div className="px-4 pt-3">
          {error && (
            <div className="p-2.5 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold">⚠️ {error}</div>
          )}
          {notice && (
            <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-bold">{notice}</div>
          )}
        </div>
      )}

      {/* 3-Column Body */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 p-4">
        {/* LEFT PANEL: Cards & Outline */}
        <aside className="lg:col-span-3 xl:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2.5 h-fit lg:sticky lg:top-16">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">
              Cartões ({doc.cards.length})
            </span>
            <button
              type="button"
              onClick={addBlankCard}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-[10px] font-black"
            >
              <Plus className="w-3 h-3" /> Cartão
            </button>
          </div>

          <div className="space-y-1.5 max-h-[65vh] overflow-y-auto pr-0.5">
            {doc.cards.map((card, idx) => (
              <div
                key={card.id}
                onClick={() => setActiveCardId(card.id)}
                className={`p-2.5 rounded-xl border cursor-pointer transition space-y-1 ${
                  activeCardId === card.id
                    ? 'border-orange-500 bg-orange-50/70 dark:bg-orange-950/30'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-400'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-black text-orange-600">
                    #{idx + 1} • {CREATIVE_LAYOUT_LABELS[card.layout]}
                  </span>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        moveCard(idx, -1);
                      }}
                      disabled={idx === 0}
                      className="p-0.5 text-slate-400 hover:text-slate-700 disabled:opacity-25"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        moveCard(idx, 1);
                      }}
                      disabled={idx === doc.cards.length - 1}
                      className="p-0.5 text-slate-400 hover:text-slate-700 disabled:opacity-25"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <div className="text-xs font-bold line-clamp-2">{card.title}</div>
              </div>
            ))}
          </div>
        </aside>

        {/* CENTER CANVAS: Visual Composition */}
        <main
          className="lg:col-span-6 xl:col-span-7 rounded-2xl p-4 sm:p-6 space-y-6 transition-colors"
          style={{ backgroundColor: activeTheme.pageBg }}
        >
          {doc.cards.map((card, idx) => {
            const isSelected = activeCardId === card.id;
            const isHero = card.layout === 'HERO' || card.layout === 'CTA_BANNER';
            return (
              <article
                key={card.id}
                onClick={() => setActiveCardId(card.id)}
                className={`rounded-3xl p-6 sm:p-9 shadow-lg transition-all relative ${
                  isSelected ? 'ring-2 ring-orange-500 ring-offset-2' : 'hover:shadow-xl'
                }`}
                style={{
                  background: isHero ? activeTheme.heroGradient : activeTheme.cardBg,
                  color: isHero ? '#ffffff' : activeTheme.textPrimary,
                  border: isHero ? 'none' : `1px solid ${activeTheme.cardBorder}`,
                }}
              >
                {/* Inline Card Toolbar when Selected */}
                {isSelected && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-4 border-b border-white/15">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-orange-600 text-white">
                        Cartão #{idx + 1}
                      </span>
                      <select
                        value={card.layout}
                        onChange={(e) =>
                          updateCard(card.id, { layout: e.target.value as CreativeCardLayout })
                        }
                        className="rounded-lg border border-slate-300/60 bg-white/95 text-slate-900 px-2 py-0.5 text-[11px] font-bold"
                      >
                        {(Object.keys(CREATIVE_LAYOUT_LABELS) as CreativeCardLayout[]).map((ly) => (
                          <option key={ly} value={ly}>
                            Layout: {CREATIVE_LAYOUT_LABELS[ly]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => duplicateCard(card)}
                        className="p-1.5 rounded-lg bg-black/20 hover:bg-black/35 text-current"
                        title="Duplicar cartão"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={doc.cards.length <= 1}
                        onClick={() => deleteCard(card.id)}
                        className="p-1.5 rounded-lg bg-rose-600/80 hover:bg-rose-600 text-white disabled:opacity-30"
                        title="Apagar cartão"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                <div className={card.layout === 'SPLIT_MEDIA' ? 'grid grid-cols-1 md:grid-cols-12 gap-6 items-center' : 'space-y-4'}>
                  <div className={card.layout === 'SPLIT_MEDIA' ? 'md:col-span-7 space-y-3' : 'space-y-3'}>
                    <input
                      type="text"
                      value={card.eyebrow}
                      onChange={(e) => updateCard(card.id, { eyebrow: e.target.value })}
                      placeholder="ETIQUETA"
                      className="w-full bg-transparent text-[11px] font-black uppercase tracking-widest focus:outline-none"
                      style={{ color: activeTheme.accent }}
                    />

                    <input
                      type="text"
                      value={card.title}
                      onChange={(e) => updateCard(card.id, { title: e.target.value })}
                      className="w-full bg-transparent text-2xl sm:text-3xl font-black leading-tight focus:outline-none"
                    />

                    {(card.subtitle || isSelected) && (
                      <input
                        type="text"
                        value={card.subtitle}
                        onChange={(e) => updateCard(card.id, { subtitle: e.target.value })}
                        placeholder="Subtítulo opcional..."
                        className="w-full bg-transparent text-sm sm:text-base opacity-85 focus:outline-none"
                      />
                    )}

                    {(card.body || isSelected) && (
                      <textarea
                        rows={card.body ? 3 : 2}
                        value={card.body}
                        onChange={(e) => updateCard(card.id, { body: e.target.value })}
                        placeholder="Texto principal do cartão..."
                        className="w-full bg-transparent text-sm leading-relaxed opacity-85 focus:outline-none resize-none"
                      />
                    )}

                    {/* Metrics Layout */}
                    {card.metrics.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                        {card.metrics.map((m, mIdx) => (
                          <div
                            key={mIdx}
                            className="p-4 rounded-2xl"
                            style={{
                              backgroundColor: isHero ? 'rgba(255,255,255,0.12)' : activeTheme.accentSoft,
                              border: `1px solid ${activeTheme.cardBorder}`,
                            }}
                          >
                            <div className="text-2xl font-black" style={{ color: activeTheme.accent }}>
                              {m.value}
                            </div>
                            <div className="text-xs font-bold mt-1">{m.label}</div>
                            {m.hint && <div className="text-[11px] opacity-70 mt-0.5">{m.hint}</div>}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Comparison Columns */}
                    {card.columns.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                        {card.columns.map((col, cIdx) => (
                          <div
                            key={cIdx}
                            className="p-4 rounded-2xl space-y-2"
                            style={{
                              backgroundColor: isHero ? 'rgba(255,255,255,0.1)' : activeTheme.accentSoft,
                              border: `1px solid ${activeTheme.cardBorder}`,
                            }}
                          >
                            <div className="font-black text-sm">{col.title}</div>
                            <ul className="space-y-1 text-xs opacity-85">
                              {col.items.map((it, iIdx) => (
                                <li key={iIdx}>• {it}</li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Bullets / Timeline */}
                    {card.bullets.length > 0 && (
                      <ul
                        className={`pt-2 ${
                          card.layout === 'BULLETS_GRID'
                            ? 'grid grid-cols-1 sm:grid-cols-2 gap-2.5'
                            : 'space-y-2'
                        }`}
                      >
                        {card.bullets.map((b, bIdx) => (
                          <li
                            key={bIdx}
                            className="p-3 rounded-xl text-xs sm:text-sm font-medium flex items-start gap-2"
                            style={{
                              backgroundColor: isHero ? 'rgba(255,255,255,0.1)' : activeTheme.accentSoft,
                            }}
                          >
                            <span
                              className="font-black shrink-0"
                              style={{ color: activeTheme.accent }}
                            >
                              {card.layout === 'TIMELINE' ? `0${bIdx + 1}` : '✦'}
                            </span>
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {card.ctaLabel && (
                      <div className="pt-3">
                        <span
                          className="inline-block px-5 py-2.5 rounded-xl text-white font-black text-xs shadow-md"
                          style={{ backgroundColor: activeTheme.accent }}
                        >
                          {card.ctaLabel}
                        </span>
                      </div>
                    )}
                  </div>

                  {card.layout === 'SPLIT_MEDIA' && card.imageUrl && (
                    <div className="md:col-span-5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={card.imageUrl}
                        alt={card.title}
                        className="w-full aspect-[4/3] object-cover rounded-2xl shadow-md"
                      />
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </main>

        {/* RIGHT PANEL: AI Design Agent (Conversacional) & Audit Log */}
        <aside className="lg:col-span-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 flex flex-col gap-3 h-fit lg:sticky lg:top-16">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
            <div>
              <div className="text-xs font-black flex items-center gap-1.5 text-indigo-700 dark:text-indigo-300">
                <Wand2 className="w-4 h-4" /> AI Design Agent
              </div>
              <p className="text-[10px] text-slate-500">Edição visual por linguagem natural</p>
            </div>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[9px] font-black">
              <ShieldCheck className="w-3 h-3" /> AI Core
            </span>
          </div>

          {showAuditLog ? (
            <div className="space-y-2 max-h-[55vh] overflow-y-auto">
              <div className="text-[11px] font-black uppercase text-slate-500">
                Registo Auditável de Versões
              </div>
              {(doc.auditLog || []).map((entry) => (
                <div
                  key={entry.id}
                  className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] space-y-0.5"
                >
                  <div className="flex items-center justify-between text-[10px] font-black text-indigo-600">
                    <span>{entry.scope}</span>
                    <span className="text-slate-400">
                      {new Date(entry.timestamp).toLocaleTimeString('pt-AO', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <div className="font-bold text-slate-800 dark:text-slate-200">{entry.summary}</div>
                  <div className="text-[10px] text-slate-500 truncate">Pedido: {entry.command}</div>
                </div>
              ))}
            </div>
          ) : (
            <>
              <div className="space-y-2 max-h-[38vh] overflow-y-auto pr-0.5">
                {chatHistory.map((m) => (
                  <div
                    key={m.id}
                    className={`p-2.5 rounded-xl text-xs leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-orange-600 text-white ml-4'
                        : m.requiresApproval
                        ? 'bg-amber-50 dark:bg-amber-950/40 border border-amber-300 text-amber-900 dark:text-amber-200 mr-2'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 mr-2'
                    }`}
                  >
                    <div>{m.text}</div>
                    <div className="text-[9px] opacity-60 mt-1 text-right">{m.timestamp}</div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-1">
                {QUICK_DESIGN_COMMANDS.map((cmd) => (
                  <button
                    key={cmd}
                    type="button"
                    disabled={isDesigning}
                    onClick={() => void handleDesignCommand(cmd)}
                    className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-100 dark:hover:bg-indigo-950/50 text-[10px] font-semibold text-slate-700 dark:text-slate-200 text-left transition disabled:opacity-40"
                  >
                    ✨ {cmd}
                  </button>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleDesignCommand();
                }}
                className="flex items-center gap-1.5 pt-1"
              >
                <input
                  type="text"
                  value={designCommand}
                  onChange={(e) => setDesignCommand(e.target.value)}
                  disabled={isDesigning}
                  placeholder="Ex: Redesenha este cartão..."
                  className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                />
                <button
                  type="submit"
                  disabled={isDesigning || !designCommand.trim()}
                  className="p-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-40 transition"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </>
          )}
        </aside>
      </div>

      {/* FULL-SCREEN PRESENTATION MODE */}
      {presentingIdx !== null && doc.cards[presentingIdx] && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-between p-6 sm:p-12"
          style={{
            background:
              doc.cards[presentingIdx]!.layout === 'HERO' || doc.cards[presentingIdx]!.layout === 'CTA_BANNER'
                ? activeTheme.heroGradient
                : activeTheme.pageBg,
            color:
              doc.cards[presentingIdx]!.layout === 'HERO' || doc.cards[presentingIdx]!.layout === 'CTA_BANNER'
                ? '#ffffff'
                : activeTheme.textPrimary,
          }}
        >
          <div className="flex items-center justify-between text-xs font-bold opacity-80">
            <span>
              {doc.title} • Slide {presentingIdx + 1} / {doc.cards.length}
            </span>
            <button
              type="button"
              onClick={() => setPresentingIdx(null)}
              className="p-2 rounded-xl bg-black/25 hover:bg-black/45 text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="max-w-4xl mx-auto w-full space-y-5 my-auto">
            <div className="text-xs font-black uppercase tracking-widest" style={{ color: activeTheme.accent }}>
              {doc.cards[presentingIdx]!.eyebrow}
            </div>
            <h2 className="text-3xl sm:text-5xl font-black leading-tight">
              {doc.cards[presentingIdx]!.title}
            </h2>
            {doc.cards[presentingIdx]!.subtitle && (
              <p className="text-lg sm:text-xl opacity-85">{doc.cards[presentingIdx]!.subtitle}</p>
            )}
            {doc.cards[presentingIdx]!.body && (
              <p className="text-base sm:text-lg leading-relaxed opacity-85">
                {doc.cards[presentingIdx]!.body}
              </p>
            )}
            {doc.cards[presentingIdx]!.bullets.length > 0 && (
              <ul className="space-y-3 pt-2 text-base sm:text-lg">
                {doc.cards[presentingIdx]!.bullets.map((b, i) => (
                  <li key={i} className="flex items-start gap-2.5">
                    <span style={{ color: activeTheme.accent }}>✦</span>
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              disabled={presentingIdx === 0}
              onClick={() => setPresentingIdx((p) => (p === null ? null : Math.max(0, p - 1)))}
              className="p-2.5 rounded-xl bg-black/25 hover:bg-black/45 text-white disabled:opacity-30"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              disabled={presentingIdx >= doc.cards.length - 1}
              onClick={() =>
                setPresentingIdx((p) => (p === null ? null : Math.min(doc.cards.length - 1, p + 1)))
              }
              className="p-2.5 rounded-xl bg-black/25 hover:bg-black/45 text-white disabled:opacity-30"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
