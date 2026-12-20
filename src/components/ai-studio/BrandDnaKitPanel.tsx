'use client';

import React, { useState } from 'react';
import { Crown, Download, CheckCircle2, Sparkles } from 'lucide-react';

interface BrandDnaAsset {
  key: 'mockup3d' | 'salesBanner' | 'ebookCover' | 'adFeed' | 'adStories';
  label: string;
  usageHint: string;
  aspectRatio: string;
  imageUrl: string;
  providerUsed: string;
  modelUsed: string;
}

interface BrandDnaKitPanelProps {
  subject: string;
  context?: string;
  productId?: string | null;
  onApplyProductCover?: (url: string) => void;
  onApplyEbookCover?: (url: string) => void;
}

export default function BrandDnaKitPanel({
  subject,
  context,
  productId,
  onApplyProductCover,
  onApplyEbookCover,
}: BrandDnaKitPanelProps) {
  const [style, setStyle] = useState<'PHOTOREALISTIC' | 'EDITORIAL' | 'MODERN_3D' | 'ILLUSTRATION'>(
    'PHOTOREALISTIC'
  );
  const [culture, setCulture] = useState<'ANGOLA_AFRICA' | 'CPLP' | 'GLOBAL'>('ANGOLA_AFRICA');
  const [isGenerating, setIsGenerating] = useState(false);
  const [dnaDirective, setDnaDirective] = useState<string | null>(null);
  const [assets, setAssets] = useState<BrandDnaAsset[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function handleGenerateBrandDna() {
    const cleanSubject = subject.trim();
    if (cleanSubject.length < 2) {
      setFeedback('⚠️ Escreva primeiro o nome do produto ou e-book antes de gerar o Brand DNA.');
      return;
    }

    setIsGenerating(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/v1/ai-studio/brand-dna', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: cleanSubject,
          context: context?.trim() || undefined,
          style,
          culture,
          productId: productId || null,
          autoApplyToProduct: Boolean(productId),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao gerar Kit Brand DNA 360°.');

      const list: BrandDnaAsset[] = Array.isArray(data.assets) ? data.assets : [];
      setAssets(list);
      setDnaDirective(data.brandDnaDirective || null);

      const mockup = list.find((a) => a.key === 'mockup3d') || list[0];
      const ebookCover = list.find((a) => a.key === 'ebookCover');

      if (mockup && onApplyProductCover) {
        onApplyProductCover(mockup.imageUrl);
      }
      if (ebookCover && onApplyEbookCover) {
        onApplyEbookCover(ebookCover.imageUrl);
      }

      setFeedback(
        `✅ Identidade Visual 360° gerada (${list.length} peças coordenadas)${
          data.appliedToProduct ? ' e Capa 3D aplicada automaticamente ao Produto!' : '!'
        }`
      );
    } catch (err) {
      setFeedback(`⚠️ ${err instanceof Error ? err.message : 'Erro ao gerar Brand DNA.'}`);
    } finally {
      setIsGenerating(false);
    }
  }

  return (
    <div className="p-5 rounded-2xl border-2 border-amber-500/40 bg-gradient-to-br from-amber-50/60 via-orange-50/40 to-white dark:from-amber-950/30 dark:via-slate-900 dark:to-slate-950 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-300">
            <Crown className="w-3 h-3" /> Exclusivo HOT-M • Brand DNA 360°
          </div>
          <h3 className="text-base font-black text-slate-900 dark:text-white">
            Kit Identidade Visual Completa em 1 Clique
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-2xl">
            Gera simultaneamente <strong>5 peças com a mesma paleta e direção de arte</strong>: Capa 3D Oficial, Banner da Página de Vendas, Capa Vertical do E-book, Criativo Instagram (1:1) e Criativo WhatsApp Status (4:5).
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5 text-xs">
        <select
          value={style}
          onChange={(e) =>
            setStyle(e.target.value as 'PHOTOREALISTIC' | 'EDITORIAL' | 'MODERN_3D' | 'ILLUSTRATION')
          }
          className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold"
        >
          <option value="PHOTOREALISTIC">📷 Fotorrealista</option>
          <option value="EDITORIAL">✨ Editorial Luxo</option>
          <option value="MODERN_3D">🧊 3D Moderno</option>
          <option value="ILLUSTRATION">🎨 Ilustração</option>
        </select>

        <select
          value={culture}
          onChange={(e) => setCulture(e.target.value as 'ANGOLA_AFRICA' | 'CPLP' | 'GLOBAL')}
          className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold"
        >
          <option value="ANGOLA_AFRICA">🇦🇴 Identidade Angola &amp; África</option>
          <option value="CPLP">🌍 Identidade CPLP (PT/BR)</option>
          <option value="GLOBAL">🌐 Identidade Global</option>
        </select>

        <button
          type="button"
          disabled={isGenerating}
          onClick={() => void handleGenerateBrandDna()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-600 via-orange-600 to-rose-600 hover:from-amber-500 hover:to-rose-500 text-white font-black shadow-md disabled:opacity-50 transition"
        >
          <Sparkles className="w-4 h-4" />
          {isGenerating
            ? 'A criar 5 peças coordenadas (~20s)...'
            : '👑 Gerar Identidade Visual 360° (10 cr.)'}
        </button>
      </div>

      {feedback && (
        <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200">
          {feedback}
        </div>
      )}

      {dnaDirective && (
        <div className="text-[11px] italic text-slate-600 dark:text-slate-400 bg-white/60 dark:bg-slate-900/60 p-2.5 rounded-xl border border-slate-200/70 dark:border-slate-800">
          <strong className="not-italic text-amber-700 dark:text-amber-400">Direção de Arte (Brand DNA):</strong>{' '}
          {dnaDirective}
        </div>
      )}

      {assets.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-1">
          {assets.map((asset) => (
            <div
              key={asset.key}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs flex flex-col justify-between"
            >
              <div className="relative bg-slate-100 dark:bg-slate-950">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={asset.imageUrl}
                  alt={asset.label}
                  className="w-full h-44 object-cover"
                />
                <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-black/70 text-white text-[10px] font-bold">
                  {asset.aspectRatio}
                </span>
              </div>
              <div className="p-3 space-y-2 text-xs">
                <div>
                  <div className="font-black text-slate-900 dark:text-white">{asset.label}</div>
                  <div className="text-[11px] text-slate-500">{asset.usageHint}</div>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <a
                    href={asset.imageUrl}
                    download={`hotm-${asset.key}-${Date.now()}.png`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 text-white font-bold text-[11px] hover:bg-slate-800 transition"
                  >
                    <Download className="w-3 h-3" /> Baixar
                  </a>
                  {onApplyProductCover && (
                    <button
                      type="button"
                      onClick={() => onApplyProductCover(asset.imageUrl)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold text-[11px] hover:bg-emerald-700 transition"
                    >
                      <CheckCircle2 className="w-3 h-3" /> Capa Produto
                    </button>
                  )}
                  {onApplyEbookCover && (
                    <button
                      type="button"
                      onClick={() => onApplyEbookCover(asset.imageUrl)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-600 text-white font-bold text-[11px] hover:bg-orange-700 transition"
                    >
                      <CheckCircle2 className="w-3 h-3" /> Capa E-book
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
