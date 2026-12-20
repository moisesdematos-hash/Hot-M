'use client';

import React, { useState } from 'react';
import { Sparkles, Download } from 'lucide-react';

interface AiImageGeneratorBarProps {
  subject: string;
  context?: string;
  purpose: 'PRODUCT_COVER' | 'AD_CREATIVE' | 'EBOOK_COVER' | 'EBOOK_CHAPTER' | 'MOCKUP_3D' | 'SALES_BANNER';
  defaultAspectRatio?: '16:9' | '3:4' | '1:1' | '4:5';
  showAspectSelector?: boolean;
  buttonLabel?: string;
  onGenerated: (imageUrl: string, meta: { providerUsed: string; modelUsed: string }) => void;
  showInlinePreview?: boolean;
}

export default function AiImageGeneratorBar({
  subject,
  context,
  purpose,
  defaultAspectRatio = '16:9',
  showAspectSelector = false,
  buttonLabel = 'Gerar Capa Realista IA (2 cr.)',
  onGenerated,
  showInlinePreview = false,
}: AiImageGeneratorBarProps) {
  const [style, setStyle] = useState<'PHOTOREALISTIC' | 'EDITORIAL' | 'MODERN_3D' | 'ILLUSTRATION'>(
    'PHOTOREALISTIC'
  );
  const [culture, setCulture] = useState<'ANGOLA_AFRICA' | 'CPLP' | 'GLOBAL'>('ANGOLA_AFRICA');
  const [useMockup3d, setUseMockup3d] = useState(false);
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '3:4' | '1:1' | '4:5'>(defaultAspectRatio);
  const [isGenerating, setIsGenerating] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function handleGenerate() {
    const cleanSubject = subject.trim();
    if (cleanSubject.length < 2) {
      setFeedback('⚠️ Escreva primeiro o título ou nome do produto para a IA criar a imagem.');
      return;
    }

    setIsGenerating(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/v1/ai-studio/generate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: cleanSubject,
          context: context?.trim() || undefined,
          purpose: useMockup3d && purpose === 'PRODUCT_COVER' ? 'MOCKUP_3D' : purpose,
          style,
          culture,
          aspectRatio,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao gerar imagem realista IA.');

      setPreviewUrl(data.imageUrl);
      onGenerated(data.imageUrl, {
        providerUsed: data.providerUsed || 'AI',
        modelUsed: data.modelUsed || 'image',
      });
      setFeedback(`✅ Imagem realista gerada via ${data.providerUsed} (${data.modelUsed}).`);
    } catch (err) {
      setFeedback(`⚠️ ${err instanceof Error ? err.message : 'Erro ao gerar imagem IA.'}`);
    } finally {
      setIsGenerating(false);
    }
  }

  return (
    <div className="p-3 rounded-xl border border-orange-500/30 bg-orange-50/40 dark:bg-orange-950/20 space-y-2.5 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={style}
          onChange={(e) =>
            setStyle(e.target.value as 'PHOTOREALISTIC' | 'EDITORIAL' | 'MODERN_3D' | 'ILLUSTRATION')
          }
          className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold text-xs"
        >
          <option value="PHOTOREALISTIC">📷 Fotorrealista</option>
          <option value="EDITORIAL">✨ Editorial Luxo</option>
          <option value="MODERN_3D">🧊 3D Moderno</option>
          <option value="ILLUSTRATION">🎨 Ilustração</option>
        </select>

        <select
          value={culture}
          onChange={(e) => setCulture(e.target.value as 'ANGOLA_AFRICA' | 'CPLP' | 'GLOBAL')}
          className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold text-xs"
        >
          <option value="ANGOLA_AFRICA">🇦🇴 Angola &amp; África</option>
          <option value="CPLP">🌍 CPLP (PT/BR)</option>
          <option value="GLOBAL">🌐 Global</option>
        </select>

        {purpose === 'PRODUCT_COVER' && (
          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={useMockup3d}
              onChange={(e) => setUseMockup3d(e.target.checked)}
            />
            📦 Mockup 3D
          </label>
        )}

        {showAspectSelector && (
          <select
            value={aspectRatio}
            onChange={(e) => setAspectRatio(e.target.value as '16:9' | '3:4' | '1:1' | '4:5')}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold text-xs"
          >
            <option value="1:1">1:1 Feed (Instagram/WhatsApp)</option>
            <option value="4:5">4:5 Retrato Ads</option>
            <option value="16:9">16:9 Banner / YouTube</option>
            <option value="3:4">3:4 Capa Vertical</option>
          </select>
        )}

        <button
          type="button"
          disabled={isGenerating}
          onClick={() => void handleGenerate()}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 text-white font-black shadow-xs disabled:opacity-50 transition"
        >
          <Sparkles className="w-3.5 h-3.5" />
          {isGenerating ? 'A gerar imagem realista...' : buttonLabel}
        </button>
      </div>

      {feedback && (
        <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">{feedback}</p>
      )}

      {showInlinePreview && previewUrl && (
        <div className="space-y-2 pt-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={previewUrl}
            alt={subject}
            className="w-full max-w-sm rounded-xl border border-slate-200 dark:border-slate-700 shadow-md object-cover"
          />
          <a
            href={previewUrl}
            download={`hotm-criativo-${Date.now()}.png`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold text-[11px] hover:bg-slate-800 transition"
          >
            <Download className="w-3.5 h-3.5" /> Descarregar Criativo
          </a>
        </div>
      )}
    </div>
  );
}
