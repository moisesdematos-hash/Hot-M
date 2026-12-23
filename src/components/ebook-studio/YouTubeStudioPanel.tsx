'use client';

import React, { useState } from 'react';
import {
  Sparkles,
  Youtube,
  ShieldCheck,
  RefreshCw,
  Plus,
  Trash2,
  CheckCircle2,
  ArrowRight,
  AlertCircle,
  FileText,
} from 'lucide-react';
import {
  buildOriginalDocumentFromApprovedBlueprint,
  type OriginalChapterPlan,
  type YouTubeCreationMode,
  type YouTubeOriginalInspirationBlueprint,
  type YouTubeVideoMetadata,
} from '@/modules/ebook-studio/youtube-service';
import { getEditorialTheme } from '@/modules/ebook-studio/themes';
import { nextEditorialId } from '@/modules/ebook-studio/adapter';
import type { EditorialDocumentV2 } from '@/modules/ebook-studio/types';

interface YouTubeStudioPanelProps {
  defaultAuthorName: string;
  language: 'pt-AO' | 'pt-PT' | 'en' | 'fr' | 'es';
  studioDark: boolean;
  onApproveOriginalDocument: (doc: EditorialDocumentV2) => void;
  onConvertedDocumentReady: (doc: EditorialDocumentV2) => void;
}

