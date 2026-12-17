'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';

interface ProductReadinessPanelProps {
  productId: string;
  slug: string;
  title: string;
  description: string;
  productType: string;
  coverImageUrl: string;
  assetFileUrl: string;
  offersCount: number;
  hasAoaPrice: boolean;
  priceAoaLabel?: string;
}

export function ProductReadinessPanel({
  productId,
  slug,
  title,
  description,
  productType,
  coverImageUrl,
  assetFileUrl,
  offersCount,
  hasAoaPrice,
  priceAoaLabel = 'Preço configurado',
}: ProductReadinessPanelProps) {
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<'DESKTOP' | 'MOBILE'>('DESKTOP');
  const [simOpen, setSimOpen] = useState(false);
  const [simStep, setSimStep] = useState<1 | 2 | 3>(1);

  const hasTitle = title.trim().length >= 3;
  const hasGoodDesc = description.trim().length >= 40;
  const hasCover = coverImageUrl.trim().length > 0;
  const hasVideoCover = /\.(mp4|webm|mov)(\?|$)/i.test(coverImageUrl.trim());
  const hasDelivery = productType === 'COURSE' || assetFileUrl.trim().length > 0;
  const hasPrice = offersCount > 0 && hasAoaPrice;

  const { score, tips } = useMemo(() => {
    let pts = 0;
    const nextTips: string[] = [];

    if (hasTitle) pts += 20;
    else nextTips.push('Defina um título claro e apelativo (+20%).');

    if (hasPrice) pts += 25;
    else nextTips.push('Cadastre pelo menos uma oferta em Kwanzas AOA (+25%).');

    if (hasDelivery) pts += 20;
    else nextTips.push('Carregue o ficheiro de entrega (PDF/ZIP) ou link seguro (+20%).');

    if (hasCover) pts += 15;
    else nextTips.push('Adicione uma imagem de capa de alta resolução (+15%).');

    if (hasGoodDesc) pts += 10;
    else nextTips.push('Escreva uma descrição com 40+ caracteres focada nos benefícios (+10%).');

    if (hasVideoCover) pts += 10;
    else nextTips.push('Dica Pro: use um Vídeo Capa de 8s (MP4/WebM) para +20% de cliques no Hotplace (+10%).');

    return { score: Math.min(100, pts), tips: nextTips };
  }, [hasTitle, hasPrice, hasDelivery, hasCover, hasGoodDesc, hasVideoCover]);

  const checklist = [
    { label: 'Título & Descrição', ok: hasTitle, detail: hasTitle ? 'Preenchido' : 'Em falta' },
    { label: 'Preço em AOA', ok: hasPrice, detail: hasPrice ? priceAoaLabel : 'Crie uma oferta abaixo' },
    { label: 'Capa (Imagem / Vídeo 8s)', ok: hasCover, detail: hasVideoCover ? 'Vídeo 8s activo' : hasCover ? 'Imagem definida' : 'Recomendado' },
    { label: 'Entrega / Conteúdo', ok: hasDelivery, detail: productType === 'COURSE' ? 'Curso LMS' : hasDelivery ? 'Ficheiro pronto' : 'Anexe abaixo' },
  ];

  const publicUrl = slug ? `/p/${slug}` : '/marketplace';

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <span>✅ Checklist de Publicação &amp; Força da Oferta</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
                score >= 85
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : score >= 60
                  ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                  : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
              }`}
            >
              {score}%
            </span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Confira se tudo está pronto antes de publicar e teste a experiência completa do comprador.
          </p>
        </div>

        {/* #8 Pré-visualização ao Vivo + #12 Testar Compra */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 transition"
          >
            👁️ Ver Como Cliente
          </button>
          <button
            type="button"
            onClick={() => {
              setSimStep(1);
              setSimOpen(true);
            }}
            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black shadow-sm transition"
          >
            🧪 Testar Compra (Simular)
          </button>
        </div>
      </div>

      {/* Barra de Força da Oferta (#11) */}
      <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
        <div
          className={`h-full transition-all duration-500 ${
            score >= 85
              ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
              : score >= 60
              ? 'bg-gradient-to-r from-amber-500 to-orange-500'
              : 'bg-gradient-to-r from-rose-500 to-amber-500'
          }`}
          style={{ width: `${score}%` }}
        />
      </div>

      {/* Checklist Visual 4 itens (#1) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {checklist.map((item) => (
          <div
            key={item.label}
            className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
              item.ok
                ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20'
                : 'border-amber-200 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/20'
            }`}
          >
            <span className="text-sm leading-none mt-0.5">{item.ok ? '✅' : '⚠️'}</span>
            <div className="min-w-0">
              <div className="font-bold text-slate-900 dark:text-white">{item.label}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {item.detail}
              </div>
            </div>
          </div>
        ))}
      </div>

      {tips.length > 0 && (
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 text-xs space-y-1">
          <div className="font-black text-[11px] uppercase tracking-wider text-orange-600 dark:text-orange-400">
            💡 Como aumentar a conversão desta oferta
          </div>
          {tips.slice(0, 3).map((tip, i) => (
            <div key={i} className="text-slate-600 dark:text-slate-300">
              • {tip}
            </div>
          ))}
        </div>
      )}

      {/* Modal #8 — Pré-visualização ao Vivo (Desktop / Telemóvel) */}
      {previewOpen && (
        <div
          data-hotm-help-ui="true"
          onClick={() => setPreviewOpen(false)}
          className="fixed inset-0 z-[75] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-5xl h-[86vh] rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-4 py-3 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-3 flex-wrap">
              <div className="text-xs font-black text-white">
                👁️ Pré-visualização como Cliente — <span className="text-orange-400">{publicUrl}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewDevice('DESKTOP')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                    previewDevice === 'DESKTOP'
                      ? 'bg-orange-600 text-white'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  💻 Desktop
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDevice('MOBILE')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                    previewDevice === 'MOBILE'
                      ? 'bg-orange-600 text-white'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  📱 Telemóvel
                </button>
                <Link
                  href={publicUrl}
                  target="_blank"
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                >
                  Abrir em Nova Aba ↗
                </Link>
                <button
                  type="button"
                  onClick={() => setPreviewOpen(false)}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold"
                >
                  ✕
                </button>
              </div>
            </div>
            <div className="flex-1 bg-slate-950 flex items-center justify-center p-3 overflow-auto">
              <iframe
                src={publicUrl}
                title="Pré-visualização do produto"
                className={`bg-white rounded-xl border border-slate-700 shadow-xl transition-all ${
                  previewDevice === 'MOBILE' ? 'w-[390px] h-full' : 'w-full h-full'
                }`}
              />
            </div>
          </div>
        </div>
      )}

      {/* Modal #12 — Simulador de Compra (Zero Dinheiro Real) */}
      {simOpen && (
        <div
          data-hotm-help-ui="true"
          onClick={() => setSimOpen(false)}
          className="fixed inset-0 z-[75] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-slate-900 border border-indigo-500/40 shadow-2xl overflow-hidden text-slate-100"
          >
            <div className="px-5 py-4 bg-gradient-to-r from-indigo-600 to-violet-600 text-white flex items-center justify-between">
              <div>
                <div className="text-[10px] font-black uppercase tracking-wider opacity-85">
                  🧪 Modo Simulação • Sem Cobrança Real
                </div>
                <h3 className="text-base font-black">Jornada do Comprador ({simStep}/3)</h3>
              </div>
              <button
                type="button"
                onClick={() => setSimOpen(false)}
                className="w-7 h-7 rounded-lg bg-black/25 hover:bg-black/40 font-bold"
              >
                ✕
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {simStep === 1 && (
                <div className="space-y-3">
                  <div className="p-3.5 rounded-xl bg-slate-800/80 border border-slate-700 space-y-1.5">
                    <div className="font-black text-sm text-white">1. Página de Vendas ({publicUrl})</div>
                    <p className="text-slate-300">
                      O cliente vê o título <strong>{title || 'Sem título'}</strong>, a capa, a garantia de 7 dias e o botão <strong>Comprar Agora ({priceAoaLabel})</strong>.
                    </p>
                  </div>
                  <div className="text-slate-400">
                    Estado da página: {hasTitle && hasPrice ? '✅ Pronta para converter!' : '⚠️ Complete título e preço em AOA.'}
                  </div>
                </div>
              )}

              {simStep === 2 && (
                <div className="space-y-3">
                  <div className="p-3.5 rounded-xl bg-slate-800/80 border border-slate-700 space-y-1.5">
                    <div className="font-black text-sm text-white">2. Checkout Multi-Gateway (Angola &amp; Global)</div>
                    <p className="text-slate-300">
                      O comprador escolhe <strong>Multicaixa Express</strong> (telemóvel), <strong>Referência ProxyPay</strong> (ATM), <strong>PayPay África</strong> ou <strong>PayPal</strong>.
                    </p>
                    <div className="pt-1 text-emerald-400 font-bold">
                      ⚡ Simulação: Pagamento confirmado em 4 segundos via Webhook seguro + Ledger Atómico!
                    </div>
                  </div>
                </div>
              )}

              {simStep === 3 && (
                <div className="space-y-3">
                  <div className="p-3.5 rounded-xl bg-emerald-950/50 border border-emerald-500/40 space-y-1.5">
                    <div className="font-black text-sm text-emerald-300">3. Entrega Automática na Biblioteca (/library)</div>
                    <p className="text-emerald-100">
                      O acesso é libertado imediatamente em <strong>Minha Biblioteca</strong> e a comissão é creditada no seu Ledger em Kwanzas.
                    </p>
                    <p className="text-emerald-200/80">
                      Entrega configurada: {hasDelivery ? '✅ Activa e protegida no cofre.' : '⚠️ Ainda sem ficheiro de entrega anexado.'}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Link
                      href={`/dashboard/products/${productId}/course`}
                      onClick={() => setSimOpen(false)}
                      className="flex-1 text-center py-2 rounded-xl bg-slate-800 hover:bg-slate-700 font-bold text-white"
                    >
                      Ver Curso / Aulas
                    </Link>
                    <Link
                      href={publicUrl}
                      target="_blank"
                      className="flex-1 text-center py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 font-bold text-white"
                    >
                      Abrir Página Real ↗
                    </Link>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-slate-800">
                <button
                  type="button"
                  disabled={simStep === 1}
                  onClick={() => setSimStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3) : 1))}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 font-bold"
                >
                  ← Anterior
                </button>
                {simStep < 3 ? (
                  <button
                    type="button"
                    onClick={() => setSimStep((s) => ((s + 1) as 1 | 2 | 3))}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black"
                  >
                    Simular Próximo Passo →
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSimOpen(false)}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black"
                  >
                    Concluir Simulação ✓
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
