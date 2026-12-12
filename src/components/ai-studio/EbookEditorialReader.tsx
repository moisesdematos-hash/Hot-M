'use client';

import React, { useState } from 'react';
import type {
  GeneratedEbook,
  Marketing360Kit,
} from '@/modules/ai-studio/whiteboard-service';
import {
  buildFallbackChapterChart,
  getTopicPhotoAlternatives,
  renderChartSvgString,
  resolveRealisticEbookImage,
  type EbookChapterChart,
} from '@/modules/ai-studio/ebook-visuals';

interface EbookEditorialReaderProps {
  productId: string;
  ebook: GeneratedEbook;
  minWordsPerChapter: number;
  isGenerating: boolean;
  expandingChapterNum: number | null;
  reviewingChapterNum: number | null;
  isSavingEbook: boolean;
  isPublishingAsset: boolean;
  publishedAssetPath: string | null;
  savedProjectId: string | null;
  isGeneratingKit: boolean;
  isApplyingSalesPage: boolean;
  appliedSalesPageSlug: string | null;
  marketingKit: Marketing360Kit | null;
  onExpandChapter: (chapterNumber: number) => void;
  onReviewChapter: (chapterNumber: number) => void;
  onRegenerateChapter?: (chapterNumber: number) => void;
  onUpdateChapterContent: (chapterNumber: number, newContent: string) => void;
  onUpdateChapterImage?: (chapterNumber: number, newImageUrl: string) => void;
  onSaveEbook: () => void;
  onPublishAssetToProduct: () => void;
  onGenerateMarketingKit: () => void;
  onApplyKitToSalesPage: () => void;
}

