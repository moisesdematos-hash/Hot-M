'use client';

import React, { useEffect, useState } from 'react';

interface AiHealthResponse {
  health: {
    status: 'GREEN' | 'YELLOW' | 'RED';
    statusLabel: string;
    recommendation: string;
    providersConfigured: {
      groq: boolean;
      gemini: boolean;
      openrouter: boolean;
      openai: boolean;
    };
    metrics: {
      totalRequests: number;
      successfulRequests: number;
      rateLimit429Count: number;
      modelFailoverCount: number;
      backupCloudCount: number;
      exhaustedFallbackCount: number;
      avgLatencyMs: number;
      lastLatencyMs: number | null;
      lastModelUsed: string | null;
      lastProviderUsed: string | null;
      lastErrorSummary: string | null;
    };
  };
  platformAiUsage?: {
    activeAiWallets: number;
    totalCreditsConsumed: number;
  };
}

export default function AiHealthAdminPanel() {
  const [data, setData] = useState<AiHealthResponse | null>(null);
  const [isPinging, setIsPinging] = useState(false);
  const [pingMessage, setPingMessage] = useState<string | null>(null);

  async function loadHealth() {
    try {
      const res = await fetch('/api/v1/admin/ai-health');
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    void loadHealth();
  }, []);

  async function handleLivePing() {
    setIsPinging(true);
    setPingMessage(null);
    try {
      const res = await fetch('/api/v1/admin/ai-health', { method: 'POST' });
      const json = await res.json();
      if (res.ok) {
        if (json.health) {
          setData((prev) => ({
            health: json.health,
            platformAiUsage: prev?.platformAiUsage,
          }));
        }
        setPingMessage(
          json.pingOk
            ? `✅ Resposta ao vivo em ${json.latencyMs} ms via ${json.providerUsed} (${json.modelUsed})`
            : `⚠️ Sem resposta das nuvens (${json.latencyMs} ms) — Modo Template local ativo.`
        );
      }
    } catch {
      setPingMessage('⚠️ Falha de rede ao testar ping da IA.');
    } finally {
      setIsPinging(false);
    }
  }

  if (!data?.health) return null;

  const { health, platformAiUsage } = data;
  const borderClass =
    health.status === 'GREEN'
      ? 'border-emerald-500/40'
      : health.status === 'YELLOW'
      ? 'border-amber-500/50'
      : 'border-rose-500/60';

  const badgeClass =
    health.status === 'GREEN'
      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
      : health.status === 'YELLOW'
      ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
      : 'bg-rose-500/20 text-rose-300 border-rose-500/50';

  return (
    <div className={`p-6 rounded-2xl bg-slate-900/85 border ${borderClass} shadow-xl space-y-5`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-sm font-black uppercase tracking-wider text-white">
              🤖 Monitor de Saúde &amp; Sobrecarga da IA
            </h2>
            <span className={`px-3 py-1 rounded-full text-xs font-black border ${badgeClass}`}>
              {health.statusLabel}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">{health.recommendation}</p>
        </div>

        <button
          type="button"
          disabled={isPinging}
          onClick={() => void handleLivePing()}
          className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 disabled:opacity-50 text-white text-xs font-black shadow transition self-start"
        >
          {isPinging ? '⚡ Testando Nuvem IA...' : '⚡ Testar IA Ao Vivo'}
        </button>
      </div>

      {pingMessage && (
        <div className="p-3 rounded-xl bg-slate-950/90 border border-cyan-500/30 text-xs font-mono text-cyan-300">
          {pingMessage}
        </div>
      )}

      {/* Telemetry Counters */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
        <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800">
          <span className="text-[10px] uppercase font-bold text-slate-400 block">Chamadas OK</span>
          <span className="text-xl font-black text-emerald-400">
            {health.metrics.successfulRequests} / {health.metrics.totalRequests}
          </span>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800">
          <span className="text-[10px] uppercase font-bold text-slate-400 block">Latência Média</span>
          <span className="text-xl font-black text-cyan-400">
            {health.metrics.avgLatencyMs > 0 ? `${health.metrics.avgLatencyMs} ms` : '—'}
          </span>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800">
          <span className="text-[10px] uppercase font-bold text-slate-400 block">Limites 429</span>
          <span
            className={`text-xl font-black ${
              health.metrics.rateLimit429Count > 0 ? 'text-amber-400' : 'text-white'
            }`}
          >
            {health.metrics.rateLimit429Count}
          </span>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800">
          <span className="text-[10px] uppercase font-bold text-slate-400 block">Failovers Modelo</span>
          <span className="text-xl font-black text-indigo-400">
            {health.metrics.modelFailoverCount + health.metrics.backupCloudCount}
          </span>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800">
          <span className="text-[10px] uppercase font-bold text-slate-400 block">Quedas Críticas</span>
          <span
            className={`text-xl font-black ${
              health.metrics.exhaustedFallbackCount > 0 ? 'text-rose-400' : 'text-emerald-400'
            }`}
          >
            {health.metrics.exhaustedFallbackCount}
          </span>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800">
          <span className="text-[10px] uppercase font-bold text-slate-400 block">Créditos Gastos</span>
          <span className="text-xl font-black text-orange-400">
            {platformAiUsage?.totalCreditsConsumed ?? 0}
          </span>
        </div>
      </div>

      {/* Cloud Providers Status Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800 text-[11px]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-slate-400 font-bold">Nuvens de IA:</span>
          {[
            { label: 'Groq (Principal)', active: health.providersConfigured.groq },
            { label: 'Google Gemini (Backup 1)', active: health.providersConfigured.gemini },
            { label: 'OpenRouter (Backup 2)', active: health.providersConfigured.openrouter },
            { label: 'OpenAI (Backup 3)', active: health.providersConfigured.openai },
          ].map((p) => (
            <span
              key={p.label}
              className={`px-2.5 py-0.5 rounded-full font-bold border ${
                p.active
                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                  : 'bg-slate-800 border-slate-700 text-slate-500'
              }`}
            >
              {p.active ? '●' : '○'} {p.label}
            </span>
          ))}
        </div>

        {health.metrics.lastModelUsed && (
          <span className="font-mono text-slate-400">
            Último modelo ativo: <strong className="text-cyan-300">{health.metrics.lastModelUsed}</strong>
          </span>
        )}
      </div>
    </div>
  );
}
