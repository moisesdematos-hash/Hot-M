'use client';

import React, { useEffect, useState, useCallback, use } from 'react';
import Link from 'next/link';

export default function ProductSalesPageBuilder({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: productId } = use(params);
  const [productTitle, setProductTitle] = useState('');
  const [productSlug, setProductSlug] = useState('');

  const [headline, setHeadline] = useState('');
  const [subheadline, setSubheadline] = useState('');
  const [vslVideoUrl, setVslVideoUrl] = useState('');
  const [ctaText, setCtaText] = useState('Garantir Meu Acesso Agora (Multicaixa)');
  const [accentColor, setAccentColor] = useState('#ea580c');
  const [guaranteeDays, setGuaranteeDays] = useState(7);
  const [benefitsText, setBenefitsText] = useState('');

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/v1/products/${productId}/sales-page`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao carregar página de vendas');

      setProductTitle(data.productTitle || '');
      setProductSlug(data.productSlug || '');
      const sp = data.salesPage;
      setHeadline(sp.headline || '');
      setSubheadline(sp.subheadline || '');
      setVslVideoUrl(sp.vslVideoUrl || '');
      setCtaText(sp.ctaText || 'Garantir Meu Acesso Agora (Multicaixa)');
      setAccentColor(sp.accentColor || '#ea580c');
      setGuaranteeDays(sp.guaranteeDays ?? 7);
      setBenefitsText((sp.benefits || []).join('\n'));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar dados');
    } finally {
      setIsLoading(false);
    }
  }, [productId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleGenerateAiCopy() {
    setIsGenerating(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/v1/products/${productId}/sales-page`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao gerar copy');

      setHeadline(data.copy.headline);
      setSubheadline(data.copy.subheadline);
      setCtaText(data.copy.ctaText);
      setBenefitsText((data.copy.benefits || []).join('\n'));
      setSuccess('✨ Copy de alta conversão gerada com IA! Revise e clique em Salvar.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar copy');
    } finally {
      setIsGenerating(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setIsSaving(true);
    setError(null);
    setSuccess(null);

    try {
      const benefits = benefitsText
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.length >= 2);

      const res = await fetch(`/api/v1/products/${productId}/sales-page`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          headline,
          subheadline,
          vslVideoUrl: vslVideoUrl.trim() || '',
          ctaText,
          accentColor,
          guaranteeDays: Number(guaranteeDays),
          benefits,
          isPublished: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao salvar página de vendas');

      setSuccess('✅ Página de vendas salva e publicada!');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link href="/dashboard/products" className="text-xs text-orange-600 hover:underline">
            &larr; Voltar aos Produtos
          </Link>
          <h1 className="text-2xl font-black mt-1">🌐 Construtor de Página de Vendas</h1>
          <p className="text-sm text-slate-500">
            Produto: <strong>{productTitle || productId}</strong>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleGenerateAiCopy}
            disabled={isGenerating}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition disabled:opacity-50"
          >
            {isGenerating ? '✨ Escrevendo...' : '✨ Escrever Copy com IA'}
          </button>
          {productSlug && (
            <Link
              href={`/p/${productSlug}`}
              target="_blank"
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              🔗 Abrir Página Pública
            </Link>
          )}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 text-red-700 text-sm">
          ⚠️ {error}
        </div>
      )}
      {success && (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 text-emerald-700 text-sm">
          {success}
        </div>
      )}

      {isLoading ? (
        <p className="text-sm text-slate-500">Carregando editor...</p>
      ) : (
        <form
          onSubmit={handleSave}
          className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4"
        >
          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">Promessa Principal (Headline) *</label>
            <input
              type="text"
              required
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm font-semibold"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">Subtítulo Persuasivo</label>
            <textarea
              rows={2}
              value={subheadline}
              onChange={(e) => setSubheadline(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">
              URL do Vídeo de Vendas / VSL (YouTube, Vimeo ou MP4 — Opcional)
            </label>
            <input
              type="url"
              value={vslVideoUrl}
              onChange={(e) => setVslVideoUrl(e.target.value)}
              placeholder="https://youtube.com/watch?v=... ou link do vídeo com Avatar IA"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">
              Benefícios (um por linha)
            </label>
            <textarea
              rows={5}
              value={benefitsText}
              onChange={(e) => setBenefitsText(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Texto do Botão (CTA)</label>
              <input
                type="text"
                value={ctaText}
                onChange={(e) => setCtaText(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Cor de Destaque</label>
              <input
                type="color"
                value={accentColor}
                onChange={(e) => setAccentColor(e.target.value)}
                className="w-full h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent p-1"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Garantia (Dias)</label>
              <input
                type="number"
                min={0}
                max={90}
                value={guaranteeDays}
                onChange={(e) => setGuaranteeDays(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="px-6 py-3 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-bold transition disabled:opacity-50"
          >
            {isSaving ? 'Salvando...' : '💾 Salvar & Publicar Página de Vendas'}
          </button>
        </form>
      )}
    </div>
  );
}
