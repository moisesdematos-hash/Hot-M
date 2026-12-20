'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import FileDropzone from '@/components/storage/FileDropzone';
import AiImageGeneratorBar from '@/components/ai-studio/AiImageGeneratorBar';
import BrandDnaKitPanel from '@/components/ai-studio/BrandDnaKitPanel';
import { ProductReadinessPanel } from '@/components/products/ProductReadinessPanel';
import { NetProfitCalculator } from '@/components/products/NetProfitCalculator';

interface ProductData {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  product_type: 'DIGITAL_DOWNLOAD' | 'COURSE';
  status: 'DRAFT' | 'UNDER_REVIEW' | 'PUBLISHED' | 'SUSPENDED' | 'ARCHIVED';
  cover_image_url: string | null;
  asset_file_url: string | null;
}

interface OfferPrice {
  id: string;
  currency: 'AOA' | 'USD' | 'EUR';
  amount_minor: number;
  is_active: boolean;
}

interface OfferItem {
  id: string;
  name: string;
  is_default: boolean;
  is_active: boolean;
  prices: OfferPrice[];
}

export default function EditProductPage() {
  const params = useParams();
  const router = useRouter();
  const productId = String(params?.id || '');

  const [product, setProduct] = useState<ProductData | null>(null);
  const [offers, setOffers] = useState<OfferItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Edit form fields
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const descriptionInputRef = useRef<HTMLTextAreaElement | null>(null);
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [assetFileUrl, setAssetFileUrl] = useState('');

  // New Offer form fields
  const [offerName, setOfferName] = useState('Oferta Padrão');
  const [priceAOA, setPriceAOA] = useState('25000');
  const [priceUSD, setPriceUSD] = useState('29');
  const [priceEUR, setPriceEUR] = useState('27');
  const [isDefaultOffer, setIsDefaultOffer] = useState(true);

  const [isSaving, setIsSaving] = useState(false);
  const [isImprovingCopy, setIsImprovingCopy] = useState(false);
  const [isCreatingOffer, setIsCreatingOffer] = useState(false);
  const [isChangingStatus, setIsChangingStatus] = useState(false);
  const [activeEditTab, setActiveEditTab] = useState<'BASIC' | 'PRICING' | 'BRAND'>('BASIC');
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [prodRes, offRes] = await Promise.all([
        fetch(`/api/v1/products/${productId}`),
        fetch(`/api/v1/pricing/offers?productId=${encodeURIComponent(productId)}`),
      ]);
      const prodData = await prodRes.json();
      const offData = await offRes.json();

      if (!prodRes.ok || !prodData.product) {
        throw new Error(prodData.error || 'Produto não encontrado');
      }

      const p: ProductData = prodData.product;
      setProduct(p);
      setTitle(p.title || '');
      setDescription(p.description || '');
      setCoverImageUrl(p.cover_image_url || '');
      setAssetFileUrl(p.asset_file_url || '');

      if (offRes.ok) {
        setOffers(offData.offers || []);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar dados do produto');
    } finally {
      setIsLoading(false);
    }
  }, [productId]);

  useEffect(() => {
    if (productId) void loadAll();
  }, [productId, loadAll]);

  async function handleImproveCopyWithAi() {
    if (!title.trim()) {
      setError('Escreva pelo menos um título inicial para a IA melhorar.');
      return;
    }
    setIsImprovingCopy(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch('/api/v1/ai-studio/improve-copy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          productType: product?.product_type || 'DIGITAL_DOWNLOAD',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Não foi possível melhorar a copy agora.');
      if (data.title) setTitle(data.title);
      if (data.description) setDescription(data.description);
      setSuccess('✨ Título e descrição melhorados com IA! Revise abaixo e clique em 🚀 Publicar ou 💾 Salvar.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao melhorar copy com IA.');
    } finally {
      setIsImprovingCopy(false);
    }
  }

  async function handleSaveDetails(e: React.FormEvent) {
    e.preventDefault();
    setIsSaving(true);
    setError(null);
    setSuccess(null);

    try {
      const res = await fetch(`/api/v1/products/${productId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          coverImageUrl: coverImageUrl.trim(),
          assetFileUrl: assetFileUrl.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao salvar alterações');

      setProduct(data.product);
      setSuccess('✅ Rascunho / alterações salvas! A abrir Meus Produtos...');
      router.push('/dashboard/products');
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar produto');
    } finally {
      setIsSaving(false);
    }
  }

  async function handleSaveAndPublish() {
    setIsSaving(true);
    setIsChangingStatus(true);
    setError(null);
    setSuccess(null);

    try {
      const saveRes = await fetch(`/api/v1/products/${productId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          coverImageUrl: coverImageUrl.trim(),
          assetFileUrl: assetFileUrl.trim(),
        }),
      });
      const saveData = await saveRes.json();
      if (!saveRes.ok) throw new Error(saveData.error || 'Falha ao salvar alterações');
      setProduct(saveData.product);

      // Se o produto ainda não tem oferta salva mas o utilizador preencheu preço AOA, regista a oferta automaticamente!
      if (offers.length === 0 && priceAOA.trim() !== '') {
        const aoaMinor = Math.round(Number(priceAOA.replace(',', '.')) * 100);
        if (Number.isFinite(aoaMinor) && aoaMinor >= 0) {
          const pricesToCreate: Array<{ currency: 'AOA' | 'USD' | 'EUR'; amountMinor: number }> = [
            { currency: 'AOA', amountMinor: aoaMinor },
          ];
          const usdMinor = Math.round(Number(priceUSD) * 100);
          const eurMinor = Math.round(Number(priceEUR) * 100);
          if (Number.isFinite(usdMinor) && usdMinor > 0) pricesToCreate.push({ currency: 'USD', amountMinor: usdMinor });
          if (Number.isFinite(eurMinor) && eurMinor > 0) pricesToCreate.push({ currency: 'EUR', amountMinor: eurMinor });

          const offerRes = await fetch('/api/v1/pricing/offers', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              productId,
              name: aoaMinor === 0 ? 'Acesso Gratuito' : offerName.trim() || 'Oferta Principal',
              isDefault: true,
              prices: pricesToCreate,
            }),
          });
          if (!offerRes.ok) {
            const offerErr = await offerRes.json().catch(() => ({}));
            throw new Error(offerErr.error || 'Falha ao registar o preço em AOA antes de publicar.');
          }
        }
      }

      if (saveData.product?.status !== 'PUBLISHED') {
        const pubRes = await fetch(`/api/v1/products/${productId}/status`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'PUBLISHED' }),
        });
        const pubData = await pubRes.json();
        if (!pubRes.ok) {
          throw new Error(
            pubData.error ||
              'Alterações salvas, mas não foi possível publicar (verifique preço e entrega).'
          );
        }
        setProduct((prev) => (prev ? { ...prev, status: 'PUBLISHED' } : prev));
        setSuccess('🚀 Produto salvo e publicado! A abrir no Hotplace...');
      } else {
        setSuccess('🚀 Publicação actualizada! A abrir no Hotplace...');
      }
      router.push('/marketplace');
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao publicar produto');
      if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setIsSaving(false);
      setIsChangingStatus(false);
    }
  }

  async function handleCreateOffer(e: React.FormEvent) {
    e.preventDefault();
    setIsCreatingOffer(true);
    setError(null);
    setSuccess(null);

    try {
      const prices: Array<{ currency: 'AOA' | 'USD' | 'EUR'; amountMinor: number }> = [];
      const aoaVal = Math.round(Number(priceAOA.replace(',', '.')) * 100);
      const usdVal = Math.round(Number(priceUSD) * 100);
      const eurVal = Math.round(Number(priceEUR) * 100);

      if (priceAOA.trim() !== '' && Number.isFinite(aoaVal) && aoaVal >= 0) {
        prices.push({ currency: 'AOA', amountMinor: aoaVal });
      }
      if (Number.isFinite(usdVal) && usdVal > 0) prices.push({ currency: 'USD', amountMinor: usdVal });
      if (Number.isFinite(eurVal) && eurVal > 0) prices.push({ currency: 'EUR', amountMinor: eurVal });

      if (prices.length === 0) {
        throw new Error('Informe um preço válido em Kwanzas (0 para gratuito ou maior que zero).');
      }

      const res = await fetch('/api/v1/pricing/offers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId,
          name: offerName.trim() || 'Oferta Padrão',
          isDefault: isDefaultOffer,
          prices,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao criar oferta');

      setSuccess('💰 Oferta e preços cadastrados com sucesso!');
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao criar oferta');
    } finally {
      setIsCreatingOffer(false);
    }
  }

  async function handleTransitionStatus(
    nextStatus: 'PUBLISHED' | 'UNDER_REVIEW' | 'SUSPENDED' | 'ARCHIVED' | 'DRAFT'
  ) {
    const label =
      nextStatus === 'PUBLISHED'
        ? 'PUBLICAR este produto no Marketplace'
        : nextStatus === 'UNDER_REVIEW'
        ? 'ENVIAR este produto para revisão'
        : nextStatus === 'SUSPENDED'
        ? 'REMOVER este produto da loja pública (pausar vendas, reversível)'
        : nextStatus === 'ARCHIVED'
        ? 'ARQUIVAR definitivamente este produto'
        : 'voltar para RASCUNHO';

    if (!confirm(`Confirmar: deseja ${label}?`)) return;

    setIsChangingStatus(true);
    setError(null);
    setSuccess(null);

    try {
      const res = await fetch(`/api/v1/products/${productId}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao alterar estado do produto');

      setProduct(data.product);
      setSuccess(
        nextStatus === 'SUSPENDED'
          ? '📦 Produto removido da loja pública! Pode republicá-lo quando quiser.'
          : `🚀 Estado do produto atualizado para ${nextStatus}!`
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao alterar estado');
    } finally {
      setIsChangingStatus(false);
    }
  }

  async function handleDeleteProduct() {
    if (
      !confirm(
        `Tem a certeza que deseja APAGAR DEFINITIVAMENTE "${product?.title || 'este produto'}"?\n\nEsta ação não pode ser desfeita.`
      )
    ) {
      return;
    }

    setIsDeleting(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/v1/products/${productId}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Não foi possível apagar o produto');

      router.push('/dashboard/products');
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao apagar produto');
      setIsDeleting(false);
    }
  }

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto p-8 text-center text-sm text-slate-500">
        Carregando configurações do produto...
      </div>
    );
  }

  if (!product) {
    return (
      <div className="max-w-5xl mx-auto p-8 space-y-4">
        <div className="p-4 rounded-xl bg-red-50 text-red-700 text-sm">
          {error || 'Produto não encontrado.'}
        </div>
        <Link href="/dashboard/products" className="text-sm font-bold text-orange-600 hover:underline">
          &larr; Voltar para Meus Produtos
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 lg:p-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <Link href="/dashboard/products" className="text-xs font-bold text-orange-600 hover:underline">
            &larr; Meus Produtos
          </Link>
          <h1 className="text-2xl sm:text-3xl font-black mt-1">✏️ Editar Produto, Preço &amp; Publicação</h1>
          <p className="text-xs text-slate-500 font-mono mt-0.5">
            slug: {product.slug} &bull; tipo: {product.product_type}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <span
            className={`px-3 py-1 rounded-full text-xs font-black ${
              product.status === 'PUBLISHED'
                ? 'bg-emerald-100 text-emerald-700'
                : product.status === 'UNDER_REVIEW'
                ? 'bg-amber-100 text-amber-700'
                : 'bg-slate-200 text-slate-700'
            }`}
          >
            Estado: {product.status}
          </span>
          <Link
            href={`/p/${product.slug}`}
            target="_blank"
            className="px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
          >
            🌐 Ver Página Pública
          </Link>
        </div>
      </div>

      {error && <div className="p-4 rounded-xl bg-red-50 text-red-700 text-sm">⚠️ {error}</div>}
      {success && <div className="p-4 rounded-xl bg-emerald-50 text-emerald-700 text-sm">{success}</div>}

      {/* Navegação Simplificada em 3 Abas */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-1.5 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        {[
          { id: 'BASIC' as const, label: '📝 1. Básico & Entrega' },
          { id: 'PRICING' as const, label: '💰 2. Preço & Publicação' },
          { id: 'BRAND' as const, label: '👑 3. Brand DNA & Ferramentas' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveEditTab(t.id)}
            className={`py-2.5 px-4 rounded-xl text-xs font-black transition ${
              activeEditTab === t.id
                ? 'bg-orange-600 text-white shadow-md'
                : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ABA 2: Preço & Publicação (Controlo + Checklist) */}
      {activeEditTab === 'PRICING' && (
      <>
      {/* Section 1: Publication Controls */}
      <div className="p-5 rounded-2xl border-2 border-orange-500/30 bg-orange-50/40 dark:bg-orange-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-black text-base">🚀 Controlo de Publicação no Marketplace</h2>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Para vender no HOT-M, defina pelo menos uma oferta de preço abaixo e altere o estado para <strong>PUBLISHED</strong>.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {product.status !== 'ARCHIVED' && (
            <button
              type="button"
              disabled={isSaving || isChangingStatus || isDeleting}
              onClick={handleSaveAndPublish}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-black shadow transition disabled:opacity-50"
            >
              {isChangingStatus
                ? '⏳ A publicar...'
                : product.status === 'PUBLISHED'
                ? '🚀 Publicar Alterações'
                : '🚀 Publicar Agora'}
            </button>
          )}
          {product.status === 'DRAFT' && (
            <button
              type="button"
              disabled={isChangingStatus || isDeleting}
              onClick={() => handleTransitionStatus('UNDER_REVIEW')}
              className="px-3.5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold transition disabled:opacity-50"
            >
              Enviar p/ Revisão
            </button>
          )}
          {product.status === 'PUBLISHED' && (
            <>
              <button
                type="button"
                disabled={isChangingStatus || isDeleting}
                onClick={() => handleTransitionStatus('SUSPENDED')}
                className="px-3.5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold transition disabled:opacity-50"
              >
                📦 Remover da Loja
              </button>
              <button
                type="button"
                disabled={isChangingStatus || isDeleting}
                onClick={() => handleTransitionStatus('ARCHIVED')}
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition disabled:opacity-50"
              >
                🗃️ Arquivar
              </button>
            </>
          )}
          <button
            type="button"
            disabled={isChangingStatus || isDeleting}
            onClick={handleDeleteProduct}
            className="px-3.5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow transition disabled:opacity-50"
          >
            {isDeleting ? 'Apagando...' : '🗑️ Apagar Produto'}
          </button>
        </div>
      </div>

      {/* Section 1.5: Checklist de Prontidão, Força da Oferta, Pré-visualização e Simulador */}
      {(() => {
        const aoaPriceObj = offers
          .flatMap((o) => o.prices || [])
          .find((pr) => pr.currency === 'AOA' && pr.is_active);
        const priceAoaLabel = aoaPriceObj
          ? `${(aoaPriceObj.amount_minor / 100).toLocaleString('pt-AO')} Kz`
          : 'Sem preço AOA';
        return (
          <ProductReadinessPanel
            productId={product.id}
            slug={product.slug}
            title={title}
            description={description}
            productType={product.product_type}
            coverImageUrl={coverImageUrl}
            assetFileUrl={assetFileUrl}
            offersCount={offers.length}
            hasAoaPrice={Boolean(aoaPriceObj)}
            priceAoaLabel={priceAoaLabel}
          />
        );
      })()}

      {/* Section 2: Edit Product Details */}
      </>
      )}

      {activeEditTab === 'BASIC' && (
      <form
        onSubmit={handleSaveDetails}
        className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5 shadow-sm"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-lg font-black">1. Informações Gerais, Capa &amp; Entrega</h2>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isImprovingCopy || !title.trim()}
              onClick={handleImproveCopyWithAi}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white text-xs font-black shadow transition disabled:opacity-50"
            >
              <span>✨</span>
              <span>{isImprovingCopy ? 'A melhorar com IA...' : 'Melhorar Título & Descrição com IA'}</span>
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black shadow transition disabled:opacity-50"
            >
              <span>💾</span>
              <span>{isSaving ? 'A salvar...' : 'Salvar'}</span>
            </button>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-1">
            <label className="block text-xs font-bold text-slate-500">Nome do Produto *</label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  titleInputRef.current?.focus();
                  titleInputRef.current?.select();
                }}
                className="px-2 py-0.5 rounded-lg bg-orange-50 dark:bg-orange-950/40 hover:bg-orange-100 text-orange-700 dark:text-orange-300 border border-orange-200 dark:border-orange-800 text-[11px] font-bold transition"
              >
                ✏️ Editar
              </button>
              {title && (
                <button
                  type="button"
                  onClick={() => {
                    setTitle('');
                    setDescription('');
                    setCoverImageUrl('');
                    setAssetFileUrl('');
                    titleInputRef.current?.focus();
                  }}
                  className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-rose-100 text-slate-600 dark:text-slate-300 hover:text-rose-600 text-[11px] font-bold transition"
                >
                  ✕ Limpar
                </button>
              )}
            </div>
          </div>
          <input
            ref={titleInputRef}
            type="text"
            required
            value={title}
            onChange={(e) => {
              const val = e.target.value;
              setTitle(val);
              if (val.trim() === '') {
                setDescription('');
                setCoverImageUrl('');
                setAssetFileUrl('');
              }
            }}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
          />
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-1">
            <label className="block text-xs font-bold text-slate-500">Descrição Completa</label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  descriptionInputRef.current?.focus();
                  descriptionInputRef.current?.select();
                }}
                className="px-2 py-0.5 rounded-lg bg-orange-50 dark:bg-orange-950/40 hover:bg-orange-100 text-orange-700 dark:text-orange-300 border border-orange-200 dark:border-orange-800 text-[11px] font-bold transition"
              >
                ✏️ Editar
              </button>
              {description && (
                <button
                  type="button"
                  onClick={() => {
                    setDescription('');
                    descriptionInputRef.current?.focus();
                  }}
                  className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-rose-100 text-slate-600 dark:text-slate-300 hover:text-rose-600 text-[11px] font-bold transition"
                >
                  ✕ Limpar
                </button>
              )}
            </div>
          </div>
          <textarea
            ref={descriptionInputRef}
            rows={6}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-4 py-2.5 text-sm resize-y focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-500">
              Capa (Imagem ou Vídeo Curto Automático MP4/WebM no Hotplace)
            </label>
            <FileDropzone
              bucket="product_covers"
              accept="image/*,video/mp4,video/webm"
              label="Arraste imagem (JPG/PNG/WebP) ou vídeo curto (MP4/WebM)"
              helperText="Imagem até 5 MB • Vídeo curto até 20 MB (loop automático de 8s no Hotplace)"
              onUploaded={(res) => {
                if (res.publicUrl) setCoverImageUrl(res.publicUrl);
              }}
            />
            <AiImageGeneratorBar
              subject={title}
              context={description}
              purpose="PRODUCT_COVER"
              defaultAspectRatio="16:9"
              buttonLabel="✨ Gerar Capa Profissional IA (2 cr.)"
              onGenerated={(url) => setCoverImageUrl(url)}
            />
            <input
              type="url"
              value={coverImageUrl}
              onChange={(e) => setCoverImageUrl(e.target.value)}
              placeholder="Ou cole a URL da imagem ou vídeo MP4/WebM..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2 text-xs"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-500">
              Arquivo de Entrega Digital (PDF / ZIP / Link)
            </label>
            <FileDropzone
              bucket="digital_assets"
              label="Arraste o ficheiro do produto (Bucket Privado)"
              helperText="Máximo 50 MB • Liberado via URL assinada pós-compra"
              onUploaded={(res) => {
                if (res.path) setAssetFileUrl(res.path);
              }}
            />
            <input
              type="text"
              value={assetFileUrl}
              onChange={(e) => setAssetFileUrl(e.target.value)}
              placeholder="Caminho no bucket privado ou link externo (Drive/Notion)"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2 text-xs font-mono"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={isSaving || isChangingStatus}
            className="px-6 py-3 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-bold shadow transition disabled:opacity-50"
          >
            {isSaving ? 'Salvando...' : '💾 Salvar Alterações do Produto'}
          </button>
          {product.status !== 'ARCHIVED' && (
            <button
              type="button"
              disabled={isSaving || isChangingStatus || isDeleting}
              onClick={handleSaveAndPublish}
              className="px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-sm font-black shadow transition disabled:opacity-50"
            >
              {isChangingStatus
                ? '⏳ A publicar...'
                : product.status === 'PUBLISHED'
                ? '🚀 Publicar Alterações'
                : '🚀 Publicar'}
            </button>
          )}
        </div>
      </form>
      )}

      {/* Section 3: Pricing & Offers (Aba 2) */}
      {activeEditTab === 'PRICING' && (
      <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5 shadow-sm">
        <div>
          <h2 className="text-lg font-black">2. Preços &amp; Ofertas (AOA / USD / EUR)</h2>
          <p className="text-xs text-slate-500">
            Cadastre o preço principal em Kwanzas (AOA) e opcionalmente em USD e EUR para vendas internacionais.
          </p>
        </div>

        {offers.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {offers.map((off) => (
              <div
                key={off.id}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm">{off.name}</span>
                  {off.is_default && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-black">
                      OFERTA PADRÃO
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  {(off.prices || []).map((pr) => (
                    <span
                      key={pr.id}
                      className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-black"
                    >
                      {(pr.amount_minor / 100).toLocaleString('pt-AO', { minimumFractionDigits: 2 })} {pr.currency}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleCreateOffer} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="lg:col-span-2">
            <label className="block text-xs font-bold text-slate-500 mb-1">Nome da Oferta</label>
            <input
              type="text"
              required
              value={offerName}
              onChange={(e) => setOfferName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">Preço em AOA (Kz)</label>
            <input
              type="number"
              min={0}
              step="100"
              value={priceAOA}
              onChange={(e) => setPriceAOA(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm font-bold"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">Preço em USD ($)</label>
            <input
              type="number"
              min={0}
              step="1"
              value={priceUSD}
              onChange={(e) => setPriceUSD(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm font-bold"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">Preço em EUR (€)</label>
            <input
              type="number"
              min={0}
              step="1"
              value={priceEUR}
              onChange={(e) => setPriceEUR(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm font-bold"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-5">
            <NetProfitCalculator priceAoa={Number(priceAOA) || 0} />
          </div>

          <div className="sm:col-span-2 lg:col-span-5 flex items-center justify-between flex-wrap gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                checked={isDefaultOffer}
                onChange={(e) => setIsDefaultOffer(e.target.checked)}
              />
              Definir como Oferta Padrão do Checkout
            </label>
            <button
              type="submit"
              disabled={isCreatingOffer}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow transition disabled:opacity-50"
            >
              {isCreatingOffer ? 'Cadastrando...' : '💰 + Adicionar Oferta & Preços'}
            </button>
          </div>
        </form>
      </div>
      )}

      {/* ABA 3: Brand DNA 360° & Ferramentas Avançadas */}
      {activeEditTab === 'BRAND' && (
        <div className="space-y-5">
          <BrandDnaKitPanel
            subject={title}
            context={description}
            productId={productId}
            onApplyProductCover={(url) => setCoverImageUrl(url)}
          />

          <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4 shadow-sm">
            <h2 className="text-base font-black">🛠️ Ferramentas Avançadas deste Produto</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 text-xs">
              <Link
                href={`/dashboard/products/${productId}/ai-studio`}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-orange-500 font-bold text-center transition"
              >
                ✨ Estúdio IA
              </Link>
              <Link
                href={`/dashboard/products/${productId}/ai-studio?tab=WHITEBOARD&preset=hotplace8s`}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-orange-500 font-bold text-center transition"
              >
                🎬 Vídeo Capa 8s
              </Link>
              <Link
                href={`/dashboard/products/${productId}/sales-page`}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-orange-500 font-bold text-center transition"
              >
                🌐 Página de Vendas
              </Link>
              {product.product_type === 'COURSE' && (
                <Link
                  href={`/dashboard/products/${productId}/course`}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-orange-500 font-bold text-center transition"
                >
                  🎬 Aulas (Netflix)
                </Link>
              )}
              <Link
                href={`/dashboard/products/${productId}/funnel`}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-orange-500 font-bold text-center transition"
              >
                🎯 Funil &amp; Order Bump
              </Link>
              <Link
                href={`/dashboard/products/${productId}/coupons`}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-orange-500 font-bold text-center transition"
              >
                🎟️ Cupons
              </Link>
              <Link
                href={`/dashboard/products/${productId}/checkout-customizer`}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-orange-500 font-bold text-center transition"
              >
                🎨 Checkout Customizer
              </Link>
              <Link
                href={`/dashboard/products/${productId}/licenses`}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-orange-500 font-bold text-center transition"
              >
                🔑 Licenças &amp; AI Cloud
              </Link>
              <Link
                href={`/dashboard/products/${productId}/subscriptions`}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-orange-500 font-bold text-center transition"
              >
                🔄 Assinaturas
              </Link>
              <Link
                href={`/dashboard/products/${productId}/pixels`}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-orange-500 font-bold text-center transition"
              >
                📊 Pixels
              </Link>
              <Link
                href={`/dashboard/products/${productId}/webhooks`}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-orange-500 font-bold text-center transition"
              >
                🔌 Webhooks
              </Link>
              <Link
                href={`/dashboard/products/${productId}/coproduction`}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-orange-500 font-bold text-center transition"
              >
                🤝 Co-produção
              </Link>
              <Link
                href={`/dashboard/products/${productId}/sponsor`}
                className="p-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/30 hover:border-amber-500 font-bold text-center transition"
              >
                🚀 Impulsionar 1.ª Pág.
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