export default function YouTubeStudioPanel({
  defaultAuthorName,
  language,
  studioDark,
  onApproveOriginalDocument,
  onConvertedDocumentReady,
}: YouTubeStudioPanelProps) {
  const [selectedMode, setSelectedMode] = useState<YouTubeCreationMode>('ORIGINAL_INSPIRATION');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [topicHint, setTopicHint] = useState('');
  const [chaptersCount, setChaptersCount] = useState(6);
  const [wordsPerChapter, setWordsPerChapter] = useState(1200);
  const [authorName, setAuthorName] = useState(defaultAuthorName || 'HOT-M Academy');

  // Mode 1 (Original Inspiration) interactive approval state
  const [blueprint, setBlueprint] = useState<YouTubeOriginalInspirationBlueprint | null>(null);
  const [selectedTitleIdx, setSelectedTitleIdx] = useState(0);
  const [editableObjective, setEditableObjective] = useState('');
  const [editableAngle, setEditableAngle] = useState('');
  const [editableAudience, setEditableAudience] = useState('');
  const [editableOutline, setEditableOutline] = useState<OriginalChapterPlan[]>([]);

  // Mode 2 (Authorized Content Conversion) state
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [includeThumb, setIncludeThumb] = useState(false);
  const [conversionMeta, setConversionMeta] = useState<YouTubeVideoMetadata | null>(null);
  const [manualTranscript, setManualTranscript] = useState('');
  const [needsManualTranscript, setNeedsManualTranscript] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cardClass = studioDark
    ? 'bg-slate-900 border-slate-800 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900';

  async function handleAnalyzeOriginal(regenerateTitlesOnly = false) {
    if (!youtubeUrl.trim()) {
      setError('Cole o link de um vídeo do YouTube para analisar o tema.');
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/ai-studio/ebook/youtube', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'analyze_original',
          youtubeUrl: youtubeUrl.trim(),
          topicHint: topicHint.trim() || undefined,
          language,
          chaptersCount,
          regenerateTitlesOnly,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro na análise temática');

      const bp = data.blueprint as YouTubeOriginalInspirationBlueprint;
      if (regenerateTitlesOnly && blueprint) {
        setBlueprint({ ...blueprint, titleOptions: bp.titleOptions });
        setSelectedTitleIdx(0);
      } else {
        setBlueprint(bp);
        setSelectedTitleIdx(0);
        setEditableObjective(bp.originalConcept.editorialObjective);
        setEditableAngle(bp.originalConcept.uniqueAngle);
        setEditableAudience(bp.originalConcept.targetAudience);
        setEditableOutline(bp.proposedOutline);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao analisar vídeo.');
    } finally {
      setIsLoading(false);
    }
  }

  function handleApproveOriginalAndContinue() {
    if (!blueprint || editableOutline.length === 0) return;
    const chosenTitle = blueprint.titleOptions[selectedTitleIdx] || blueprint.titleOptions[0]!;
    const approvedDoc = buildOriginalDocumentFromApprovedBlueprint({
      title: chosenTitle.title,
      subtitle: chosenTitle.subtitle,
      authorName,
      objective: editableObjective || blueprint.originalConcept.editorialObjective,
      targetAudience: editableAudience || chosenTitle.targetAudience,
      centralTheme: blueprint.thematicAnalysis.centralTheme,
      uniqueAngle: editableAngle || blueprint.originalConcept.uniqueAngle,
      themeId: blueprint.originalConcept.recommendedThemeId,
      language,
      outline: editableOutline,
    });
    onApproveOriginalDocument(approvedDoc);
  }

  async function handleFetchConversionSource() {
    if (!youtubeUrl.trim()) {
      setError('Cole o link do vídeo autorizado.');
      return;
    }
    if (!rightsConfirmed) {
      setError('Confirme a titularidade ou autorização de direitos autorais antes de prosseguir.');
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/ai-studio/ebook/youtube', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'fetch_conversion_source',
          youtubeUrl: youtubeUrl.trim(),
          rightsConfirmed: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao consultar vídeo');
      setConversionMeta(data.meta);
      if (data.transcriptAvailable && data.transcriptText) {
        setManualTranscript(data.transcriptText);
        setNeedsManualTranscript(false);
      } else {
        setNeedsManualTranscript(true);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar fonte do vídeo.');
    } finally {
      setIsLoading(false);
    }
  }

  async function handleConvertContent() {
    if (!youtubeUrl.trim() || !rightsConfirmed) {
      setError('Informe o link e confirme a autorização de direitos autorais.');
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/ai-studio/ebook/youtube', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'convert_content',
          youtubeUrl: youtubeUrl.trim(),
          rightsConfirmed: true,
          manualTranscript: manualTranscript.trim() || undefined,
          authorName,
          language,
          chaptersCount: Math.min(10, Math.max(2, chaptersCount)),
          includeThumbnailInCover: includeThumb,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.requiresManualTranscript) {
          setNeedsManualTranscript(true);
          if (data.meta) setConversionMeta(data.meta);
        }
        throw new Error(data.error || 'Erro ao converter conteúdo do vídeo');
      }
      onConvertedDocumentReady(data.document as EditorialDocumentV2);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro na conversão de conteúdo.');
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Mode Selector Header */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => {
            setSelectedMode('ORIGINAL_INSPIRATION');
            setError(null);
          }}
          className={`p-5 rounded-2xl border-2 text-left transition space-y-2 ${cardClass} ${
            selectedMode === 'ORIGINAL_INSPIRATION'
              ? 'border-orange-500 ring-2 ring-orange-500/20 shadow-md'
              : 'opacity-75 hover:opacity-100'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-black text-orange-600">
              <Sparkles className="w-4 h-4" /> MODO 1 — INSPIRAÇÃO 100% ORIGINAL
            </span>
            <span className="px-2 py-0.5 rounded-full bg-orange-600 text-white text-[10px] font-black uppercase">
              RECOMENDADO
            </span>
          </div>
          <p className="text-xs font-bold">O vídeo inspira uma nova obra inteiramente original.</p>
          <p className="text-[11px] text-slate-500 leading-relaxed">
            Recolhe apenas o tema central e o problema abordado — nunca usa a transcrição como texto-base. Cria conceito inédito, 3 títulos originais e um índice totalmente novo para sua aprovação antes de escrever.
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setSelectedMode('CONTENT_CONVERSION');
            setError(null);
          }}
          className={`p-5 rounded-2xl border-2 text-left transition space-y-2 ${cardClass} ${
            selectedMode === 'CONTENT_CONVERSION'
              ? 'border-indigo-500 ring-2 ring-indigo-500/20 shadow-md'
              : 'opacity-75 hover:opacity-100'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-black text-indigo-600">
              <Youtube className="w-4 h-4" /> MODO 2 — CONVERSÃO DE CONTEÚDO
            </span>
            <span className="px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-[10px] font-bold">
              USO AUTORIZADO
            </span>
          </div>
          <p className="text-xs font-bold">O vídeo fornece o conteúdo para uma obra organizada.</p>
          <p className="text-[11px] text-slate-500 leading-relaxed">
            Ideal para as suas próprias aulas, lives ou vídeos autorizados. Extrai ou importa a transcrição com referências temporais [MM:SS], links para a fonte original e distinção clara de complementos editoriais.
          </p>
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* URL Input Card */}
      <div className={`p-6 rounded-2xl border space-y-4 ${cardClass}`}>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5">
            <label className="block text-xs font-bold text-slate-500 mb-1">
              Link do Vídeo do YouTube *
            </label>
            <input
              type="url"
              value={youtubeUrl}
              onChange={(e) => setYoutubeUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-bold text-slate-500 mb-1">Autor do eBook</label>
            <input
              type="text"
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2.5 text-xs font-bold"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-slate-500 mb-1">Capítulos (1–20)</label>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setChaptersCount((v) => Math.max(1, v - 1))}
                className="w-7 h-10 rounded-lg border border-slate-300 dark:border-slate-700 font-black text-xs hover:border-orange-500"
              >
                −
              </button>
              <input
                type="number"
                min={1}
                max={20}
                data-no-clear="true"
                value={chaptersCount}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (Number.isFinite(n) && n >= 1) setChaptersCount(Math.min(20, Math.round(n)));
                }}
                className="w-full text-center rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-2 py-2.5 text-xs font-black"
              />
              <button
                type="button"
                onClick={() => setChaptersCount((v) => Math.min(20, v + 1))}
                className="w-7 h-10 rounded-lg border border-slate-300 dark:border-slate-700 font-black text-xs hover:border-orange-500"
              >
                +
              </button>
            </div>
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-slate-500 mb-1">Palavras/Cap.</label>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setWordsPerChapter((v) => Math.max(500, v - 250))}
                className="w-7 h-10 rounded-lg border border-slate-300 dark:border-slate-700 font-black text-xs hover:border-orange-500"
              >
                −
              </button>
              <input
                type="number"
                min={500}
                max={12000}
                step={250}
                data-no-clear="true"
                value={wordsPerChapter}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (Number.isFinite(n) && n >= 0) setWordsPerChapter(Math.min(12000, Math.round(n)));
                }}
                onBlur={() => setWordsPerChapter((v) => Math.min(12000, Math.max(500, v || 1000)))}
                className="w-full text-center rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-2 py-2.5 text-xs font-black"
              />
              <button
                type="button"
                onClick={() => setWordsPerChapter((v) => Math.min(12000, v + 250))}
                className="w-7 h-10 rounded-lg border border-slate-300 dark:border-slate-700 font-black text-xs hover:border-orange-500"
              >
                +
              </button>
            </div>
          </div>
        </div>

        {selectedMode === 'ORIGINAL_INSPIRATION' ? (
          <>
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Foco ou Direção Própria (Opcional — reforça o seu ângulo original)
              </label>
              <input
                type="text"
                value={topicHint}
                onChange={(e) => setTopicHint(e.target.value)}
                placeholder="Ex: Adaptar o tema para empreendedores e famílias em Angola com plano de 30 dias"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2 text-xs"
              />
            </div>

            <div className="flex items-center justify-between flex-wrap gap-3 pt-1">
              <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                Garantia de Originalidade: a escrita só inicia após aprovar o conceito e o índice.
              </span>
              <button
                type="button"
                disabled={isLoading}
                onClick={() => handleAnalyzeOriginal(false)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold transition disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4" />
                {isLoading ? 'A analisar tema e criar conceito...' : 'Etapas 1–4: Analisar Tema & Propor Conceito Original'}
              </button>
            </div>
          </>
        ) : (
          <div className="space-y-4">
            <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={rightsConfirmed}
                onChange={(e) => setRightsConfirmed(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                <strong>Confirmação Obrigatória de Direitos Autorais:</strong> Declaro que sou o autor/titular deste vídeo, possuo autorização expressa ou utilizo conteúdo sob licença aberta (Creative Commons / Domínio Público).
              </span>
            </label>

            <div className="flex items-center justify-between flex-wrap gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={includeThumb}
                  onChange={(e) => setIncludeThumb(e.target.checked)}
                />
                Usar thumbnail do vídeo na capa (apenas se for proprietário)
              </label>
              <button
                type="button"
                disabled={isLoading || !rightsConfirmed}
                onClick={handleFetchConversionSource}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition disabled:opacity-50"
              >
                <FileText className="w-4 h-4" />
                {isLoading ? 'A ler vídeo...' : 'Carregar Metadados & Transcrição'}
              </button>
            </div>

            {(conversionMeta || needsManualTranscript || manualTranscript) && (
              <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                {conversionMeta && (
                  <div className="text-xs font-bold text-indigo-700 dark:text-indigo-300">
                    🎬 Fonte identificada: {conversionMeta.title} ({conversionMeta.channelName})
                  </div>
                )}
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    Transcrição com Referências Temporais [MM:SS] {needsManualTranscript ? '(Cole aqui a partir de "Mostrar transcrição" no YouTube)' : '(Extraída / Editável)'}
                  </label>
                  <textarea
                    rows={6}
                    value={manualTranscript}
                    onChange={(e) => setManualTranscript(e.target.value)}
                    placeholder={"00:00 Introdução ao tema...\n02:15 Primeiro ponto essencial..."}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent p-3 text-xs font-mono"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={isLoading || !rightsConfirmed}
                    onClick={handleConvertContent}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {isLoading ? 'A estruturar eBook...' : 'Organizar Conteúdo Autorizado no Estúdio'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* MODO 1 — ETAPA 5: REVISÃO & APROVAÇÃO OBRIGATÓRIA ANTES DA ESCRITA */}
      {selectedMode === 'ORIGINAL_INSPIRATION' && blueprint && (
        <div className={`p-6 rounded-2xl border-2 border-orange-500/40 space-y-6 ${cardClass}`}>
          <div className="flex items-center justify-between flex-wrap gap-2 border-b pb-4 border-slate-200 dark:border-slate-800">
            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-orange-600">
                ETAPA 5 — APROVAÇÃO EDITORIAL OBRIGATÓRIA (MODO 1 ORIGINAL)
              </span>
              <h4 className="text-lg font-black">
                Reveja o Conceito, Escolha o Título e Aprove o Novo Índice
              </h4>
              <p className="text-xs text-slate-500">
                Inspiração temática: &ldquo;{blueprint.thematicAnalysis.centralTheme}&rdquo; • Estilo sugerido:{' '}
                <strong>{getEditorialTheme(blueprint.originalConcept.recommendedThemeId).name}</strong>
              </p>
            </div>
            <button
              type="button"
              disabled={isLoading}
              onClick={() => handleAnalyzeOriginal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-orange-300 bg-orange-50 text-orange-800 text-xs font-bold hover:bg-orange-100 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              Solicitar Novos Títulos
            </button>
          </div>

          {/* 1. 3 Original Titles */}
          <div className="space-y-2">
            <label className="block text-xs font-black uppercase text-slate-500">
              1. Escolha 1 dos 3 Títulos Originais Propostos
            </label>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {blueprint.titleOptions.map((opt, idx) => {
                const active = selectedTitleIdx === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedTitleIdx(idx)}
                    className={`p-4 rounded-xl border-2 text-left transition space-y-1.5 ${
                      active
                        ? 'border-orange-600 bg-orange-50/70 dark:bg-orange-950/30'
                        : 'border-slate-200 dark:border-slate-700 hover:border-slate-400'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-black text-orange-600">
                      <span>OPÇÃO {idx + 1}</span>
                      {active && <span>✓ SELECIONADO</span>}
                    </div>
                    <div className="font-black text-sm leading-snug">{opt.title}</div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{opt.subtitle}</p>
                    <p className="text-[11px] text-slate-500 pt-1 border-t border-slate-200/70">
                      <strong>Promessa:</strong> {opt.editorialPromise}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Editable Original Concept */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block font-bold text-slate-500 mb-1">Ângulo Próprio</label>
              <textarea
                rows={2}
                value={editableAngle}
                onChange={(e) => setEditableAngle(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent p-2.5 text-xs"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-500 mb-1">Objetivo Editorial</label>
              <textarea
                rows={2}
                value={editableObjective}
                onChange={(e) => setEditableObjective(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent p-2.5 text-xs"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-500 mb-1">Público-Alvo</label>
              <textarea
                rows={2}
                value={editableAudience}
                onChange={(e) => setEditableAudience(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent p-2.5 text-xs"
              />
            </div>
          </div>

          {/* 3. Editable Brand-New Outline */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-black uppercase text-slate-500">
                2. Índice Completamente Novo (Edite, Acrescente ou Remova Capítulos)
              </label>
              <button
                type="button"
                onClick={() =>
                  setEditableOutline((prev) => [
                    ...prev,
                    {
                      id: nextEditorialId('chp'),
                      title: `Capítulo ${prev.length + 1} — Novo Tópico Original`,
                      focus: 'Aprofundamento prático original',
                      pedagogicalGoal: 'Aplicação imediata pelo leitor',
                    },
                  ])
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold"
              >
                <Plus className="w-3 h-3" /> Capítulo
              </button>
            </div>
            <div className="space-y-2">
              {editableOutline.map((ch, idx) => (
                <div
                  key={ch.id}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center gap-3"
                >
                  <span className="px-2 py-0.5 rounded bg-orange-100 text-orange-700 text-[10px] font-black shrink-0">
                    Cap. {idx + 1}
                  </span>
                  <input
                    type="text"
                    value={ch.title}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEditableOutline((prev) =>
                        prev.map((item) => (item.id === ch.id ? { ...item, title: val } : item))
                      );
                    }}
                    className="flex-1 bg-transparent text-xs font-bold focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={editableOutline.length <= 1}
                    onClick={() =>
                      setEditableOutline((prev) => prev.filter((item) => item.id !== ch.id))
                    }
                    className="p-1 text-rose-500 hover:bg-rose-50 rounded disabled:opacity-30"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={handleApproveOriginalAndContinue}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-sm transition"
            >
              <CheckCircle2 className="w-4 h-4" />
              Aprovar Conceito &amp; Índice → Avançar para Escrita Original (Etapa 4)
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
