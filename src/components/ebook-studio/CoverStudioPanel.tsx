'use client';

import React, { useState } from 'react';
import { Upload, Sparkles } from 'lucide-react';
import { getTopicPhotoAlternatives } from '@/modules/ai-studio/ebook-visuals';
import {
  ALL_EDITORIAL_PHOTOS,
  EDITORIAL_PHOTO_CATEGORIES,
  type EditorialMediaCategory,
} from '@/modules/ai-studio/editorial-media-library';
import { getEditorialTheme } from '@/modules/ebook-studio/themes';
import type { CoverLayout, EditorialDocumentV2 } from '@/modules/ebook-studio/types';

interface CoverStudioPanelProps {
  doc: EditorialDocumentV2;
  studioDark: boolean;
  onUpdateDoc: (updater: (prev: EditorialDocumentV2) => EditorialDocumentV2) => void;
}

const COVER_LAYOUTS: Array<{ id: CoverLayout; label: string }> = [
  { id: 'EDITORIAL_SPLIT', label: 'Editorial Split' },
  { id: 'FULL_BLEED_OVERLAY', label: 'Foto Completa' },
  { id: 'MINIMAL_TYPOGRAPHIC', label: 'Tipográfica' },
  { id: 'MAGAZINE_FRAME', label: 'Moldura Magazine' },
  { id: 'LUXURY_MONOGRAM', label: 'Luxo Clássico' },
];

