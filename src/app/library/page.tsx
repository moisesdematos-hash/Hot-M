'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { HotmSponsoredBanner } from '@/components/ads/HotmSponsoredBanner';

interface EntitlementItem {
  id: string;
  buyerId: string;
  productId: string;
  orderId: string;
  isActive: boolean;
  grantedAt: string;
  product: {
    id: string;
    title: string;
    slug: string;
    description: string | null;
    productType: 'DIGITAL_DOWNLOAD' | 'COURSE' | 'SAAS' | 'WEBSITE' | 'AI_AGENT' | 'SUBSCRIPTION';
    coverImageUrl: string | null;
    assetFileUrl?: string | null;
  };
}

interface StudentSubscription {
  id: string;
  status: string;
  current_period_end?: string | null;
  subscription_plans?: {
    name?: string;
    interval?: string;
    price_minor?: number;
    currency?: string;
    products?: { title?: string } | null;
  } | null;
}

interface BuyerLicenseItem {
  id: string;
  licenseKey: string;
  productId: string;
  productTitle?: string;
  planName: string;
  status: 'ACTIVE' | 'SUSPENDED' | 'REVOKED' | 'EXPIRED';
  activationCount: number;
  maxActivations: number;
  expiresAt: string | null;
}

export default function BuyerLibraryPage() {
  const [entitlements, setEntitlements] = useState<EntitlementItem[]>([]);
  const [subscriptions, setSubscriptions] = useState<StudentSubscription[]>([]);
  const [licenses, setLicenses] = useState<BuyerLicenseItem[]>([]);
  const [copiedLicenseKey, setCopiedLicenseKey] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [cancelingSubId, setCancelingSubId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'MOSAIC' | 'DETAILS'>('MOSAIC');

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('hotm_library_view_mode_v1');
      if (saved === 'MOSAIC' || saved === 'DETAILS') setViewMode(saved);
    } catch {
      // ignore
    }
  }, []);

  const changeViewMode = (mode: 'MOSAIC' | 'DETAILS') => {
    setViewMode(mode);
    try {
      window.localStorage.setItem('hotm_library_view_mode_v1', mode);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    async function loadLibrary() {
      try {
        const [entRes, subRes, licRes] = await Promise.all([
          fetch('/api/v1/entitlements'),
          fetch('/api/v1/subscriptions/me'),
          fetch('/api/v1/licenses/me'),
        ]);
        const data = await entRes.json();
        const subData = await subRes.json().catch(() => ({}));
        const licData = await licRes.json().catch(() => ({}));
        if (entRes.ok) {
          setEntitlements(data.entitlements || []);
        } else {
          setError(data.error || 'Erro ao carregar sua biblioteca');
        }
        if (subRes.ok) {
          setSubscriptions(subData.subscriptions || []);
        }
        if (licRes.ok) {
          setLicenses(licData.licenses || []);
        }
      } catch {
        setError('Falha de conexão com o servidor');
      } finally {
        setIsLoading(false);
      }
    }
    loadLibrary();
  }, []);

  async function handleCancelSubscription(subId: string) {
    if (!confirm('Deseja realmente cancelar a renovação desta assinatura?')) return;
    setCancelingSubId(subId);
    try {
      const res = await fetch(`/api/v1/subscriptions/me?id=${encodeURIComponent(subId)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setSubscriptions((prev) =>
          prev.map((s) => (s.id === subId ? { ...s, status: 'CANCELED' } : s))
        );
      }
    } finally {
      setCancelingSubId(null);
    }
  }

  async function handleDownload(entitlementId: string) {
    setDownloadingId(entitlementId);
    setError(null);
    try {
      const res = await fetch(`/api/v1/entitlements/${entitlementId}/download`, {
        method: 'POST',
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Erro ao gerar link de download');
      }

      // Open signed download link
      window.open(data.downloadUrl, '_blank');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Falha ao baixar arquivo';
      setError(message);
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Minha Biblioteca</h1>
          <p className="text-sm text-slate-500 mt-1">
            Seus infoprodutos e cursos adquiridos na plataforma HOT-M
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {entitlements.length > 0 && (
            <div
              role="group"
              aria-label="Modo de visualização da biblioteca"
              className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 p-1 gap-1"
            >
              <button
                type="button"
                onClick={() => changeViewMode('MOSAIC')}
                aria-pressed={viewMode === 'MOSAIC'}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                  viewMode === 'MOSAIC'
                    ? 'bg-orange-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                ⊞ Mosaico
              </button>
              <button
                type="button"
                onClick={() => changeViewMode('DETAILS')}
                aria-pressed={viewMode === 'DETAILS'}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                  viewMode === 'DETAILS'
                    ? 'bg-orange-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                ☰ Linhas em Detalhes
              </button>
            </div>
          )}
          <Link
            href="/"
            className="text-sm font-medium text-orange-600 hover:text-orange-700 transition"
          >
            Explorar mais produtos &rarr;
          </Link>
        </div>
      </div>

      {/* Banner Patrocinado Discreto (HOT-M Ads — apenas se houver campanha ativa para Biblioteca) */}
      <HotmSponsoredBanner placement="LIBRARY_BANNER" compact />

      {error && (
        <div className="p-4 rounded-lg bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 text-sm">
          {error}
        </div>
      )}

      {isLoading ? (
        <div className="text-center py-16 text-slate-500">Carregando seus acessos digitais...</div>
      ) : entitlements.length === 0 ? (
        <div className="text-center py-20 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-xl space-y-4">
          <div className="mx-auto w-12 h-12 rounded-full bg-orange-100 dark:bg-orange-950/50 flex items-center justify-center text-orange-600">
            📦
          </div>
          <div>
            <h3 className="font-semibold text-slate-900 dark:text-white">Sua biblioteca está vazia</h3>
            <p className="text-sm text-slate-500 mt-1">
              Você ainda não adquiriu nenhum produto digital ou seus pagamentos estão em processamento.
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 transition"
          >
            Ver catálogo de produtos
          </Link>
        </div>
      ) : viewMode === 'MOSAIC' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {entitlements.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm hover:shadow-md transition"
            >
              {/* Product Card Top */}
              <div>
                <div className="h-40 bg-gradient-to-tr from-slate-800 to-slate-900 flex items-center justify-center text-4xl text-white">
                  {item.product.productType === 'COURSE'
                    ? '🎓'
                    : item.product.productType === 'SAAS'
                    ? '💻'
                    : item.product.productType === 'AI_AGENT'
                    ? '🤖'
                    : item.product.productType === 'WEBSITE'
                    ? '🌐'
                    : item.product.productType === 'SUBSCRIPTION'
                    ? '🔁'
                    : '📄'}
                </div>

                <div className="p-5 space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300">
                      {item.product.productType === 'COURSE'
                        ? 'Curso Online'
                        : item.product.productType === 'SAAS'
                        ? 'SaaS / App'
                        : item.product.productType === 'AI_AGENT'
                        ? 'Agente IA'
                        : item.product.productType === 'WEBSITE'
                        ? 'Site / App'
                        : item.product.productType === 'SUBSCRIPTION'
                        ? 'Assinatura'
                        : 'Download Digital'}
                    </span>
                    <span className="text-xs text-slate-400">
                      Adquirido em {new Date(item.grantedAt).toLocaleDateString('pt-AO')}
                    </span>
                  </div>

                  <h3 className="font-bold text-lg text-slate-900 dark:text-white line-clamp-1">
                    {item.product.title}
                  </h3>

                  {item.product.description && (
                    <p className="text-xs text-slate-500 line-clamp-2">
                      {item.product.description}
                    </p>
                  )}

                  {(() => {
                    const prodLic = licenses.find((l) => l.productId === item.product.id);
                    if (!prodLic) return null;
                    return (
                      <div className="p-2.5 rounded-lg bg-slate-950 text-emerald-300 border border-emerald-800/60 space-y-1.5">
                        <div className="flex items-center justify-between text-[10px] font-bold uppercase text-emerald-400">
                          <span>🔑 Chave de Licença ({prodLic.status})</span>
                          <span>
                            {prodLic.expiresAt
                              ? `Até ${new Date(prodLic.expiresAt).toLocaleDateString('pt-AO')}`
                              : 'Vitalícia'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <code className="text-xs font-mono font-black tracking-wider truncate">
                            {prodLic.licenseKey}
                          </code>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(prodLic.licenseKey).catch(() => {});
                              setCopiedLicenseKey(prodLic.licenseKey);
                              setTimeout(() => setCopiedLicenseKey(null), 2000);
                            }}
                            className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold shrink-0"
                          >
                            {copiedLicenseKey === prodLic.licenseKey ? '✅ Copiada' : '📋 Copiar'}
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Product Card Action */}
              <div className="p-5 border-t border-slate-100 dark:border-slate-800">
                {item.product.productType === 'COURSE' ? (
                  <Link
                    href={`/library/courses/${item.product.id}`}
                    className="w-full inline-flex items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 transition"
                  >
                    ▶ Acessar Aulas
                  </Link>
                ) : (
                  <button
                    onClick={() => handleDownload(item.id)}
                    disabled={downloadingId === item.id}
                    className="w-full inline-flex items-center justify-center rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50 transition"
                  >
                    {downloadingId === item.id
                      ? 'A abrir acesso...'
                      : item.product.productType === 'SAAS' || item.product.productType === 'WEBSITE'
                      ? '🚀 Abrir SaaS / Acesso'
                      : '⬇ Baixar Arquivo'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden">
          {entitlements.map((item) => (
            <div
              key={item.id}
              className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition"
            >
              <div className="flex items-start gap-3.5 min-w-0 flex-1">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-slate-800 to-slate-900 flex items-center justify-center text-2xl text-white shrink-0">
                  {item.product.productType === 'COURSE' ? '🎓' : '📄'}
                </div>
                <div className="min-w-0 space-y-1 flex-1">
                  <div className="flex items-center flex-wrap gap-2">
                    <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                      {item.product.title}
                    </h3>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300">
                      {item.product.productType === 'COURSE' ? 'Curso Online' : 'Download Digital'}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      Adquirido em {new Date(item.grantedAt).toLocaleDateString('pt-AO')}
                    </span>
                  </div>
                  {item.product.description && (
                    <p className="text-xs text-slate-500 line-clamp-2">{item.product.description}</p>
                  )}
                </div>
              </div>

              <div className="shrink-0 flex items-center gap-2">
                {(() => {
                  const prodLic = licenses.find((l) => l.productId === item.product.id);
                  if (!prodLic) return null;
                  return (
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(prodLic.licenseKey).catch(() => {});
                        setCopiedLicenseKey(prodLic.licenseKey);
                        setTimeout(() => setCopiedLicenseKey(null), 2000);
                      }}
                      className="px-3 py-2 rounded-lg bg-slate-900 text-emerald-400 font-mono text-[11px] font-bold hover:bg-slate-800 transition"
                      title="Copiar Chave de Licença SaaS"
                    >
                      {copiedLicenseKey === prodLic.licenseKey ? '✅ Copiada!' : `🔑 ${prodLic.licenseKey}`}
                    </button>
                  );
                })()}
                {item.product.productType === 'COURSE' ? (
                  <Link
                    href={`/library/courses/${item.product.id}`}
                    className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-blue-600 text-xs font-bold text-white hover:bg-blue-700 transition"
                  >
                    ▶ Acessar Aulas
                  </Link>
                ) : (
                  <button
                    onClick={() => handleDownload(item.id)}
                    disabled={downloadingId === item.id}
                    className="px-4 py-2 rounded-lg bg-orange-600 text-xs font-bold text-white hover:bg-orange-700 disabled:opacity-50 transition"
                  >
                    {downloadingId === item.id
                      ? 'A abrir...'
                      : item.product.productType === 'SAAS' || item.product.productType === 'WEBSITE'
                      ? '🚀 Abrir SaaS'
                      : '⬇ Baixar Arquivo'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Minhas Assinaturas & SaaS */}
      <div className="pt-6 border-t border-slate-200 dark:border-slate-800 space-y-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">🔄 Minhas Assinaturas &amp; Planos SaaS</h2>
          <p className="text-xs text-slate-500">
            Gerencie suas assinaturas mensais/anuais de cursos, comunidades e softwares SaaS.
          </p>
        </div>

        {subscriptions.length === 0 ? (
          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 text-xs text-slate-500">
            Você não possui assinaturas recorrentes ativas no momento.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {subscriptions.map((sub) => (
              <div
                key={sub.id}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-3"
              >
                <div>
                  <span
                    className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-black mb-1 ${
                      sub.status === 'ACTIVE'
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {sub.status}
                  </span>
                  <div className="font-bold text-sm">
                    {sub.subscription_plans?.products?.title || sub.subscription_plans?.name || 'Assinatura HOT-M'}
                  </div>
                  <div className="text-xs text-slate-500">
                    {sub.subscription_plans?.price_minor
                      ? `${(sub.subscription_plans.price_minor / 100).toLocaleString('pt-AO')} ${sub.subscription_plans.currency || 'AOA'}`
                      : ''}{' '}
                    &bull; {sub.subscription_plans?.interval || 'MONTHLY'}
                  </div>
                </div>
                {sub.status === 'ACTIVE' && (
                  <button
                    type="button"
                    disabled={cancelingSubId === sub.id}
                    onClick={() => handleCancelSubscription(sub.id)}
                    className="px-3 py-1.5 rounded-lg border border-red-300 text-red-600 hover:bg-red-50 text-xs font-bold transition disabled:opacity-50"
                  >
                    {cancelingSubId === sub.id ? 'Cancelando...' : 'Cancelar'}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {licenses.length > 0 && (
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
          <div>
            <h2 className="text-lg font-black text-slate-900 dark:text-white">
              🔑 Minhas Chaves de Licença SaaS ({licenses.length})
            </h2>
            <p className="text-xs text-slate-500">
              Use estas chaves para activar os softwares, SaaS e aplicativos adquiridos na HOT-M.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {licenses.map((lic) => (
              <div
                key={lic.id}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5 shadow-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-sm text-slate-900 dark:text-white truncate">
                    {lic.productTitle || lic.planName}
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                      lic.status === 'ACTIVE'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300'
                        : 'bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-300'
                    }`}
                  >
                    {lic.status}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-950 text-emerald-300">
                  <code className="font-mono text-xs font-black tracking-wider truncate">
                    {lic.licenseKey}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(lic.licenseKey).catch(() => {});
                      setCopiedLicenseKey(lic.licenseKey);
                      setTimeout(() => setCopiedLicenseKey(null), 2000);
                    }}
                    className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold shrink-0"
                  >
                    {copiedLicenseKey === lic.licenseKey ? '✅ Copiada!' : '📋 Copiar'}
                  </button>
                </div>
                <div className="text-[11px] text-slate-500 flex items-center justify-between">
                  <span>{lic.planName}</span>
                  <span>
                    Activações: {lic.activationCount}/{lic.maxActivations} &bull;{' '}
                    {lic.expiresAt
                      ? `Validade: ${new Date(lic.expiresAt).toLocaleDateString('pt-AO')}`
                      : 'Vitalícia'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
