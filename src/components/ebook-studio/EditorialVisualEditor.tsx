'use client';

import React, { useState } from 'react';
import {
  Plus,
  GripVertical,
  Copy,
  Trash2,
  Type,
  AlignLeft,
  Quote,
  Sparkles,
  List,
  Table2,
  Image as ImageIcon,
  BarChart3,
  GitBranch,
  Briefcase,
  CheckSquare,
  Minus,
  Scissors,
  Palette,
  Layout,
  History,
  Eye,
  Upload,
} from 'lucide-react';
import {
  getTopicPhotoAlternatives,
  renderChartSvgString,
} from '@/modules/ai-studio/ebook-visuals';
import {
  ALL_EDITORIAL_PHOTOS,
  EDITORIAL_CHART_CATEGORIES,
  EDITORIAL_CHART_PRESETS,
  EDITORIAL_PHOTO_CATEGORIES,
  type EditorialMediaCategory,
} from '@/modules/ai-studio/editorial-media-library';
import {
  countSectionWords,
  type CalloutTone,
  type DiagramType,
  type EditorialDocumentV2,
  type EditorialThemeId,
  type MarginPreset,
  type PageSize,
  type TextAlign,
} from '@/modules/ebook-studio/types';
import { EDITORIAL_THEME_LIST, getEditorialTheme } from '@/modules/ebook-studio/themes';
import {
  addSection,
  applyThemeToDocument,
  deleteSection,
  duplicateSection,
  reorderSections,
} from '@/modules/ebook-studio/document-operations';
import {
  createEditorialBlock,
  deleteBlockInSection,
  duplicateBlockInSection,
  insertBlockInSection,
  renderDiagramSvg,
  reorderBlocksInSection,
  updateBlockInSection,
  type EditorialBlockType,
} from '@/modules/ebook-studio/block-operations';

interface EditorialVisualEditorProps {
  doc: EditorialDocumentV2;
  activeSectionId: string | null;
  studioDark: boolean;
  onSelectSection: (sectionId: string) => void;
  onUpdateDoc: (updater: (prev: EditorialDocumentV2) => EditorialDocumentV2) => void;
  onCreateSnapshot: (label: string) => void;
  onOpenPreview: () => void;
}

const FONT_OPTIONS = [
  { label: 'Padrão do Tema', value: '' },
  { label: 'Inter (Moderna Sans)', value: '"Inter", system-ui, sans-serif' },
  { label: 'Playfair Display (Serifa Editorial)', value: '"Playfair Display", Georgia, serif' },
  { label: 'Georgia (Clássica)', value: 'Georgia, "Times New Roman", serif' },
  { label: 'Merriweather (Académica)', value: '"Merriweather", Georgia, serif' },
  { label: 'Plus Jakarta Sans (Executiva)', value: '"Plus Jakarta Sans", system-ui, sans-serif' },
  { label: 'EB Garamond (Livro Literário)', value: '"EB Garamond", Georgia, serif' },
];

const BLOCK_CATALOG: Array<{
  type: EditorialBlockType;
  label: string;
  group: 'Texto' | 'Visual & Dados' | 'Editorial';
  icon: React.ReactNode;
}> = [
  { type: 'heading', label: 'Subtítulo', group: 'Texto', icon: <Type className="w-3.5 h-3.5" /> },
  { type: 'paragraph', label: 'Parágrafo', group: 'Texto', icon: <AlignLeft className="w-3.5 h-3.5" /> },
  { type: 'list', label: 'Lista', group: 'Texto', icon: <List className="w-3.5 h-3.5" /> },
  { type: 'quote', label: 'Citação', group: 'Texto', icon: <Quote className="w-3.5 h-3.5" /> },
  { type: 'image', label: 'Imagem', group: 'Visual & Dados', icon: <ImageIcon className="w-3.5 h-3.5" /> },
  { type: 'table', label: 'Tabela', group: 'Visual & Dados', icon: <Table2 className="w-3.5 h-3.5" /> },
  { type: 'chart', label: 'Gráfico', group: 'Visual & Dados', icon: <BarChart3 className="w-3.5 h-3.5" /> },
  { type: 'diagram', label: 'Diagrama', group: 'Visual & Dados', icon: <GitBranch className="w-3.5 h-3.5" /> },
  { type: 'callout', label: 'Destaque', group: 'Editorial', icon: <Sparkles className="w-3.5 h-3.5" /> },
  { type: 'case_study', label: 'Estudo de Caso', group: 'Editorial', icon: <Briefcase className="w-3.5 h-3.5" /> },
  { type: 'exercise', label: 'Exercício', group: 'Editorial', icon: <CheckSquare className="w-3.5 h-3.5" /> },
  { type: 'divider', label: 'Separador', group: 'Editorial', icon: <Minus className="w-3.5 h-3.5" /> },
  { type: 'page_break', label: 'Quebra de Página', group: 'Editorial', icon: <Scissors className="w-3.5 h-3.5" /> },
];