export default function CoverStudioPanel({
  doc,
  studioDark,
  onUpdateDoc,
}: CoverStudioPanelProps) {
  const theme = getEditorialTheme(doc.themeId);
  const bg = doc.cover.backgroundColor || theme.palette.coverBg;
  const textCol = doc.cover.textColor || theme.palette.coverText;
  const accent = doc.cover.accentColor || theme.palette.accent;
  const titleFont = doc.cover.titleFont || theme.typography.headingFont;

  const cardClass = studioDark
    ? 'bg-slate-900 border-slate-800 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900';

  const [aiImageStyle, setAiImageStyle] = useState<'PHOTOREALISTIC' | 'EDITORIAL' | 'MODERN_3D' | 'ILLUSTRATION'>('PHOTOREALISTIC');
  const [aiCulture, setAiCulture] = useState<'ANGOLA_AFRICA' | 'CPLP' | 'GLOBAL'>('ANGOLA_AFRICA');
  const [isGeneratingAiCover, setIsGeneratingAiCover] = useState(false);
  const [isIllustratingBook, setIsIllustratingBook] = useState(false);
  const [aiCoverFeedback, setAiCoverFeedback] = useState<string | null>(null);
  const [photoCategory, setPhotoCategory] = useState<'SUGGESTED' | 'ALL' | EditorialMediaCategory>('ALL');
  const [customImageUrl, setCustomImageUrl] = useState('');

  function updateCover(patch: Partial<EditorialDocumentV2['cover']>) {
    onUpdateDoc((prev) => ({
      ...prev,
      cover: { ...prev.cover, ...patch },
      updatedAt: new Date().toISOString(),
    }));
  }

  function applyCoverImage(url: string, sourceLabel?: string) {
    const clean = url.trim();
    if (!clean) return;
    onUpdateDoc((prev) => ({
      ...prev,
      cover: {
        ...prev.cover,
        imageUrl: clean,
        // Never leave the cover on MINIMAL_TYPOGRAPHIC when the user explicitly chooses/uploads a photo
        layout: prev.cover.layout === 'MINIMAL_TYPOGRAPHIC' ? 'EDITORIAL_SPLIT' : prev.cover.layout,
      },
      updatedAt: new Date().toISOString(),
    }));
    setAiCoverFeedback(`✅ Imagem fixada na capa${sourceLabel ? ` (${sourceLabel})` : ''}!`);
  }

  async function handleGenerateAiCover() {
    setIsGeneratingAiCover(true);
    setAiCoverFeedback(null);
    try {
      const res = await fetch('/api/v1/ai-studio/generate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: doc.cover.title || doc.title || 'E-book Profissional',
          context: `${doc.cover.subtitle || ''} ${doc.topic || ''}`.trim(),
          purpose: 'EBOOK_COVER',
          style: aiImageStyle,
          culture: aiCulture,
          aspectRatio: '3:4',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao gerar capa realista com IA.');
      updateCover({
        imageUrl: data.imageUrl,
        layout: doc.cover.layout === 'MINIMAL_TYPOGRAPHIC' ? 'EDITORIAL_SPLIT' : doc.cover.layout,
      });
      setAiCoverFeedback(`✅ Capa realista gerada via ${data.providerUsed} (${data.modelUsed}).`);
    } catch (err) {
      setAiCoverFeedback(`⚠️ ${err instanceof Error ? err.message : 'Erro ao gerar capa IA.'}`);
    } finally {
      setIsGeneratingAiCover(false);
    }
  }

  async function handleAutoIllustrateWholeBook() {
    const activeSections = doc.sections.filter((s) => s.enabled);
    if (activeSections.length === 0) {
      setAiCoverFeedback('⚠️ O e-book precisa de ter pelo menos 1 capítulo ativo.');
      return;
    }

    setIsIllustratingBook(true);
    const totalTasks = 1 + activeSections.length;
    let completed = 0;
    let succeeded = 0;

    try {
      // 1. Cover first
      setAiCoverFeedback(`🎨 A ilustrar Capa (1/${totalTasks})...`);
      const coverRes = await fetch('/api/v1/ai-studio/generate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: doc.cover.title || doc.title,
          context: `${doc.cover.subtitle || ''} ${doc.topic || ''}`.trim(),
          purpose: 'EBOOK_COVER',
          style: aiImageStyle,
          culture: aiCulture,
          aspectRatio: '3:4',
        }),
      });
      completed += 1;
      if (coverRes.ok) {
        const coverData = await coverRes.json();
        if (coverData.imageUrl) {
          succeeded += 1;
          updateCover({
            imageUrl: coverData.imageUrl,
            layout: doc.cover.layout === 'MINIMAL_TYPOGRAPHIC' ? 'EDITORIAL_SPLIT' : doc.cover.layout,
          });
        }
      }

      // 2. Each active chapter with cohesive style & culture
      for (let i = 0; i < activeSections.length; i += 1) {
        const sec = activeSections[i];
        if (!sec) continue;
        setAiCoverFeedback(`🎨 A ilustrar "${sec.title}" (${completed + 1}/${totalTasks})...`);
        const chRes = await fetch('/api/v1/ai-studio/generate-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            subject: sec.title,
            context: `Capítulo ${i + 1} do e-book "${doc.title}". Tema: ${doc.topic || ''}`,
            purpose: 'EBOOK_CHAPTER',
            style: aiImageStyle,
            culture: aiCulture,
            aspectRatio: '16:9',
          }),
        });
        completed += 1;
        if (chRes.ok) {
          const chData = await chRes.json();
          if (chData.imageUrl) {
            succeeded += 1;
            const newUrl: string = chData.imageUrl;
            onUpdateDoc((prev) => ({
              ...prev,
              sections: prev.sections.map((s) => {
                if (s.id !== sec.id) return s;
                const existingIdx = s.blocks.findIndex((b) => b.type === 'image');
                if (existingIdx >= 0) {
                  return {
                    ...s,
                    blocks: s.blocks.map((b, idx) =>
                      idx === existingIdx && b.type === 'image' ? { ...b, url: newUrl } : b
                    ),
                  };
                }
                return {
                  ...s,
                  blocks: [
                    {
                      id: `ai_img_${Date.now()}_${i}`,
                      type: 'image',
                      url: newUrl,
                      caption: sec.title,
                      layout: 'wide',
                    },
                    ...s.blocks,
                  ],
                };
              }),
              updatedAt: new Date().toISOString(),
            }));
          }
        }
      }

      setAiCoverFeedback(
        succeeded > 0
          ? `✅ Livro ilustrado com sucesso! ${succeeded}/${totalTasks} imagens realistas aplicadas na Capa e Capítulos.`
          : '⚠️ Não foi possível gerar imagens neste momento. Tente novamente em instantes.'
      );
    } catch (err) {
      setAiCoverFeedback(`⚠️ ${err instanceof Error ? err.message : 'Erro ao ilustrar livro.'}`);
    } finally {
      setIsIllustratingBook(false);
    }
  }

  function handleCoverImageUpload(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawDataUrl) return;
      // Normalize uploaded image (including WebP/AVIF/huge photos) to crisp JPEG so preview AND PDF export always work
      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 1400;
          const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            const normalizedJpeg = canvas.toDataURL('image/jpeg', 0.9);
            applyCoverImage(normalizedJpeg, file.name);
            return;
          }
        } catch {
          // fallback to raw data URL below
        }
        applyCoverImage(rawDataUrl, file.name);
      };
      img.onerror = () => {
        applyCoverImage(rawDataUrl, file.name);
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  }

  const gallery = getTopicPhotoAlternatives(`${doc.title} ${doc.topic}`);

  return (
    <div className={`p-5 rounded-2xl border grid grid-cols-1 lg:grid-cols-12 gap-6 items-start ${cardClass}`}>
      {/* Left: Live Commercial Cover Preview (2:3 Book Aspect) */}
      <div className="lg:col-span-5 flex flex-col items-center gap-3">
        <div
          className="w-full max-w-[320px] aspect-[2/3] rounded-2xl overflow-hidden shadow-2xl relative flex flex-col justify-between p-7 transition-all"
          style={{ backgroundColor: bg, color: textCol }}
        >
          {doc.cover.imageUrl && doc.cover.layout !== 'MINIMAL_TYPOGRAPHIC' && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={doc.cover.imageUrl}
                alt={doc.cover.title}
                className={
                  doc.cover.layout === 'EDITORIAL_SPLIT'
                    ? 'absolute top-0 inset-x-0 w-full h-[46%] object-cover'
                    : doc.cover.layout === 'FULL_BLEED_OVERLAY'
                    ? 'absolute inset-0 w-full h-full object-cover opacity-85'
                    : 'absolute inset-0 w-full h-full object-cover opacity-55'
                }
              />
              {doc.cover.layout !== 'EDITORIAL_SPLIT' && (
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-black/25 pointer-events-none" />
              )}
            </>
          )}

          {doc.cover.showGeometricAccent &&
            (doc.cover.layout === 'LUXURY_MONOGRAM' || doc.cover.layout === 'MAGAZINE_FRAME') && (
              <div
                className="absolute inset-3 rounded-xl pointer-events-none border-2"
                style={{ borderColor: accent }}
              />
            )}

          <div className="relative z-10 flex items-center justify-between">
            <span
              className="text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded bg-black/25 backdrop-blur-sm"
              style={{ color: accent }}
            >
              {doc.cover.badgeText || 'EDIÇÃO EDITORIAL'}
            </span>
          </div>

          <div
            className={`relative z-10 space-y-2.5 ${
              doc.cover.layout === 'EDITORIAL_SPLIT' ? 'mt-auto mb-6 pt-28' : 'my-auto'
            } ${doc.cover.alignment === 'center' ? 'text-center' : 'text-left'}`}
          >
            {doc.cover.showGeometricAccent && (
              <div
                className={`h-1 w-14 rounded-full ${doc.cover.alignment === 'center' ? 'mx-auto' : ''}`}
                style={{ backgroundColor: accent }}
              />
            )}
            <h4
              className="text-2xl leading-tight drop-shadow-sm"
              style={{
                fontFamily: titleFont,
                fontWeight: theme.typography.headingWeight,
              }}
            >
              {doc.cover.title || doc.title}
            </h4>
            {doc.cover.subtitle && (
              <p className="text-xs opacity-85 leading-relaxed line-clamp-3">
                {doc.cover.subtitle}
              </p>
            )}
          </div>

          <div className="relative z-10 border-t border-white/20 pt-3 flex items-center justify-between text-[10px]">
            <span className="font-bold">{doc.cover.authorName || doc.authorName}</span>
            <span className="opacity-70">{doc.cover.publisherLabel}</span>
          </div>
        </div>

        {/* Live Cover Image Status & Quick Actions */}
        <div className="w-full max-w-[320px] flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-[11px]">
          {doc.cover.imageUrl ? (
            <>
              <span className="font-bold text-emerald-700 dark:text-emerald-400 truncate">
                {doc.cover.layout === 'MINIMAL_TYPOGRAPHIC'
                  ? 'ℹ️ Layout Tipográfico oculta a foto'
                  : '✅ Imagem fixada na capa'}
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                {doc.cover.layout === 'MINIMAL_TYPOGRAPHIC' && (
                  <button
                    type="button"
                    onClick={() => updateCover({ layout: 'FULL_BLEED_OVERLAY' })}
                    className="px-2 py-0.5 rounded-lg bg-orange-600 text-white font-bold"
                  >
                    Mostrar Foto
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    updateCover({ imageUrl: undefined });
                    setAiCoverFeedback('Imagem removida da capa.');
                  }}
                  className="px-2 py-0.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-bold"
                >
                  Remover
                </button>
              </div>
            </>
          ) : (
            <span className="text-slate-500">Sem imagem fixada — escolha uma foto ou carregue do computador.</span>
          )}
        </div>
      </div>

      {/* Right: Cover Studio Controls */}
      <div className="lg:col-span-7 space-y-4 text-xs">
        <div>
          <h4 className="text-base font-black flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-orange-600" />
            Estúdio Independente de Capas
          </h4>
          <p className="text-[11px] text-slate-500">
            Personalize layout, fotografia, tipografia e cores mantendo total coerência com o interior do livro.
          </p>
        </div>

        <div>
          <label className="block font-bold text-slate-500 mb-1.5">Layout Comercial da Capa</label>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
            {COVER_LAYOUTS.map((ly) => (
              <button
                key={ly.id}
                type="button"
                onClick={() => updateCover({ layout: ly.id })}
                className={`px-2 py-2 rounded-xl border text-[11px] font-bold transition ${
                  doc.cover.layout === ly.id
                    ? 'border-orange-600 bg-orange-50 text-orange-700'
                    : 'border-slate-200 dark:border-slate-700 hover:border-slate-400'
                }`}
              >
                {ly.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-bold text-slate-500 mb-1">Título na Capa</label>
            <input
              type="text"
              value={doc.cover.title}
              onChange={(e) => updateCover({ title: e.target.value })}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-xs font-bold"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-500 mb-1">Selo / Coleção</label>
            <input
              type="text"
              value={doc.cover.badgeText}
              onChange={(e) => updateCover({ badgeText: e.target.value })}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-xs"
            />
          </div>
        </div>

        <div>
          <label className="block font-bold text-slate-500 mb-1">Subtítulo da Capa</label>
          <input
            type="text"
            value={doc.cover.subtitle}
            onChange={(e) => updateCover({ subtitle: e.target.value })}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-xs"
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="block font-bold text-slate-500 mb-1">Autor</label>
            <input
              type="text"
              value={doc.cover.authorName}
              onChange={(e) => updateCover({ authorName: e.target.value })}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-500 mb-1">Fundo</label>
            <input
              type="color"
              value={bg}
              onChange={(e) => updateCover({ backgroundColor: e.target.value })}
              className="w-full h-9 rounded-lg border cursor-pointer"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-500 mb-1">Destaque</label>
            <input
              type="color"
              value={accent}
              onChange={(e) => updateCover({ accentColor: e.target.value })}
              className="w-full h-9 rounded-lg border cursor-pointer"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-500 mb-1">Texto</label>
            <input
              type="color"
              value={textCol}
              onChange={(e) => updateCover({ textColor: e.target.value })}
              className="w-full h-9 rounded-lg border cursor-pointer"
            />
          </div>
        </div>

        <div className="p-3 rounded-xl border border-orange-500/30 bg-orange-50/50 dark:bg-orange-950/20 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={aiImageStyle}
              onChange={(e) => setAiImageStyle(e.target.value as 'PHOTOREALISTIC' | 'EDITORIAL' | 'MODERN_3D' | 'ILLUSTRATION')}
              className="px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold text-xs"
            >
              <option value="PHOTOREALISTIC">📷 Fotorrealista</option>
              <option value="EDITORIAL">✨ Editorial Luxo</option>
              <option value="MODERN_3D">🧊 3D Moderno</option>
              <option value="ILLUSTRATION">🎨 Ilustração</option>
            </select>
            <select
              value={aiCulture}
              onChange={(e) => setAiCulture(e.target.value as 'ANGOLA_AFRICA' | 'CPLP' | 'GLOBAL')}
              className="px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold text-xs"
            >
              <option value="ANGOLA_AFRICA">🇦🇴 Angola &amp; África</option>
              <option value="CPLP">🌍 CPLP (PT/BR)</option>
              <option value="GLOBAL">🌐 Global</option>
            </select>
            <button
              type="button"
              disabled={isGeneratingAiCover || isIllustratingBook}
              onClick={() => void handleGenerateAiCover()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 text-white font-black shadow-xs disabled:opacity-50 transition"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {isGeneratingAiCover ? 'A gerar capa...' : 'Gerar Capa Realista IA (2 cr.)'}
            </button>
            <button
              type="button"
              disabled={isGeneratingAiCover || isIllustratingBook}
              onClick={() => void handleAutoIllustrateWholeBook()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-black shadow-xs disabled:opacity-50 transition"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {isIllustratingBook
                ? 'A ilustrar livro inteiro...'
                : `Ilustrar Livro Completo (${1 + doc.sections.filter((s) => s.enabled).length} fotos)`}
            </button>
          </div>
          {aiCoverFeedback && (
            <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">{aiCoverFeedback}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer transition">
            <Upload className="w-3.5 h-3.5" /> Carregar Imagem Própria
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleCoverImageUpload(f);
                e.currentTarget.value = '';
              }}
            />
          </label>
          <div className="flex items-center gap-1 flex-1 min-w-[200px]">
            <input
              type="url"
              value={customImageUrl}
              onChange={(e) => setCustomImageUrl(e.target.value)}
              placeholder="Ou cole o link (URL) de uma imagem..."
              className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-1.5 text-[11px]"
            />
            <button
              type="button"
              onClick={() => {
                if (customImageUrl.trim()) {
                  applyCoverImage(customImageUrl.trim(), 'URL');
                  setCustomImageUrl('');
                }
              }}
              className="px-3 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-[11px] shrink-0"
            >
              Fixar
            </button>
          </div>
          <button
            type="button"
            onClick={() =>
              updateCover({ alignment: doc.cover.alignment === 'left' ? 'center' : 'left' })
            }
            className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 font-bold"
          >
            Alinhamento: {doc.cover.alignment === 'left' ? 'Esquerda' : 'Centrado'}
          </button>
          <label className="inline-flex items-center gap-1.5 font-bold">
            <input
              type="checkbox"
              checked={doc.cover.showGeometricAccent}
              onChange={(e) => updateCover({ showGeometricAccent: e.target.checked })}
            />
            Elementos Gráficos
          </label>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <label className="block font-bold text-slate-500">
              🖼️ Biblioteca de Fotografias Editoriais ({ALL_EDITORIAL_PHOTOS.length}+ fotos grátis)
            </label>
          </div>
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => setPhotoCategory('ALL')}
              className={`px-2 py-1 rounded-lg text-[10px] font-bold transition ${
                photoCategory === 'ALL'
                  ? 'bg-orange-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
              }`}
            >
              🌐 Todas ({ALL_EDITORIAL_PHOTOS.length})
            </button>
            <button
              type="button"
              onClick={() => setPhotoCategory('SUGGESTED')}
              className={`px-2 py-1 rounded-lg text-[10px] font-bold transition ${
                photoCategory === 'SUGGESTED'
                  ? 'bg-orange-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
              }`}
            >
              ✨ Sugeridas
            </button>
            {EDITORIAL_PHOTO_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setPhotoCategory(cat.id)}
                className={`px-2 py-1 rounded-lg text-[10px] font-bold transition ${
                  photoCategory === cat.id
                    ? 'bg-orange-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                }`}
              >
                {cat.emoji} {cat.label}
              </button>
            ))}
          </div>

          {(() => {
            const visiblePhotos =
              photoCategory === 'SUGGESTED'
                ? gallery
                : photoCategory === 'ALL'
                ? ALL_EDITORIAL_PHOTOS
                : EDITORIAL_PHOTO_CATEGORIES.find((c) => c.id === photoCategory)?.photos || gallery;

            return (
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5 max-h-56 overflow-y-auto pr-1 pt-1">
                {visiblePhotos.map((url, idx) => (
                  <button
                    key={`${photoCategory}-${idx}`}
                    type="button"
                    onClick={() => applyCoverImage(url, 'Galeria')}
                    className={`aspect-[4/3] rounded-lg overflow-hidden border-2 transition ${
                      doc.cover.imageUrl === url
                        ? 'border-orange-600 ring-2 ring-orange-500/40'
                        : 'border-slate-200 dark:border-slate-700 hover:border-orange-400'
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt="" loading="lazy" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
}