function renderInlineMarkdown(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`\n]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-bold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code key={idx} className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 text-xs font-mono">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function renderRichEditorialContent(content: string): React.ReactNode[] {
  const lines = content.split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i]!.trim();

    if (!line) {
      i++;
      continue;
    }

    // Markdown Table block
    if (line.startsWith('|') && line.endsWith('|')) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i]!.trim().startsWith('|') && lines[i]!.trim().endsWith('|')) {
        tableLines.push(lines[i]!.trim());
        i++;
      }

      const rows = tableLines
        .filter((l) => !/^\|[\s:-]+\|$/.test(l.replace(/\|/g, '|')))
        .filter((l) => !l.replace(/[\s|:-]/g, '').length === false)
        .map((l) =>
          l
            .slice(1, -1)
            .split('|')
            .map((cell) => cell.trim())
        );

      if (rows.length > 0) {
        const header = rows[0]!;
        const bodyRows = rows.slice(1);
        blocks.push(
          <div key={`tbl-${i}`} className="overflow-x-auto my-4 rounded-xl border border-slate-200">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-900 text-white">
                  {header.map((cell, ci) => (
                    <th key={ci} className="px-3.5 py-2.5 font-bold">
                      {cell}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {bodyRows.map((row, ri) => (
                  <tr key={ri} className={ri % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                    {row.map((cell, ci) => (
                      <td key={ci} className="px-3.5 py-2.5 border-t border-slate-200 text-slate-700">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }
      continue;
    }

    // Visual Callout Boxes
    if (line.startsWith('>')) {
      const clean = line.replace(/^>\s*/, '');
      let boxStyle = 'bg-slate-50 border-slate-400 text-slate-800';
      if (clean.includes('DICA DE OURO') || clean.includes('💡')) {
        boxStyle = 'bg-amber-50 border-amber-500 text-amber-950';
      } else if (clean.includes('ERRO FATAL') || clean.includes('⚠️')) {
        boxStyle = 'bg-rose-50 border-rose-500 text-rose-950';
      } else if (clean.includes('EXEMPLO REAL') || clean.includes('📊')) {
        boxStyle = 'bg-indigo-50 border-indigo-500 text-indigo-950';
      } else if (clean.includes('EXERCÍCIO PRÁTICO') || clean.includes('✍️')) {
        boxStyle = 'bg-emerald-50 border-emerald-500 text-emerald-950';
      }

      blocks.push(
        <div
          key={`call-${i}`}
          className={`my-3 p-4 rounded-r-xl border-l-4 text-xs sm:text-sm leading-relaxed font-medium ${boxStyle}`}
        >
          {renderInlineMarkdown(clean)}
        </div>
      );
      i++;
      continue;
    }

    // Horizontal rule
    if (/^[-*_]{3,}$/.test(line)) {
      blocks.push(<hr key={`hr-${i}`} className="my-4 border-slate-200" />);
      i++;
      continue;
    }

    // Unordered bullet list (- / * / •)
    if (/^([-*•])\s+/.test(line)) {
      const items: string[] = [];
      const startIdx = i;
      while (i < lines.length && /^([-*•])\s+/.test(lines[i]!.trim())) {
        items.push(lines[i]!.trim().replace(/^([-*•])\s+/, ''));
        i++;
      }
      blocks.push(
        <ul key={`ul-${startIdx}`} className="list-disc pl-6 space-y-1.5 text-sm text-slate-700 leading-relaxed my-2">
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered numbered list (1. / 2) )
    if (/^\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      const startIdx = i;
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i]!.trim())) {
        items.push(lines[i]!.trim().replace(/^\d+[.)]\s+/, ''));
        i++;
      }
      blocks.push(
        <ol key={`ol-${startIdx}`} className="list-decimal pl-6 space-y-2 text-sm text-slate-700 leading-relaxed my-2">
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item)}</li>
          ))}
        </ol>
      );
      continue;
    }

    // Headings
    if (line.startsWith('#### ')) {
      blocks.push(
        <h6 key={`h4-${i}`} className="text-xs font-extrabold uppercase tracking-wide text-slate-700 pt-2">
          {renderInlineMarkdown(line.replace(/^####\s+/, ''))}
        </h6>
      );
      i++;
      continue;
    }
    if (line.startsWith('### ')) {
      blocks.push(
        <h5 key={`h3-${i}`} className="text-sm font-extrabold text-slate-800 pt-3">
          {renderInlineMarkdown(line.replace(/^###\s+/, ''))}
        </h5>
      );
      i++;
      continue;
    }
    if (line.startsWith('## ')) {
      blocks.push(
        <h4
          key={`h2-${i}`}
          className="text-base font-black text-slate-900 pt-4 pb-1 border-b border-slate-200"
        >
          {renderInlineMarkdown(line.replace(/^##\s+/, ''))}
        </h4>
      );
      i++;
      continue;
    }

    // Regular paragraph
    blocks.push(
      <p key={`p-${i}`} className="text-sm text-slate-700 leading-relaxed">
        {renderInlineMarkdown(line)}
      </p>
    );
    i++;
  }

  return blocks;
}

const COVER_GRADIENTS: Record<string, string> = {
  ORANGE: 'from-orange-600 via-amber-600 to-slate-900',
  INDIGO: 'from-indigo-700 via-purple-700 to-slate-950',
  EMERALD: 'from-emerald-700 via-teal-700 to-slate-950',
  SLATE: 'from-slate-800 via-slate-900 to-black',
};

export default function EbookEditorialReader({
  productId,
  ebook,
  minWordsPerChapter,
  isGenerating,
  expandingChapterNum,
  reviewingChapterNum,
  isSavingEbook,
  isPublishingAsset,
  publishedAssetPath,
  savedProjectId,
  isGeneratingKit,
  isApplyingSalesPage,
  appliedSalesPageSlug,
  marketingKit,
  onExpandChapter,
  onReviewChapter,
  onRegenerateChapter,
  onUpdateChapterContent,
  onUpdateChapterImage,
  onSaveEbook,
  onPublishAssetToProduct,
  onGenerateMarketingKit,
  onApplyKitToSalesPage,
}: EbookEditorialReaderProps) {
  const [editingChapterNum, setEditingChapterNum] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [customImages, setCustomImages] = useState<Record<number, string>>({});
  const [chartTypeOverrides, setChartTypeOverrides] = useState<Record<number, 'bar' | 'line' | 'donut'>>({});
  const [hiddenCharts, setHiddenCharts] = useState<Record<number, boolean>>({});
  const [editingImageNum, setEditingImageNum] = useState<number | null>(null);

  const totalWords = ebook.chapters.reduce(
    (acc, ch) => acc + (ch.wordCount || ch.content.trim().split(/\s+/).filter(Boolean).length),
    0
  );

  const coverGradient = COVER_GRADIENTS[ebook.coverTheme || 'ORANGE'] || COVER_GRADIENTS.ORANGE;
  const coverPhotoUrl = ebook.coverImageUrl || resolveRealisticEbookImage(ebook.title, 0);

  function copyText(id: string, text: string) {
    void navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  }

  return (
    <div className="space-y-8">
      {/* Top Action Bar (Hidden in Print/PDF) */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm print:hidden">
        <div className="text-xs text-slate-500">
          <strong className="text-slate-900 dark:text-white">{ebook.chapters.length} Capítulos</strong> &bull;{' '}
          <strong className="text-emerald-600">{totalWords.toLocaleString('pt-AO')} palavras</strong> &bull;{' '}
          {savedProjectId ? '✅ Guardado no Supabase' : 'Não guardado ainda'}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isSavingEbook || isGenerating}
            onClick={onSaveEbook}
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-bold transition disabled:opacity-50"
          >
            {isSavingEbook ? '💾 Guardando...' : savedProjectId ? '💾 Atualizar no Supabase' : '💾 Guardar E-book'}
          </button>

          <button
            type="button"
            disabled={isPublishingAsset || isGenerating}
            onClick={onPublishAssetToProduct}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition disabled:opacity-50"
          >
            {isPublishingAsset
              ? '📤 Publicando entrega...'
              : publishedAssetPath
              ? '✅ Entrega Vinculada (Atualizar)'
              : '🚀 Publicar na Entrega do Produto'}
          </button>

          <button
            type="button"
            disabled={isGeneratingKit || isGenerating}
            onClick={onGenerateMarketingKit}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition disabled:opacity-50"
          >
            {isGeneratingKit ? '🚀 Gerando Kit 360°...' : '🚀 Gerar Kit de Vendas 360°'}
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold transition"
          >
            🖨️ Exportar Livro em PDF
          </button>
        </div>
      </div>

      {/* Superpower 6: 360° Marketing & Sales Kit Panel (Hidden in Print/PDF) */}
      {marketingKit && (
        <div className="p-6 rounded-2xl border-2 border-indigo-500/30 bg-indigo-50/40 dark:bg-indigo-950/20 space-y-5 print:hidden">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <span className="text-[11px] font-black uppercase text-indigo-600">
                🚀 FÁBRICA 360° EM 1 CLIQUE • PRONTO PARA VENDER
              </span>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">
                Kit Completo de Vendas, Anúncios, WhatsApp &amp; Exame Final
              </h3>
            </div>
          </div>

          {/* Sales Page Copy */}
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-black uppercase text-orange-600">🎯 Copy da Página de Vendas</span>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  disabled={isApplyingSalesPage}
                  onClick={onApplyKitToSalesPage}
                  className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition disabled:opacity-50"
                >
                  {isApplyingSalesPage
                    ? '⚡ Aplicando...'
                    : appliedSalesPageSlug
                    ? '✅ Aplicado na Página de Vendas'
                    : '⚡ Aplicar na Página de Vendas'}
                </button>
                {appliedSalesPageSlug && (
                  <a
                    href={`/p/${appliedSalesPageSlug}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-2.5 py-1 rounded-lg bg-orange-100 text-orange-700 text-[11px] font-bold hover:bg-orange-200"
                  >
                    🌐 Abrir /p/{appliedSalesPageSlug}
                  </a>
                )}
                <a
                  href={`/dashboard/products/${productId}/sales-page`}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-200"
                >
                  ✏️ Editor da Página
                </a>
                <button
                  type="button"
                  onClick={() =>
                    copyText(
                      'sales',
                      `${marketingKit.salesPageHeadline}\n\n${marketingKit.salesPageSubheadline}\n\n${marketingKit.salesPageBullets.map((b) => `✓ ${b}`).join('\n')}`
                    )
                  }
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-bold"
                >
                  {copiedId === 'sales' ? '✓ Copiado!' : '📋 Copiar Copy'}
                </button>
              </div>
            </div>
            <p className="font-black text-base">{marketingKit.salesPageHeadline}</p>
            <p className="text-xs text-slate-600 dark:text-slate-300">{marketingKit.salesPageSubheadline}</p>
            <ul className="list-disc pl-5 text-xs space-y-1 text-slate-700 dark:text-slate-300">
              {marketingKit.salesPageBullets.map((b, i) => (
                <li key={i}>{b}</li>
              ))}
            </ul>
          </div>

          {/* 5 Ad Scripts */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {marketingKit.adScripts.map((ad, idx) => (
              <div
                key={idx}
                className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-black text-indigo-600">🎬 Anúncio {idx + 1}: {ad.platform}</span>
                  <button
                    type="button"
                    onClick={() => copyText(`ad-${idx}`, `${ad.hook}\n\n${ad.body}\n\n${ad.cta}`)}
                    className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold"
                  >
                    {copiedId === `ad-${idx}` ? '✓' : 'Copiar'}
                  </button>
                </div>
                <p className="font-bold">Gancho: {ad.hook}</p>
                <p className="text-slate-600 dark:text-slate-300">{ad.body}</p>
                <p className="font-bold text-orange-600">CTA: {ad.cta}</p>
              </div>
            ))}
          </div>

          {/* WhatsApp Sequence */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {marketingKit.whatsappSequence.map((wa, idx) => (
              <div
                key={idx}
                className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-1.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-black text-emerald-700 dark:text-emerald-400">💬 {wa.stage}</span>
                  <button
                    type="button"
                    onClick={() => copyText(`wa-${idx}`, wa.message)}
                    className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 text-[10px] font-bold"
                  >
                    {copiedId === `wa-${idx}` ? '✓' : 'Copiar'}
                  </button>
                </div>
                <p className="text-slate-700 dark:text-slate-200 whitespace-pre-line">{wa.message}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Superpower 5: Printable Professional Book Container */}
      <div className="rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-xl overflow-hidden">
        {/* Book Cover Page */}
        <div
          className={`relative overflow-hidden bg-gradient-to-br ${coverGradient} text-white p-10 sm:p-16 min-h-[440px] flex flex-col justify-between print:min-h-[92vh] print:break-after-page`}
        >
          {/* Realistic Editorial Cover Photography Backdrop */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={coverPhotoUrl}
            alt=""
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
            className="absolute inset-0 w-full h-full object-cover opacity-30 mix-blend-luminosity pointer-events-none"
          />
          <div className="relative z-10 flex items-center justify-between">
            <span className="px-3 py-1 rounded-full bg-white/15 border border-white/25 text-[11px] font-black uppercase tracking-widest">
              HOT-M EDITORIAL EDITION
            </span>
            <span className="text-xs font-bold opacity-90">
              {ebook.chapters.length} Capítulos &bull; {totalWords.toLocaleString('pt-AO')} Palavras
            </span>
          </div>

          <div className="relative z-10 space-y-4 my-10">
            <h1 className="text-3xl sm:text-5xl font-black leading-tight tracking-tight drop-shadow">
              {ebook.title}
            </h1>
            <p className="text-base sm:text-lg text-white/90 max-w-2xl leading-relaxed">
              {ebook.subtitle}
            </p>
          </div>

          <div className="relative z-10 flex items-center justify-between border-t border-white/25 pt-5 text-xs">
            <div>
              <span className="block opacity-75 uppercase text-[10px] font-bold">Autor / Produtor</span>
              <span className="font-black text-sm">{ebook.authorName || 'HOT-M Academy'}</span>
            </div>
            <div className="text-right">
              <span className="block opacity-75 uppercase text-[10px] font-bold">Publicado via</span>
              <span className="font-black text-sm">HOT-M AI Studio</span>
            </div>
          </div>
        </div>

        {/* Table of Contents (Índice / Sumário) */}
        <div className="p-8 sm:p-12 border-b border-slate-200 space-y-4 print:break-after-page">
          <h2 className="text-2xl font-black text-slate-900">📑 Sumário / Índice</h2>
          <p className="text-sm leading-relaxed text-slate-600 whitespace-pre-line">{ebook.introduction}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
            {ebook.chapters.map((ch) => (
              <a
                key={ch.number}
                href={`#ebook-chapter-${ch.number}`}
                className="p-3 rounded-xl bg-slate-50 hover:bg-orange-50 border border-slate-200 flex items-center justify-between gap-2 text-xs transition"
              >
                <span className="font-bold text-slate-800">
                  Capítulo {ch.number}: {ch.title}
                </span>
                <span className="text-[10px] font-bold text-slate-400 whitespace-nowrap">
                  {(ch.wordCount || ch.content.trim().split(/\s+/).filter(Boolean).length).toLocaleString('pt-AO')} pal.
                </span>
              </a>
            ))}
          </div>
        </div>

        {/* Chapters Body */}
        <div className="p-8 sm:p-12 space-y-12">
          {ebook.chapters.map((ch) => {
            const wc = ch.wordCount || ch.content.trim().split(/\s+/).filter(Boolean).length;
            const isEditing = editingChapterNum === ch.number;
            const chapterPhoto =
              customImages[ch.number] ||
              ch.imageUrl ||
              resolveRealisticEbookImage(`${ebook.title} ${ch.title}`, ch.number, ch.imageKeywords);
            const chapterCaption = ch.imageCaption || `Figura ${ch.number}.1 — ${ch.title}`;
            const rawChart: EbookChapterChart | null =
              ch.chart !== undefined ? ch.chart : buildFallbackChapterChart(ebook.title, ch.title, ch.number);
            const activeChart: EbookChapterChart | null =
              rawChart && !hiddenCharts[ch.number]
                ? {
                    ...rawChart,
                    type: chartTypeOverrides[ch.number] || rawChart.type,
                  }
                : null;

            return (
              <section
                id={`ebook-chapter-${ch.number}`}
                key={ch.number}
                className="space-y-4 border-t border-slate-200 pt-8 first:border-t-0 first:pt-0 print:break-before-page"
              >
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div>
                    <span className="text-[11px] font-black uppercase tracking-wider text-orange-600">
                      Capítulo {ch.number} {ch.reviewedByEditor ? '• ✓ Revisado por Editor IA' : ''}
                    </span>
                    <h3 className="text-2xl font-black text-slate-900 mt-0.5">{ch.title}</h3>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap print:hidden">
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                        wc >= minWordsPerChapter
                          ? 'bg-emerald-100 text-emerald-700'
                          : wc > 0
                          ? 'bg-amber-100 text-amber-700'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {wc > 0 ? `${wc.toLocaleString('pt-AO')} palavras` : '⏳ A redigir...'}
                    </span>

                    <button
                      type="button"
                      onClick={() => setEditingImageNum(editingImageNum === ch.number ? null : ch.number)}
                      className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 text-[11px] font-bold"
                    >
                      🖼️ Trocar Foto
                    </button>

                    {rawChart && (
                      <button
                        type="button"
                        onClick={() =>
                          setHiddenCharts((prev) => ({ ...prev, [ch.number]: !prev[ch.number] }))
                        }
                        className="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-800 text-[11px] font-bold"
                      >
                        {hiddenCharts[ch.number] ? '📊 Mostrar Gráfico' : '📊 Ocultar Gráfico'}
                      </button>
                    )}

                    {wc > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() => setEditingChapterNum(isEditing ? null : ch.number)}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold"
                        >
                          {isEditing ? '✓ Concluir Edição' : '✏️ Editar'}
                        </button>
                        <button
                          type="button"
                          disabled={reviewingChapterNum === ch.number || isGenerating}
                          onClick={() => onReviewChapter(ch.number)}
                          className="px-2.5 py-1 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-700 text-[11px] font-bold disabled:opacity-50"
                        >
                          {reviewingChapterNum === ch.number ? '🔍 Revisando...' : '🔍 Revisor Editorial'}
                        </button>
                        <button
                          type="button"
                          disabled={expandingChapterNum === ch.number || isGenerating}
                          onClick={() => onExpandChapter(ch.number)}
                          className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold disabled:opacity-50"
                        >
                          {expandingChapterNum === ch.number ? '✨ Expandindo...' : '✨ +650 pal.'}
                        </button>
                      </>
                    )}

                    {onRegenerateChapter && (
                      <button
                        type="button"
                        disabled={expandingChapterNum === ch.number || isGenerating}
                        onClick={() => onRegenerateChapter(ch.number)}
                        className="px-2.5 py-1 rounded-lg bg-orange-50 hover:bg-orange-100 text-orange-700 text-[11px] font-bold disabled:opacity-50"
                        title="Reescrever apenas este capítulo do zero"
                      >
                        🔄 Reescrever Cap.
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline Realistic Image Selector (Hidden in Print) */}
                {editingImageNum === ch.number && (
                  <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2.5 print:hidden">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-black text-amber-900">
                        🖼️ Escolher outra fotografia realista ou colar URL própria (guardada na publicação)
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingImageNum(null)}
                        className="text-xs font-bold text-slate-500 hover:text-slate-900"
                      >
                        ✕
                      </button>
                    </div>
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {getTopicPhotoAlternatives(`${ch.title} ${ch.imageKeywords || ''} ${ebook.title}`).map(
                        (url, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              setCustomImages((prev) => ({ ...prev, [ch.number]: url }));
                              onUpdateChapterImage?.(ch.number, url);
                            }}
                            className={`shrink-0 w-24 h-16 rounded-lg overflow-hidden border-2 transition ${
                              chapterPhoto === url ? 'border-orange-600 ring-2 ring-orange-400/40' : 'border-slate-200'
                            }`}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={url} alt="" className="w-full h-full object-cover" />
                          </button>
                        )
                      )}
                    </div>
                    <input
                      type="url"
                      placeholder="Ou cole o link de uma foto própria (https://...)"
                      value={customImages[ch.number] ?? ch.imageUrl ?? ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomImages((prev) => ({ ...prev, [ch.number]: val }));
                        onUpdateChapterImage?.(ch.number, val);
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    />
                  </div>
                )}

                {/* Realistic Editorial Chapter Photograph (Compact Editorial Size) */}
                <figure className="max-w-md mx-auto rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shadow-sm print:break-inside-avoid">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={chapterPhoto}
                    alt={ch.title}
                    loading="eager"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                    className="w-full h-32 sm:h-40 object-cover"
                  />
                  <figcaption className="px-3 py-1.5 text-[11px] italic text-slate-600 bg-slate-50 border-t border-slate-200 text-center">
                    {chapterCaption}
                  </figcaption>
                </figure>

                {/* Analytical Vector SVG Chart (Compact Editorial Size) */}
                {activeChart && (
                  <figure className="max-w-md mx-auto p-3.5 rounded-xl border border-slate-200 bg-white shadow-sm space-y-2 print:break-inside-avoid">
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <div>
                        <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600 block">
                          📊 Gráfico Analítico &bull; Capítulo {ch.number}
                        </span>
                        <h4 className="text-xs sm:text-sm font-black text-slate-900">
                          {activeChart.title}
                        </h4>
                        {activeChart.subtitle && (
                          <p className="text-[11px] text-slate-500">{activeChart.subtitle}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-1 print:hidden">
                        {(['bar', 'line', 'donut'] as const).map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() =>
                              setChartTypeOverrides((prev) => ({ ...prev, [ch.number]: t }))
                            }
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition ${
                              activeChart.type === t
                                ? 'bg-indigo-600 text-white'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                          >
                            {t === 'bar' ? 'Barras' : t === 'line' ? 'Linha' : 'Pizza'}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div
                      className="w-full overflow-hidden rounded-lg"
                      dangerouslySetInnerHTML={{ __html: renderChartSvgString(activeChart) }}
                    />
                  </figure>
                )}

                {isEditing ? (
                  <textarea
                    rows={16}
                    value={ch.content}
                    onChange={(e) => onUpdateChapterContent(ch.number, e.target.value)}
                    className="w-full rounded-xl border-2 border-indigo-400 bg-slate-50 p-4 text-xs leading-relaxed font-mono text-slate-800 print:hidden"
                  />
                ) : ch.content ? (
                  <div className="space-y-3">{renderRichEditorialContent(ch.content)}</div>
                ) : (
                  <p className="text-xs italic text-slate-400">
                    Aguardando redação completa deste capítulo (meta: ≥ {minWordsPerChapter.toLocaleString('pt-AO')} palavras)...
                  </p>
                )}

                {ch.keyTakeaways.length > 0 && (
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                    <span className="text-[10px] font-black uppercase text-slate-500">
                      ✅ Resumo Executivo do Capítulo {ch.number}
                    </span>
                    <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1">
                      {ch.keyTakeaways.map((k, i) => (
                        <li key={i}>{k}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            );
          })}

          {/* Quiz / Certification Exam */}
          {ebook.quiz.length > 0 && (
            <section className="border-t border-slate-200 pt-8 space-y-3 print:break-before-page">
              <h3 className="text-xl font-black">📝 Questionário de Avaliação &amp; Gabarito</h3>
              {ebook.quiz.map((q, idx) => (
                <div key={idx} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
                  <p className="font-bold">
                    {idx + 1}. {q.question}
                  </p>
                  <ul className="space-y-1 pl-3">
                    {q.options.map((opt, oIdx) => (
                      <li key={oIdx} className={oIdx === q.correctIndex ? 'font-bold text-emerald-700' : ''}>
                        {String.fromCharCode(65 + oIdx)}) {opt} {oIdx === q.correctIndex ? '✓' : ''}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </section>
          )}

          {/* Glossary */}
          {ebook.glossary.length > 0 && (
            <section className="border-t border-slate-200 pt-8 space-y-3">
              <h3 className="text-xl font-black">📖 Glossário Técnico Essencial</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {ebook.glossary.map((g, i) => (
                  <div key={i} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <strong className="block text-slate-900">{g.term}</strong>
                    <span className="text-slate-600">{g.definition}</span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