export default function EditorialVisualEditor({
  doc,
  activeSectionId,
  studioDark,
  onSelectSection,
  onUpdateDoc,
  onCreateSnapshot,
  onOpenPreview,
}: EditorialVisualEditorProps) {
  const [inspectorTab, setInspectorTab] = useState<'style' | 'page' | 'history'>('style');
  const [showInsertMenu, setShowInsertMenu] = useState(false);
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [dragSecIdx, setDragSecIdx] = useState<number | null>(null);
  const [dragBlockIdx, setDragBlockIdx] = useState<number | null>(null);
  const [snapshotName, setSnapshotName] = useState('');

  const theme = getEditorialTheme(doc.themeId);
  const activeSection =
    doc.sections.find((s) => s.id === activeSectionId) || doc.sections[0] || null;

  const primaryColor = doc.layout.customPrimaryColor || theme.palette.primary;
  const accentColor = doc.layout.customAccentColor || theme.palette.accent;
  const headingFont = doc.layout.customHeadingFont || theme.typography.headingFont;
  const bodyFont = doc.layout.customBodyFont || theme.typography.bodyFont;

  const paddingClass =
    doc.layout.margins === 'compact'
      ? 'p-5 sm:p-7'
      : doc.layout.margins === 'generous'
      ? 'p-8 sm:p-14'
      : 'p-6 sm:p-10';

  const panelClass = studioDark
    ? 'bg-slate-900 border-slate-800 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900';

  function handleAddBlock(type: EditorialBlockType) {
    if (!activeSection) return;
    const block = createEditorialBlock(type, `${doc.title} ${activeSection.title}`);
    onUpdateDoc((prev) => insertBlockInSection(prev, activeSection.id, block, selectedBlockId || undefined));
    setSelectedBlockId(block.id);
    setShowInsertMenu(false);
  }

  const [generatingImageBlockId, setGeneratingImageBlockId] = useState<string | null>(null);
  const [chapterImageStyle, setChapterImageStyle] = useState<'PHOTOREALISTIC' | 'EDITORIAL' | 'MODERN_3D' | 'ILLUSTRATION'>('PHOTOREALISTIC');
  const [chapterImageCulture, setChapterImageCulture] = useState<'ANGOLA_AFRICA' | 'CPLP' | 'GLOBAL'>('ANGOLA_AFRICA');
  const [imageGalleryCat, setImageGalleryCat] = useState<'ALL' | 'SUGGESTED' | EditorialMediaCategory>('ALL');
  const [chartPresetCat, setChartPresetCat] = useState<string>('ALL');
  const [imageAiFeedback, setImageAiFeedback] = useState<string | null>(null);

  async function handleGenerateAiBlockImage(blockId: string, caption?: string) {
    if (!activeSection) return;
    setGeneratingImageBlockId(blockId);
    setImageAiFeedback(null);
    try {
      const res = await fetch('/api/v1/ai-studio/generate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: caption?.trim() || activeSection.title || doc.title,
          context: `Capítulo do e-book "${doc.title}": ${activeSection.title}. Tema: ${doc.topic || ''}`,
          purpose: 'EBOOK_CHAPTER',
          style: chapterImageStyle,
          culture: chapterImageCulture,
          aspectRatio: '16:9',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao gerar imagem realista.');
      onUpdateDoc((prev) =>
        updateBlockInSection(prev, activeSection.id, blockId, (b) =>
          b.type === 'image' ? { ...b, url: data.imageUrl } : b
        )
      );
      setImageAiFeedback(`✅ Imagem realista gerada (${data.providerUsed}).`);
    } catch (err) {
      setImageAiFeedback(`⚠️ ${err instanceof Error ? err.message : 'Erro ao gerar imagem IA.'}`);
    } finally {
      setGeneratingImageBlockId(null);
    }
  }

  function handleImageFileUpload(blockId: string, file: File) {
    if (!activeSection) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      onUpdateDoc((prev) =>
        updateBlockInSection(prev, activeSection.id, blockId, (b) =>
          b.type === 'image' ? { ...b, url: dataUrl } : b
        )
      );
    };
    reader.readAsDataURL(file);
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* LEFT RAIL: Sections Outline with Drag-and-Drop */}
      <aside className={`xl:col-span-3 p-4 rounded-2xl border space-y-3 ${panelClass}`}>
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">
            Capítulos &amp; Secções ({doc.sections.length})
          </span>
          <button
            type="button"
            onClick={() => onUpdateDoc((prev) => addSection(prev, 'CHAPTER'))}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-orange-50 text-orange-700 hover:bg-orange-100 text-[11px] font-bold transition"
          >
            <Plus className="w-3 h-3" /> Cap.
          </button>
        </div>

        <div className="space-y-1 max-h-[640px] overflow-y-auto pr-1">
          {doc.sections.map((sec, idx) => {
            const isActive = activeSection?.id === sec.id;
            return (
              <div
                key={sec.id}
                draggable
                onDragStart={() => setDragSecIdx(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragSecIdx !== null && dragSecIdx !== idx) {
                    onUpdateDoc((prev) => reorderSections(prev, dragSecIdx, idx));
                  }
                  setDragSecIdx(null);
                }}
                onClick={() => onSelectSection(sec.id)}
                className={`group p-2.5 rounded-xl cursor-pointer flex items-center gap-2 transition ${
                  isActive
                    ? 'bg-orange-600 text-white shadow-sm'
                    : studioDark
                    ? 'hover:bg-slate-800 text-slate-300'
                    : 'hover:bg-slate-100 text-slate-700'
                } ${!sec.enabled ? 'opacity-50' : ''}`}
              >
                <GripVertical className="w-3.5 h-3.5 opacity-50 cursor-grab shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold truncate">{sec.title}</div>
                  <div className={`text-[10px] ${isActive ? 'text-white/75' : 'text-slate-400'}`}>
                    {sec.blocks.length} blocos • {countSectionWords(sec)} pal.
                  </div>
                </div>
                <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateDoc((prev) => duplicateSection(prev, sec.id));
                    }}
                    title="Duplicar secção"
                    className="p-1 rounded hover:bg-black/15"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateDoc((prev) => deleteSection(prev, sec.id));
                    }}
                    title="Eliminar secção"
                    className="p-1 rounded hover:bg-black/15"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </aside>

      {/* CENTER CANVAS: Clean Gamma-Inspired Visual Block Editor */}
      <section className="xl:col-span-6 space-y-4">
        <div
          className={`rounded-2xl border shadow-lg transition-all ${paddingClass}`}
          style={{
            backgroundColor: theme.palette.pageBg,
            color: theme.palette.textPrimary,
            borderColor: theme.palette.border,
            fontFamily: bodyFont,
            fontSize: `${Math.round(15 * doc.layout.fontScale)}px`,
          }}
        >
          {activeSection ? (
            <div className="space-y-4">
              {/* Running Header Preview */}
              {doc.layout.showHeader && (
                <div
                  className="text-[10px] uppercase tracking-widest opacity-55 flex items-center justify-between pb-2 border-b"
                  style={{ borderColor: theme.palette.border }}
                >
                  <span>{doc.layout.headerText || doc.title}</span>
                  <span>{activeSection.title}</span>
                </div>
              )}

              {/* Chapter Opener */}
              <div className="pb-4 border-b" style={{ borderColor: theme.palette.border }}>
                <span
                  className="text-[11px] font-black uppercase tracking-widest block"
                  style={{ color: primaryColor }}
                >
                  {activeSection.type === 'CHAPTER'
                    ? `${theme.chapterOpener.badgePrefix} ${activeSection.number || 1}`
                    : activeSection.type}
                </span>
                <input
                  type="text"
                  value={activeSection.title}
                  onChange={(e) => {
                    const val = e.target.value;
                    onUpdateDoc((prev) => ({
                      ...prev,
                      sections: prev.sections.map((s) =>
                        s.id === activeSection.id ? { ...s, title: val } : s
                      ),
                    }));
                  }}
                  className="w-full bg-transparent text-2xl sm:text-3xl mt-1 focus:outline-none"
                  style={{
                    fontFamily: headingFont,
                    fontWeight: theme.typography.headingWeight,
                    letterSpacing: theme.typography.headingTracking,
                  }}
                />
              </div>

              {/* Editable Blocks List */}
              <div className="space-y-3">
                {activeSection.blocks.map((block, bIdx) => {
                  const isSelected = selectedBlockId === block.id;
                  return (
                    <div
                      key={block.id}
                      draggable
                      onDragStart={() => setDragBlockIdx(bIdx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (dragBlockIdx !== null && dragBlockIdx !== bIdx) {
                          onUpdateDoc((prev) =>
                            reorderBlocksInSection(prev, activeSection.id, dragBlockIdx, bIdx)
                          );
                        }
                        setDragBlockIdx(null);
                      }}
                      onClick={() => setSelectedBlockId(block.id)}
                      className={`group relative rounded-xl p-2.5 -mx-2.5 transition ${
                        isSelected
                          ? 'ring-2 ring-orange-500/40 bg-orange-50/20'
                          : 'hover:bg-black/[0.025]'
                      }`}
                    >
                      {/* Floating Minimal Block Controls */}
                      <div className="absolute -top-3 right-2 hidden group-hover:flex items-center gap-1 px-1.5 py-0.5 rounded-lg bg-slate-900 text-white text-[10px] shadow z-10">
                        <span className="cursor-grab px-1 opacity-75" title="Arrastar bloco">
                          <GripVertical className="w-3 h-3 inline" />
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onUpdateDoc((prev) => duplicateBlockInSection(prev, activeSection.id, block.id));
                          }}
                          title="Duplicar bloco"
                          className="p-0.5 hover:text-orange-300"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onUpdateDoc((prev) => deleteBlockInSection(prev, activeSection.id, block.id));
                          }}
                          title="Eliminar bloco"
                          className="p-0.5 hover:text-rose-400"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>

                      {/* HEADING */}
                      {block.type === 'heading' && (
                        <div className="space-y-1">
                          {isSelected && (
                            <div className="flex gap-1 text-[10px]">
                              {([2, 3, 4] as const).map((lvl) => (
                                <button
                                  key={lvl}
                                  type="button"
                                  onClick={() =>
                                    onUpdateDoc((prev) =>
                                      updateBlockInSection(prev, activeSection.id, block.id, (b) =>
                                        b.type === 'heading' ? { ...b, level: lvl } : b
                                      )
                                    )
                                  }
                                  className={`px-1.5 py-0.5 rounded font-bold ${
                                    block.level === lvl ? 'bg-slate-900 text-white' : 'bg-slate-200 text-slate-700'
                                  }`}
                                >
                                  H{lvl}
                                </button>
                              ))}
                            </div>
                          )}
                          <input
                            type="text"
                            value={block.text}
                            onChange={(e) => {
                              const val = e.target.value;
                              onUpdateDoc((prev) =>
                                updateBlockInSection(prev, activeSection.id, block.id, (b) =>
                                  b.type === 'heading' ? { ...b, text: val } : b
                                )
                              );
                            }}
                            className={`w-full bg-transparent focus:outline-none ${
                              block.level === 2
                                ? 'text-xl font-black'
                                : block.level === 3
                                ? 'text-lg font-extrabold'
                                : 'text-sm font-bold uppercase tracking-wide'
                            }`}
                            style={{ fontFamily: headingFont, color: primaryColor }}
                          />
                        </div>
                      )}

                      {/* PARAGRAPH */}
                      {block.type === 'paragraph' && (
                        <div className="space-y-1">
                          <textarea
                            rows={Math.max(2, Math.ceil(block.text.length / 82))}
                            value={block.text}
                            onChange={(e) => {
                              const val = e.target.value;
                              onUpdateDoc((prev) =>
                                updateBlockInSection(prev, activeSection.id, block.id, (b) =>
                                  b.type === 'paragraph' ? { ...b, text: val } : b
                                )
                              );
                            }}
                            className="w-full bg-transparent focus:outline-none resize-none"
                            style={{
                              lineHeight: doc.layout.lineHeight,
                              textAlign: doc.layout.textAlign,
                            }}
                          />
                          {isSelected && (
                            <label className="inline-flex items-center gap-1.5 text-[10px] text-slate-500 font-semibold">
                              <input
                                type="checkbox"
                                checked={Boolean(block.dropCap)}
                                onChange={(e) =>
                                  onUpdateDoc((prev) =>
                                    updateBlockInSection(prev, activeSection.id, block.id, (b) =>
                                      b.type === 'paragraph' ? { ...b, dropCap: e.target.checked } : b
                                    )
                                  )
                                }
                              />
                              Usar letra capitular (Drop Cap)
                            </label>
                          )}
                        </div>
                      )}

                      {/* QUOTE */}
                      {block.type === 'quote' && (
                        <blockquote
                          className="pl-4 py-2 border-l-4 italic space-y-1"
                          style={{ borderColor: accentColor }}
                        >
                          <textarea
                            rows={2}
                            value={block.text}
                            onChange={(e) => {
                              const val = e.target.value;
                              onUpdateDoc((prev) =>
                                updateBlockInSection(prev, activeSection.id, block.id, (b) =>
                                  b.type === 'quote' ? { ...b, text: val } : b
                                )
                              );
                            }}
                            className="w-full bg-transparent text-base focus:outline-none resize-none"
                            style={{ fontFamily: headingFont }}
                          />
                          <input
                            type="text"
                            value={block.attribution || ''}
                            placeholder="— Autor / Fonte"
                            onChange={(e) => {
                              const val = e.target.value;
                              onUpdateDoc((prev) =>
                                updateBlockInSection(prev, activeSection.id, block.id, (b) =>
                                  b.type === 'quote' ? { ...b, attribution: val } : b
                                )
                              );
                            }}
                            className="w-full bg-transparent text-xs not-italic opacity-70 focus:outline-none"
                          />
                        </blockquote>
                      )}

                      {/* CALLOUT */}
                      {block.type === 'callout' && (
                        <div
                          className="p-4 rounded-r-xl border-l-4 space-y-1.5"
                          style={{
                            backgroundColor: theme.palette.calloutBg,
                            borderColor: accentColor,
                          }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <input
                              type="text"
                              value={block.title || ''}
                              placeholder="Título da Caixa"
                              onChange={(e) => {
                                const val = e.target.value;
                                onUpdateDoc((prev) =>
                                  updateBlockInSection(prev, activeSection.id, block.id, (b) =>
                                    b.type === 'callout' ? { ...b, title: val } : b
                                  )
                                );
                              }}
                              className="bg-transparent font-black text-xs uppercase tracking-wide focus:outline-none flex-1"
                              style={{ color: primaryColor }}
                            />
                            {isSelected && (
                              <select
                                value={block.tone}
                                onChange={(e) =>
                                  onUpdateDoc((prev) =>
                                    updateBlockInSection(prev, activeSection.id, block.id, (b) =>
                                      b.type === 'callout'
                                        ? { ...b, tone: e.target.value as CalloutTone }
                                        : b
                                    )
                                  )
                                }
                                className="text-[10px] rounded border border-slate-300 bg-white text-slate-800 px-1.5 py-0.5 font-bold"
                              >
                                <option value="tip">💡 Dica</option>
                                <option value="insight">✨ Insight</option>
                                <option value="example">📊 Exemplo</option>
                                <option value="exercise">✍️ Exercício</option>
                                <option value="warning">⚠️ Alerta</option>
                              </select>
                            )}
                          </div>
                          <textarea
                            rows={2}
                            value={block.text}
                            onChange={(e) => {
                              const val = e.target.value;
                              onUpdateDoc((prev) =>
                                updateBlockInSection(prev, activeSection.id, block.id, (b) =>
                                  b.type === 'callout' ? { ...b, text: val } : b
                                )
                              );
                            }}
                            className="w-full bg-transparent text-sm focus:outline-none resize-none"
                          />
                        </div>
                      )}

                      {/* LIST */}
                      {block.type === 'list' && (
                        <div className="space-y-1.5">
                          {isSelected && (
                            <div className="flex items-center gap-2 text-[10px]">
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateDoc((prev) =>
                                    updateBlockInSection(prev, activeSection.id, block.id, (b) =>
                                      b.type === 'list' ? { ...b, ordered: !b.ordered } : b
                                    )
                                  )
                                }
                                className="px-2 py-0.5 rounded bg-slate-200 text-slate-800 font-bold"
                              >
                                {block.ordered ? '1. Numerada' : '• Marcadores'}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateDoc((prev) =>
                                    updateBlockInSection(prev, activeSection.id, block.id, (b) =>
                                      b.type === 'list' ? { ...b, items: [...b.items, 'Novo item'] } : b
                                    )
                                  )
                                }
                                className="px-2 py-0.5 rounded bg-orange-100 text-orange-700 font-bold"
                              >
                                + Item
                              </button>
                            </div>
                          )}
                          <div className="space-y-1 pl-2">
                            {block.items.map((item, idx) => (
                              <div key={idx} className="flex items-center gap-2 text-sm">
                                <span className="font-bold text-xs opacity-60 w-5 shrink-0">
                                  {block.ordered ? `${idx + 1}.` : '•'}
                                </span>
                                <input
                                  type="text"
                                  value={item}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    onUpdateDoc((prev) =>
                                      updateBlockInSection(prev, activeSection.id, block.id, (b) =>
                                        b.type === 'list'
                                          ? {
                                              ...b,
                                              items: b.items.map((it, ii) => (ii === idx ? val : it)),
                                            }
                                          : b
                                      )
                                    );
                                  }}
                                  className="flex-1 bg-transparent focus:outline-none"
                                />
                                {isSelected && block.items.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onUpdateDoc((prev) =>
                                        updateBlockInSection(prev, activeSection.id, block.id, (b) =>
                                          b.type === 'list'
                                            ? { ...b, items: b.items.filter((_, ii) => ii !== idx) }
                                            : b
                                        )
                                      )
                                    }
                                    className="text-rose-500 text-xs"
                                  >
                                    ×
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* TABLE */}
                      {block.type === 'table' && (
                        <div className="space-y-2">
                          <div className="overflow-x-auto rounded-xl border" style={{ borderColor: theme.palette.border }}>
                            <table className="w-full text-xs border-collapse">
                              <thead>
                                <tr
                                  style={{
                                    backgroundColor: theme.palette.tableHeaderBg,
                                    color: theme.palette.tableHeaderText,
                                  }}
                                >
                                  {block.headers.map((h, hi) => (
                                    <th key={hi} className="p-2 text-left">
                                      <input
                                        type="text"
                                        value={h}
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          onUpdateDoc((prev) =>
                                            updateBlockInSection(prev, activeSection.id, block.id, (b) =>
                                              b.type === 'table'
                                                ? {
                                                    ...b,
                                                    headers: b.headers.map((x, xi) => (xi === hi ? val : x)),
                                                  }
                                                : b
                                            )
                                          );
                                        }}
                                        className="w-full bg-transparent font-bold focus:outline-none"
                                      />
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {block.rows.map((row, ri) => (
                                  <tr key={ri} className="border-t" style={{ borderColor: theme.palette.border }}>
                                    {row.map((cell, ci) => (
                                      <td key={ci} className="p-2">
                                        <input
                                          type="text"
                                          value={cell}
                                          onChange={(e) => {
                                            const val = e.target.value;
                                            onUpdateDoc((prev) =>
                                              updateBlockInSection(prev, activeSection.id, block.id, (b) =>
                                                b.type === 'table'
                                                  ? {
                                                      ...b,
                                                      rows: b.rows.map((r, rIdx) =>
                                                        rIdx === ri
                                                          ? r.map((c, cIdx) => (cIdx === ci ? val : c))
                                                          : r
                                                      ),
                                                    }
                                                  : b
                                              )
                                            );
                                          }}
                                          className="w-full bg-transparent focus:outline-none"
                                        />
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                          {isSelected && (
                            <div className="flex gap-2 text-[10px]">
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateDoc((prev) =>
                                    updateBlockInSection(prev, activeSection.id, block.id, (b) =>
                                      b.type === 'table'
                                        ? { ...b, rows: [...b.rows, b.headers.map(() => 'Novo valor')] }
                                        : b
                                    )
                                  )
                                }
                                className="px-2 py-0.5 rounded bg-slate-200 text-slate-800 font-bold"
                              >
                                + Linha
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateDoc((prev) =>
                                    updateBlockInSection(prev, activeSection.id, block.id, (b) =>
                                      b.type === 'table'
                                        ? {
                                            ...b,
                                            headers: [...b.headers, `Coluna ${b.headers.length + 1}`],
                                            rows: b.rows.map((r) => [...r, '—']),
                                          }
                                        : b
                                    )
                                  )
                                }
                                className="px-2 py-0.5 rounded bg-slate-200 text-slate-800 font-bold"
                              >
                                + Coluna
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {/* IMAGE */}
                      {block.type === 'image' && (
                        <div className="space-y-2">
                          <figure
                            className={
                              block.layout === 'full'
                                ? 'w-full'
                                : block.layout === 'wide'
                                ? 'max-w-xl mx-auto'
                                : 'max-w-md mx-auto'
                            }
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={block.url}
                              alt={block.alt || activeSection.title}
                              className="w-full h-48 object-cover"
                              style={{
                                borderRadius: theme.imageTreatment.borderRadius,
                                border: theme.imageTreatment.borderStyle,
                                boxShadow: theme.imageTreatment.shadow,
                              }}
                            />
                            <input
                              type="text"
                              value={block.caption || ''}
                              placeholder="Legenda da imagem..."
                              onChange={(e) => {
                                const val = e.target.value;
                                onUpdateDoc((prev) =>
                                  updateBlockInSection(prev, activeSection.id, block.id, (b) =>
                                    b.type === 'image' ? { ...b, caption: val } : b
                                  )
                                );
                              }}
                              className="w-full bg-transparent text-xs italic text-center opacity-75 mt-1.5 focus:outline-none"
                            />
                          </figure>
                          {isSelected && (
                            <div className="p-2.5 rounded-xl bg-slate-100 text-slate-800 space-y-2 text-[11px]">
                              <div className="flex flex-wrap items-center gap-2">
                                <select
                                  value={chapterImageStyle}
                                  onChange={(e) => setChapterImageStyle(e.target.value as 'PHOTOREALISTIC' | 'EDITORIAL' | 'MODERN_3D' | 'ILLUSTRATION')}
                                  className="px-2 py-1 rounded-lg bg-white border border-slate-300 font-bold"
                                >
                                  <option value="PHOTOREALISTIC">📷 Fotorrealista</option>
                                  <option value="EDITORIAL">✨ Editorial</option>
                                  <option value="MODERN_3D">🧊 3D Moderno</option>
                                  <option value="ILLUSTRATION">🎨 Ilustração</option>
                                </select>
                                <select
                                  value={chapterImageCulture}
                                  onChange={(e) => setChapterImageCulture(e.target.value as 'ANGOLA_AFRICA' | 'CPLP' | 'GLOBAL')}
                                  className="px-2 py-1 rounded-lg bg-white border border-slate-300 font-bold"
                                >
                                  <option value="ANGOLA_AFRICA">🇦🇴 Angola &amp; África</option>
                                  <option value="CPLP">🌍 CPLP</option>
                                  <option value="GLOBAL">🌐 Global</option>
                                </select>
                                <button
                                  type="button"
                                  disabled={generatingImageBlockId === block.id}
                                  onClick={() => void handleGenerateAiBlockImage(block.id, block.caption)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gradient-to-r from-orange-600 to-amber-600 text-white font-black disabled:opacity-50"
                                >
                                  <Sparkles className="w-3 h-3" />
                                  {generatingImageBlockId === block.id ? 'Gerando...' : 'Gerar Imagem Realista IA (2 cr.)'}
                                </button>
                                <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 text-white font-bold cursor-pointer">
                                  <Upload className="w-3 h-3" /> Carregar Foto
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={(e) => {
                                      const f = e.target.files?.[0];
                                      if (f) handleImageFileUpload(block.id, f);
                                    }}
                                  />
                                </label>
                                {(['centered', 'wide', 'full'] as const).map((ly) => (
                                  <button
                                    key={ly}
                                    type="button"
                                    onClick={() =>
                                      onUpdateDoc((prev) =>
                                        updateBlockInSection(prev, activeSection.id, block.id, (b) =>
                                          b.type === 'image' ? { ...b, layout: ly } : b
                                        )
                                      )
                                    }
                                    className={`px-2 py-1 rounded font-bold ${
                                      block.layout === ly ? 'bg-orange-600 text-white' : 'bg-white border'
                                    }`}
                                  >
                                    {ly === 'centered' ? 'Compacta' : ly === 'wide' ? 'Larga' : 'Completa'}
                                  </button>
                                ))}
                              </div>
                              {imageAiFeedback && (
                                <p className="text-[11px] font-semibold text-slate-700">{imageAiFeedback}</p>
                              )}
                              <div className="space-y-1.5 pt-1">
                                <div className="flex flex-wrap gap-1">
                                  <button
                                    type="button"
                                    onClick={() => setImageGalleryCat('ALL')}
                                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                      imageGalleryCat === 'ALL' ? 'bg-orange-600 text-white' : 'bg-white border'
                                    }`}
                                  >
                                    🌐 Todas ({ALL_EDITORIAL_PHOTOS.length})
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setImageGalleryCat('SUGGESTED')}
                                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                      imageGalleryCat === 'SUGGESTED' ? 'bg-orange-600 text-white' : 'bg-white border'
                                    }`}
                                  >
                                    ✨ Sugeridas
                                  </button>
                                  {EDITORIAL_PHOTO_CATEGORIES.map((cat) => (
                                    <button
                                      key={cat.id}
                                      type="button"
                                      onClick={() => setImageGalleryCat(cat.id)}
                                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                        imageGalleryCat === cat.id ? 'bg-orange-600 text-white' : 'bg-white border'
                                      }`}
                                    >
                                      {cat.emoji} {cat.label}
                                    </button>
                                  ))}
                                </div>
                                <div className="grid grid-cols-5 sm:grid-cols-8 gap-1.5 max-h-44 overflow-y-auto pr-1">
                                  {(imageGalleryCat === 'SUGGESTED'
                                    ? getTopicPhotoAlternatives(`${activeSection.title} ${doc.title}`)
                                    : imageGalleryCat === 'ALL'
                                    ? ALL_EDITORIAL_PHOTOS
                                    : EDITORIAL_PHOTO_CATEGORIES.find((c) => c.id === imageGalleryCat)?.photos ||
                                      ALL_EDITORIAL_PHOTOS
                                  ).map((u, i) => (
                                    <button
                                      key={`${imageGalleryCat}-${i}`}
                                      type="button"
                                      onClick={() =>
                                        onUpdateDoc((prev) =>
                                          updateBlockInSection(prev, activeSection.id, block.id, (b) =>
                                            b.type === 'image' ? { ...b, url: u } : b
                                          )
                                        )
                                      }
                                      className={`aspect-[4/3] rounded overflow-hidden border-2 ${
                                        block.url === u ? 'border-orange-600' : 'border-slate-200 hover:border-orange-400'
                                      }`}
                                    >
                                      {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img src={u} alt="" loading="lazy" className="w-full h-full object-cover" />
                                    </button>
                                  ))}
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* CHART */}
                      {block.type === 'chart' && (
                        <div className="p-3.5 rounded-xl border space-y-2" style={{ borderColor: theme.palette.border }}>
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <input
                              type="text"
                              value={block.chart.title}
                              onChange={(e) => {
                                const val = e.target.value;
                                onUpdateDoc((prev) =>
                                  updateBlockInSection(prev, activeSection.id, block.id, (b) =>
                                    b.type === 'chart' ? { ...b, chart: { ...b.chart, title: val } } : b
                                  )
                                );
                              }}
                              className="font-bold text-xs bg-transparent flex-1 focus:outline-none"
                            />
                            <div className="flex gap-1">
                              {(['bar', 'line', 'donut'] as const).map((ct) => (
                                <button
                                  key={ct}
                                  type="button"
                                  onClick={() =>
                                    onUpdateDoc((prev) =>
                                      updateBlockInSection(prev, activeSection.id, block.id, (b) =>
                                        b.type === 'chart' ? { ...b, chart: { ...b.chart, type: ct } } : b
                                      )
                                    )
                                  }
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                    block.chart.type === ct ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
                                  }`}
                                >
                                  {ct === 'bar' ? 'Barras' : ct === 'line' ? 'Linha' : 'Pizza'}
                                </button>
                              ))}
                            </div>
                          </div>
                          <div
                            className="w-full overflow-hidden rounded-lg"
                            dangerouslySetInnerHTML={{ __html: renderChartSvgString(block.chart) }}
                          />
                          {isSelected && (
                            <div className="p-2.5 rounded-xl bg-slate-100 text-slate-800 space-y-2 text-[10px]">
                              <div className="flex flex-wrap items-center justify-between gap-1.5">
                                <span className="font-black text-slate-700">
                                  📊 Modelos de Gráficos Prontos ({EDITORIAL_CHART_PRESETS.length})
                                </span>
                                <div className="flex flex-wrap gap-1">
                                  <button
                                    type="button"
                                    onClick={() => setChartPresetCat('ALL')}
                                    className={`px-2 py-0.5 rounded font-bold ${
                                      chartPresetCat === 'ALL' ? 'bg-orange-600 text-white' : 'bg-white border'
                                    }`}
                                  >
                                    Todos
                                  </button>
                                  {EDITORIAL_CHART_CATEGORIES.map((cat) => (
                                    <button
                                      key={cat}
                                      type="button"
                                      onClick={() => setChartPresetCat(cat)}
                                      className={`px-2 py-0.5 rounded font-bold ${
                                        chartPresetCat === cat ? 'bg-orange-600 text-white' : 'bg-white border'
                                      }`}
                                    >
                                      {cat}
                                    </button>
                                  ))}
                                </div>
                              </div>
                              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-40 overflow-y-auto pr-1">
                                {EDITORIAL_CHART_PRESETS.filter(
                                  (p) => chartPresetCat === 'ALL' || p.category === chartPresetCat
                                ).map((preset) => (
                                  <button
                                    key={preset.id}
                                    type="button"
                                    onClick={() =>
                                      onUpdateDoc((prev) =>
                                        updateBlockInSection(prev, activeSection.id, block.id, (b) =>
                                          b.type === 'chart'
                                            ? {
                                                ...b,
                                                chart: {
                                                  ...preset.chart,
                                                  data: preset.chart.data.map((d) => ({ ...d })),
                                                },
                                              }
                                            : b
                                        )
                                      )
                                    }
                                    className="text-left p-2 rounded-lg bg-white hover:bg-orange-50 border border-slate-200 hover:border-orange-400 transition"
                                  >
                                    <div className="font-black text-slate-900 truncate">
                                      {preset.emoji} {preset.label}
                                    </div>
                                    <div className="text-[9px] text-slate-500">
                                      {preset.category} •{' '}
                                      {preset.chart.type === 'bar'
                                        ? 'Barras'
                                        : preset.chart.type === 'line'
                                        ? 'Linha'
                                        : 'Pizza'}
                                    </div>
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* DIAGRAM */}
                      {block.type === 'diagram' && (
                        <div className="space-y-2">
                          {isSelected && (
                            <div className="flex items-center gap-2 flex-wrap text-[10px]">
                              <input
                                type="text"
                                value={block.title}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  onUpdateDoc((prev) =>
                                    updateBlockInSection(prev, activeSection.id, block.id, (b) =>
                                      b.type === 'diagram' ? { ...b, title: val } : b
                                    )
                                  );
                                }}
                                className="px-2 py-1 rounded border border-slate-300 bg-white text-slate-800 font-bold flex-1"
                              />
                              <select
                                value={block.diagramType}
                                onChange={(e) =>
                                  onUpdateDoc((prev) =>
                                    updateBlockInSection(prev, activeSection.id, block.id, (b) =>
                                      b.type === 'diagram'
                                        ? { ...b, diagramType: e.target.value as DiagramType }
                                        : b
                                    )
                                  )
                                }
                                className="px-2 py-1 rounded border border-slate-300 bg-white text-slate-800 font-bold"
                              >
                                <option value="process">Processo</option>
                                <option value="timeline">Linha do Tempo</option>
                                <option value="comparison">Comparação</option>
                                <option value="framework">Framework</option>
                              </select>
                            </div>
                          )}
                          <div
                            className="w-full overflow-hidden rounded-xl"
                            dangerouslySetInnerHTML={{
                              __html: renderDiagramSvg(block, primaryColor, accentColor),
                            }}
                          />
                        </div>
                      )}

                      {/* CASE STUDY */}
                      {block.type === 'case_study' && (
                        <div
                          className="p-4 rounded-xl border space-y-2"
                          style={{ backgroundColor: theme.palette.surfaceBg, borderColor: theme.palette.border }}
                        >
                          <span className="text-[10px] font-black uppercase tracking-wider" style={{ color: primaryColor }}>
                            Estudo de Caso
                          </span>
                          <input
                            type="text"
                            value={block.title}
                            onChange={(e) => {
                              const val = e.target.value;
                              onUpdateDoc((prev) =>
                                updateBlockInSection(prev, activeSection.id, block.id, (b) =>
                                  b.type === 'case_study' ? { ...b, title: val } : b
                                )
                              );
                            }}
                            className="w-full bg-transparent font-extrabold text-sm focus:outline-none"
                          />
                          <textarea
                            rows={2}
                            value={block.context}
                            onChange={(e) => {
                              const val = e.target.value;
                              onUpdateDoc((prev) =>
                                updateBlockInSection(prev, activeSection.id, block.id, (b) =>
                                  b.type === 'case_study' ? { ...b, context: val } : b
                                )
                              );
                            }}
                            className="w-full bg-transparent text-xs focus:outline-none resize-none"
                          />
                          <textarea
                            rows={2}
                            value={block.outcome}
                            onChange={(e) => {
                              const val = e.target.value;
                              onUpdateDoc((prev) =>
                                updateBlockInSection(prev, activeSection.id, block.id, (b) =>
                                  b.type === 'case_study' ? { ...b, outcome: val } : b
                                )
                              );
                            }}
                            className="w-full bg-transparent text-xs font-semibold focus:outline-none resize-none"
                          />
                        </div>
                      )}

                      {/* EXERCISE */}
                      {block.type === 'exercise' && (
                        <div
                          className="p-4 rounded-xl border-2 border-dashed space-y-2"
                          style={{ borderColor: accentColor }}
                        >
                          <span className="text-[10px] font-black uppercase tracking-wider" style={{ color: accentColor }}>
                            Exercício Prático
                          </span>
                          <input
                            type="text"
                            value={block.title}
                            onChange={(e) => {
                              const val = e.target.value;
                              onUpdateDoc((prev) =>
                                updateBlockInSection(prev, activeSection.id, block.id, (b) =>
                                  b.type === 'exercise' ? { ...b, title: val } : b
                                )
                              );
                            }}
                            className="w-full bg-transparent font-extrabold text-sm focus:outline-none"
                          />
                          <textarea
                            rows={2}
                            value={block.prompt}
                            onChange={(e) => {
                              const val = e.target.value;
                              onUpdateDoc((prev) =>
                                updateBlockInSection(prev, activeSection.id, block.id, (b) =>
                                  b.type === 'exercise' ? { ...b, prompt: val } : b
                                )
                              );
                            }}
                            className="w-full bg-transparent text-xs focus:outline-none resize-none"
                          />
                        </div>
                      )}

                      {/* DIVIDER */}
                      {block.type === 'divider' && (
                        <div className="py-2 text-center text-sm tracking-widest opacity-50" style={{ color: primaryColor }}>
                          {block.style === 'ornament' ? `— ${theme.pageGeometry.ornament} —` : '• • •'}
                        </div>
                      )}

                      {/* PAGE BREAK */}
                      {block.type === 'page_break' && (
                        <div className="py-2 flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-orange-600">
                          <span className="flex-1 border-t border-dashed border-orange-400" />
                          <span>Quebra de Página</span>
                          <span className="flex-1 border-t border-dashed border-orange-400" />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Clean Insert Block Bar */}
              <div className="pt-4 border-t space-y-3" style={{ borderColor: theme.palette.border }}>
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setShowInsertMenu((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-orange-600 text-white text-xs font-bold transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {showInsertMenu ? 'Fechar Blocos' : 'Inserir Bloco Editorial'}
                  </button>

                  <button
                    type="button"
                    onClick={onOpenPreview}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-bold hover:bg-black/5 transition"
                    style={{ borderColor: theme.palette.border }}
                  >
                    <Eye className="w-3.5 h-3.5" /> Pré-visualizar
                  </button>
                </div>

                {showInsertMenu && (
                  <div className="p-3 rounded-2xl border bg-slate-50 text-slate-900 grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {BLOCK_CATALOG.map((item) => (
                      <button
                        key={item.type}
                        type="button"
                        onClick={() => handleAddBlock(item.type)}
                        className="p-2 rounded-xl bg-white hover:bg-orange-50 hover:border-orange-400 border border-slate-200 text-left flex items-center gap-2 text-xs font-bold transition"
                      >
                        <span className="text-orange-600">{item.icon}</span>
                        <span className="truncate">{item.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Running Footer Preview */}
              {doc.layout.showFooter && (
                <div
                  className="text-[10px] opacity-55 flex items-center justify-between pt-3 border-t"
                  style={{ borderColor: theme.palette.border }}
                >
                  <span>{doc.layout.footerText || doc.authorName}</span>
                  {doc.layout.showPageNumbers && <span>Página {(activeSection.number || 1) + 2}</span>}
                </div>
              )}
            </div>
          ) : (
            <p className="text-sm text-slate-500">Selecione uma secção para editar.</p>
          )}
        </div>
      </section>

      {/* RIGHT INSPECTOR: Estilo | Página | Histórico */}
      <aside className={`xl:col-span-3 p-4 rounded-2xl border space-y-4 ${panelClass}`}>
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-bold">
          <button
            type="button"
            onClick={() => setInspectorTab('style')}
            className={`py-1.5 rounded-lg flex items-center justify-center gap-1 transition ${
              inspectorTab === 'style' ? 'bg-white dark:bg-slate-900 shadow-sm text-orange-600' : 'text-slate-500'
            }`}
          >
            <Palette className="w-3 h-3" /> Estilo
          </button>
          <button
            type="button"
            onClick={() => setInspectorTab('page')}
            className={`py-1.5 rounded-lg flex items-center justify-center gap-1 transition ${
              inspectorTab === 'page' ? 'bg-white dark:bg-slate-900 shadow-sm text-orange-600' : 'text-slate-500'
            }`}
          >
            <Layout className="w-3 h-3" /> Página
          </button>
          <button
            type="button"
            onClick={() => setInspectorTab('history')}
            className={`py-1.5 rounded-lg flex items-center justify-center gap-1 transition ${
              inspectorTab === 'history' ? 'bg-white dark:bg-slate-900 shadow-sm text-orange-600' : 'text-slate-500'
            }`}
          >
            <History className="w-3 h-3" /> Histórico
          </button>
        </div>

        {inspectorTab === 'style' && (
          <div className="space-y-3.5 text-xs">
            <div>
              <label className="block font-bold text-slate-500 mb-1">Tema Editorial (10 Estilos)</label>
              <select
                value={doc.themeId}
                onChange={(e) =>
                  onUpdateDoc((prev) => applyThemeToDocument(prev, e.target.value as EditorialThemeId))
                }
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-bold"
              >
                {EDITORIAL_THEME_LIST.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-bold text-slate-500 mb-1">Cor Primária</label>
                <input
                  type="color"
                  value={primaryColor}
                  onChange={(e) =>
                    onUpdateDoc((prev) => ({
                      ...prev,
                      layout: { ...prev.layout, customPrimaryColor: e.target.value },
                    }))
                  }
                  className="w-full h-9 rounded-lg border cursor-pointer"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-500 mb-1">Cor Destaque</label>
                <input
                  type="color"
                  value={accentColor}
                  onChange={(e) =>
                    onUpdateDoc((prev) => ({
                      ...prev,
                      layout: { ...prev.layout, customAccentColor: e.target.value },
                    }))
                  }
                  className="w-full h-9 rounded-lg border cursor-pointer"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-500 mb-1">Fonte dos Títulos</label>
              <select
                value={doc.layout.customHeadingFont || ''}
                onChange={(e) =>
                  onUpdateDoc((prev) => ({
                    ...prev,
                    layout: { ...prev.layout, customHeadingFont: e.target.value || undefined },
                  }))
                }
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
              >
                {FONT_OPTIONS.map((f) => (
                  <option key={f.label} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-500 mb-1">Fonte do Corpo</label>
              <select
                value={doc.layout.customBodyFont || ''}
                onChange={(e) =>
                  onUpdateDoc((prev) => ({
                    ...prev,
                    layout: { ...prev.layout, customBodyFont: e.target.value || undefined },
                  }))
                }
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
              >
                {FONT_OPTIONS.map((f) => (
                  <option key={f.label} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-500 mb-1">
                Espaçamento entre Linhas ({doc.layout.lineHeight.toFixed(2)})
              </label>
              <input
                type="range"
                min={1.35}
                max={1.95}
                step={0.05}
                value={doc.layout.lineHeight}
                onChange={(e) =>
                  onUpdateDoc((prev) => ({
                    ...prev,
                    layout: { ...prev.layout, lineHeight: Number(e.target.value) },
                  }))
                }
                className="w-full accent-orange-600"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-500 mb-1">Alinhamento do Texto</label>
              <div className="grid grid-cols-3 gap-1">
                {(['left', 'justify', 'center'] as TextAlign[]).map((al) => (
                  <button
                    key={al}
                    type="button"
                    onClick={() =>
                      onUpdateDoc((prev) => ({
                        ...prev,
                        layout: { ...prev.layout, textAlign: al },
                      }))
                    }
                    className={`py-1.5 rounded-lg font-bold ${
                      doc.layout.textAlign === al
                        ? 'bg-orange-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600'
                    }`}
                  >
                    {al === 'left' ? 'Esquerda' : al === 'justify' ? 'Justif.' : 'Centro'}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {inspectorTab === 'page' && (
          <div className="space-y-3.5 text-xs">
            <div>
              <label className="block font-bold text-slate-500 mb-1">Tamanho de Página</label>
              <select
                value={doc.layout.pageSize}
                onChange={(e) =>
                  onUpdateDoc((prev) => ({
                    ...prev,
                    layout: { ...prev.layout, pageSize: e.target.value as PageSize },
                  }))
                }
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-bold"
              >
                <option value="A4">A4 (210 × 297 mm)</option>
                <option value="LETTER">US Letter</option>
                <option value="BOOK_6X9">Livro 6 × 9&quot;</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-500 mb-1">Margens</label>
              <select
                value={doc.layout.margins}
                onChange={(e) =>
                  onUpdateDoc((prev) => ({
                    ...prev,
                    layout: { ...prev.layout, margins: e.target.value as MarginPreset },
                  }))
                }
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-bold"
              >
                <option value="compact">Compactas</option>
                <option value="balanced">Equilibradas</option>
                <option value="generous">Generosas</option>
              </select>
            </div>

            <div>
              <label className="inline-flex items-center gap-2 font-bold mb-1">
                <input
                  type="checkbox"
                  checked={doc.layout.showHeader}
                  onChange={(e) =>
                    onUpdateDoc((prev) => ({
                      ...prev,
                      layout: { ...prev.layout, showHeader: e.target.checked },
                    }))
                  }
                />
                Cabeçalho
              </label>
              <input
                type="text"
                value={doc.layout.headerText || ''}
                placeholder={doc.title}
                onChange={(e) =>
                  onUpdateDoc((prev) => ({
                    ...prev,
                    layout: { ...prev.layout, headerText: e.target.value },
                  }))
                }
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-1.5 text-xs"
              />
            </div>

            <div>
              <label className="inline-flex items-center gap-2 font-bold mb-1">
                <input
                  type="checkbox"
                  checked={doc.layout.showFooter}
                  onChange={(e) =>
                    onUpdateDoc((prev) => ({
                      ...prev,
                      layout: { ...prev.layout, showFooter: e.target.checked },
                    }))
                  }
                />
                Rodapé
              </label>
              <input
                type="text"
                value={doc.layout.footerText || ''}
                placeholder={doc.authorName}
                onChange={(e) =>
                  onUpdateDoc((prev) => ({
                    ...prev,
                    layout: { ...prev.layout, footerText: e.target.value },
                  }))
                }
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-1.5 text-xs"
              />
            </div>

            <label className="inline-flex items-center gap-2 font-bold">
              <input
                type="checkbox"
                checked={doc.layout.showPageNumbers}
                onChange={(e) =>
                  onUpdateDoc((prev) => ({
                    ...prev,
                    layout: { ...prev.layout, showPageNumbers: e.target.checked },
                  }))
                }
              />
              Mostrar Números de Página
            </label>
          </div>
        )}

        {inspectorTab === 'history' && (
          <div className="space-y-3 text-xs">
            <div className="flex gap-1.5">
              <input
                type="text"
                value={snapshotName}
                onChange={(e) => setSnapshotName(e.target.value)}
                placeholder="Nome da versão..."
                className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  onCreateSnapshot(snapshotName.trim() || `Versão ${(doc.snapshots?.length || 0) + 1}`);
                  setSnapshotName('');
                }}
                className="px-3 py-1.5 rounded-xl bg-slate-900 text-white font-bold text-[11px]"
              >
                Marcar
              </button>
            </div>

            {(doc.snapshots || []).length === 0 ? (
              <p className="text-[11px] text-slate-500">
                Ainda sem versões registadas. Clique em &quot;Guardar&quot; ou crie um marco acima.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-72 overflow-y-auto">
                {doc.snapshots.map((snap) => (
                  <div
                    key={snap.id}
                    className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 space-y-0.5"
                  >
                    <div className="font-bold text-xs">{snap.label}</div>
                    <div className="text-[10px] text-slate-500">
                      {snap.sectionCount} secções • {snap.wordCount.toLocaleString('pt-AO')} pal. •{' '}
                      {new Date(snap.createdAt).toLocaleTimeString('pt-AO', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
