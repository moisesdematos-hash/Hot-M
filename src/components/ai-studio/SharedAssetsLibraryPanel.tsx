'use client';

import React, { useEffect, useState } from 'react';

interface SharedAssetItem {
  id: string;
  projectId: string | null;
  productId: string | null;
  sourceStudio: string;
  assetKind: string;
  title: string;
  description: string | null;
  version: number;
  parentAssetId: string | null;
  visibility: 'PRIVATE' | 'COLLABORATORS' | 'PUBLISHED';
  createdAt: string;
}

interface SharedAssetsLibraryPanelProps {
  projectId?: string | null;
  productId?: string | null;
  projects?: Array<{ id: string; title: string }>;
  products?: Array<{ id: string; title: string }>;
}

export function SharedAssetsLibraryPanel({
  projectId = null,
  productId = null,
  projects = [],
  products = [],
}: SharedAssetsLibraryPanelProps) {
  const [assets, setAssets] = useState<SharedAssetItem[]>([]);
  const [filterStudio, setFilterStudio] = useState<string>('ALL');
  const [isLoading, setIsLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function fetchAssets() {
    setIsLoading(true);
    try {
      const qs = new URLSearchParams();
      if (projectId) qs.set('projectId', projectId);
      if (productId) qs.set('productId', productId);
      if (filterStudio !== 'ALL') qs.set('sourceStudio', filterStudio);
      const res = await fetch(`/api/v1/ai-studio/assets?${qs.toString()}`);
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.assets)) {
        setAssets(data.assets);
      }
    } catch {
      setErrorMsg('Não foi possível carregar a Biblioteca Partilhada.');
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void fetchAssets();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, productId, filterStudio]);

  async function handleReuse(
    asset: SharedAssetItem,
    flow:
      | 'EBOOK_TO_WHITEBOARD'
      | 'WHITEBOARD_TO_PRODUCT_PREVIEW'
      | 'WHITEBOARD_TO_LMS_LESSON'
      | 'STUDIO_TO_SALES_PAGE'
      | 'STUDIO_TO_DELIVERABLE'
  ) {
    setBusyId(asset.id);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const targetProjectId = asset.projectId || projects[0]?.id;
      const targetProductId = asset.productId || productId || products[0]?.id;
      const res = await fetch(`/api/v1/ai-studio/assets/${asset.id}/reuse`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          flow,
          targetProjectId: flow === 'EBOOK_TO_WHITEBOARD' ? targetProjectId : undefined,
          targetProductId: flow !== 'EBOOK_TO_WHITEBOARD' ? targetProductId : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Falha ao reutilizar ativo.');
      }
      setStatusMsg(`✅ ${data.message}`);
      await fetchAssets();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao reutilizar ativo.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="font-black text-base">🗂️ Biblioteca Partilhada entre Studios ({assets.length})</h2>
          <p className="text-xs text-slate-500">
            Reutilize capítulos, roteiros, vídeos MP4, capas e entregáveis entre Studios por referência (sem duplicar ficheiros).
          </p>
        </div>

        <select
          value={filterStudio}
          onChange={(e) => setFilterStudio(e.target.value)}
          className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-bold"
        >
          <option value="ALL">Todos os Studios</option>
          <option value="EBOOK">📘 Estúdio Editorial</option>
          <option value="WHITEBOARD">✏️ Whiteboard 2.0</option>
          <option value="HYBRID">🎬 Hybrid Studio</option>
          <option value="AVATAR">🎙️ Avatar Studio</option>
          <option value="TEMPLATES">🧩 Templates &amp; Agentes</option>
        </select>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-semibold border border-rose-200 dark:border-rose-900">
          ⚠️ {errorMsg}
        </div>
      )}

      {statusMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-semibold border border-emerald-200 dark:border-emerald-900">
          {statusMsg}
        </div>
      )}

      {isLoading ? (
        <p className="text-xs text-slate-400">A carregar ativos partilhados...</p>
      ) : assets.length === 0 ? (
        <p className="text-xs text-slate-500">
          Ainda não existem ativos registados na Biblioteca Partilhada. Os conteúdos gerados nos Studios aparecerão aqui com histórico de versões.
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {assets.map((asset) => (
            <div
              key={asset.id}
              className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-2"
            >
              <div className="flex items-center justify-between gap-2 text-[10px] font-black uppercase">
                <span className="px-2 py-0.5 rounded-full bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300">
                  {asset.sourceStudio} · {asset.assetKind}
                </span>
                <span className="text-slate-500">
                  v{asset.version} · {asset.visibility}
                </span>
              </div>

              <div className="font-bold text-sm text-slate-900 dark:text-white">{asset.title}</div>
              {asset.description && (
                <p className="text-xs text-slate-500 line-clamp-2">{asset.description}</p>
              )}

              <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                {(asset.assetKind === 'CHAPTER' || asset.assetKind === 'SUMMARY' || asset.assetKind === 'SCRIPT') && (
                  <button
                    type="button"
                    disabled={busyId === asset.id}
                    onClick={() => handleReuse(asset, 'EBOOK_TO_WHITEBOARD')}
                    className="px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-[11px] font-bold hover:bg-orange-600 transition disabled:opacity-50"
                  >
                    ✏️ Enviar p/ Whiteboard
                  </button>
                )}

                {asset.assetKind === 'VIDEO_MP4' && (
                  <>
                    <button
                      type="button"
                      disabled={busyId === asset.id}
                      onClick={() => handleReuse(asset, 'WHITEBOARD_TO_PRODUCT_PREVIEW')}
                      className="px-2.5 py-1 rounded-lg bg-orange-600 text-white text-[11px] font-bold hover:bg-orange-700 transition disabled:opacity-50"
                    >
                      🔥 Preview Hotplace
                    </button>
                    <button
                      type="button"
                      disabled={busyId === asset.id}
                      onClick={() => handleReuse(asset, 'WHITEBOARD_TO_LMS_LESSON')}
                      className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition disabled:opacity-50"
                    >
                      🎓 Vincular Aula LMS
                    </button>
                  </>
                )}

                <button
                  type="button"
                  disabled={busyId === asset.id}
                  onClick={() => handleReuse(asset, 'STUDIO_TO_SALES_PAGE')}
                  className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition disabled:opacity-50"
                >
                  📄 Página de Vendas
                </button>

                <button
                  type="button"
                  disabled={busyId === asset.id}
                  onClick={() => handleReuse(asset, 'STUDIO_TO_DELIVERABLE')}
                  className="px-2.5 py-1 rounded-lg border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold hover:bg-emerald-50 dark:hover:bg-emerald-950/30 transition disabled:opacity-50"
                >
                  📦 Definir Entregável
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
