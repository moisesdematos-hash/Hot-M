'use client';

import React, { useEffect, useState } from 'react';

interface TimelinePoint {
  date: string;
  dailySales: number;
  dailyRevenueMajor: number;
  cumulativeSales: number;
  cumulativeRevenueMajor: number;
}

interface ProductLifetimeAnalytics {
  productId: string;
  title: string;
  createdAt: string;
  paidSales: number;
  totalInitiated: number;
  refundedSales: number;
  conversionPercent: number;
  grossRevenueMajor: number;
  timeline: TimelinePoint[];
}

interface ProductSalesChartModalProps {
  productId: string;
  productTitle: string;
  onClose: () => void;
}

export default function ProductSalesChartModal({
  productId,
  productTitle,
  onClose,
}: ProductSalesChartModalProps) {
  const [data, setData] = useState<ProductLifetimeAnalytics | null>(null);
  const [chartMode, setChartMode] = useState<'CUMULATIVE' | 'DAILY'>('CUMULATIVE');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setIsLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/v1/products/${productId}/analytics`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Erro ao carregar gráfico do produto');
        setData(json.analytics);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Falha de conexão');
      } finally {
        setIsLoading(false);
      }
    }
    void load();
  }, [productId]);

  const points = data?.timeline || [];
  const maxVal = Math.max(
    1,
    ...points.map((p) => (chartMode === 'CUMULATIVE' ? p.cumulativeRevenueMajor : p.dailyRevenueMajor))
  );

  // Build smooth SVG polyline coordinates
  const svgWidth = 640;
  const svgHeight = 190;
  const padX = 20;
  const padY = 18;
  const coords = points.map((pt, idx) => {
    const x =
      points.length === 1
        ? svgWidth / 2
        : padX + (idx / (points.length - 1)) * (svgWidth - padX * 2);
    const val = chartMode === 'CUMULATIVE' ? pt.cumulativeRevenueMajor : pt.dailyRevenueMajor;
    const y = svgHeight - padY - (val / maxVal) * (svgHeight - padY * 2);
    return { x, y, pt, val };
  });

  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
  const areaPath =
    coords.length > 0
      ? `${linePath} L ${coords[coords.length - 1]!.x} ${svgHeight - padY} L ${coords[0]!.x} ${svgHeight - padY} Z`
      : '';

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-950 text-slate-100 rounded-3xl border border-slate-800 max-w-3xl w-full p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <span className="text-[10px] font-black uppercase tracking-widest text-cyan-400">
              📈 CONTROLO DE VENDAS DESDE A CRIAÇÃO
            </span>
            <h3 className="text-xl font-black text-white mt-0.5">{productTitle}</h3>
            {data?.createdAt && (
              <p className="text-xs text-slate-400">
                Criado em {new Date(data.createdAt).toLocaleDateString('pt-AO')} até hoje
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold flex items-center justify-center"
          >
            ✕
          </button>
        </div>

        {error && <div className="p-3.5 rounded-xl bg-rose-950 text-rose-200 text-xs">⚠️ {error}</div>}

        {isLoading ? (
          <div className="py-16 text-center text-cyan-400 text-xs font-mono animate-pulse">
            A carregar curva histórica de vendas desde a criação...
          </div>
        ) : data ? (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Receita Total</span>
                <span className="text-lg font-black text-emerald-400">
                  {data.grossRevenueMajor.toLocaleString('pt-AO', { minimumFractionDigits: 2 })} Kz
                </span>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Vendas Pagas</span>
                <span className="text-lg font-black text-cyan-400">{data.paidSales}</span>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Conversão</span>
                <span className="text-lg font-black text-orange-400">{data.conversionPercent}%</span>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Reembolsos</span>
                <span className="text-lg font-black text-rose-400">{data.refundedSales}</span>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="text-xs font-bold text-slate-300">
                  Curva de Evolução ({chartMode === 'CUMULATIVE' ? 'Acumulado desde a Criação' : 'Vendas por Dia'})
                </span>
                <div className="inline-flex rounded-lg bg-slate-950 p-1 border border-slate-800 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setChartMode('CUMULATIVE')}
                    className={`px-2.5 py-1 rounded font-bold ${
                      chartMode === 'CUMULATIVE' ? 'bg-cyan-600 text-white' : 'text-slate-400'
                    }`}
                  >
                    Acumulado
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMode('DAILY')}
                    className={`px-2.5 py-1 rounded font-bold ${
                      chartMode === 'DAILY' ? 'bg-orange-600 text-white' : 'text-slate-400'
                    }`}
                  >
                    Diário
                  </button>
                </div>
              </div>

              <div className="w-full overflow-x-auto">
                <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} className="w-full h-48">
                  <defs>
                    <linearGradient id="prodChartGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.4" />
                      <stop offset="100%" stopColor="#06b6d4" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>
                  {/* Grid lines */}
                  {[0.25, 0.5, 0.75, 1].map((g) => (
                    <line
                      key={g}
                      x1={padX}
                      x2={svgWidth - padX}
                      y1={padY + g * (svgHeight - padY * 2)}
                      y2={padY + g * (svgHeight - padY * 2)}
                      stroke="#1e293b"
                      strokeDasharray="4 4"
                    />
                  ))}
                  {areaPath && <path d={areaPath} fill="url(#prodChartGrad)" />}
                  {linePath && (
                    <path
                      d={linePath}
                      fill="none"
                      stroke="#22d3ee"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}
                  {coords.map((c, i) => (
                    <g key={i}>
                      <circle cx={c.x} cy={c.y} r="4.5" fill="#f97316" stroke="#0f172a" strokeWidth="2" />
                      <title>
                        {c.pt.date}: {c.val.toLocaleString('pt-AO')} Kz ({c.pt.dailySales} vendas no dia)
                      </title>
                    </g>
                  ))}
                </svg>
              </div>

              <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                <span>Início: {points[0]?.date}</span>
                <span>Pico: {maxVal.toLocaleString('pt-AO')} Kz</span>
                <span>Hoje: {points[points.length - 1]?.date}</span>
              </div>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
