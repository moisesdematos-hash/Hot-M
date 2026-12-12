'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';

interface AgentDefinition {
  id: 'CLOSER_AGENT' | 'GROWTH_AGENT' | 'TUTOR_AGENT' | 'ADMIN_OPS_AGENT';
  name: string;
  emoji: string;
  role: string;
  description: string;
  adminOnly?: boolean;
  skills: string[];
  samplePrompts: string[];
}

interface SkillTrace {
  skill: string;
  status: 'OK' | 'SKIPPED' | 'ERROR';
  summary: string;
}

interface AgentRunResult {
  reply: string;
  mode: string;
  skillsExecuted: SkillTrace[];
  actionResult?: { type: string; detail: string };
}

export default function HotmAgentsHubPage() {
  const [agents, setAgents] = useState<AgentDefinition[]>([]);
  const [creatorProducts, setCreatorProducts] = useState<Array<{ id: string; title: string }>>([]);
  const [selectedAgentId, setSelectedAgentId] = useState<AgentDefinition['id']>('CLOSER_AGENT');
  const [prompt, setPrompt] = useState('');
  const [isRunning, setIsRunning] = useState(false);
  const [result, setResult] = useState<AgentRunResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Flash Coupon Skill controls (for Closer Agent)
  const [enableCouponSkill, setEnableCouponSkill] = useState(false);
  const [couponProductId, setCouponProductId] = useState('');
  const [couponCode, setCouponCode] = useState('VIP15');
  const [couponDiscount, setCouponDiscount] = useState(15);

  useEffect(() => {
    fetch('/api/v1/agents/run')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data?.agents) && data.agents.length > 0) {
          setAgents(data.agents);
          setSelectedAgentId(data.agents[0].id);
        }
        if (Array.isArray(data?.creatorProducts) && data.creatorProducts.length > 0) {
          setCreatorProducts(data.creatorProducts);
          setCouponProductId(data.creatorProducts[0].id);
        }
      })
      .catch(() => {});
  }, []);

  const activeAgent = agents.find((a) => a.id === selectedAgentId) || agents[0];

  async function handleRun(overridePrompt?: string) {
    const finalPrompt = (overridePrompt ?? prompt).trim();
    if (!finalPrompt || !activeAgent) return;

    setPrompt(finalPrompt);
    setIsRunning(true);
    setError(null);

    try {
      const payload: Record<string, unknown> = {
        agentId: activeAgent.id,
        prompt: finalPrompt,
      };
      if (activeAgent.id === 'CLOSER_AGENT' && enableCouponSkill && couponProductId) {
        payload.couponAction = {
          productId: couponProductId,
          code: couponCode,
          discountPercent: Number(couponDiscount) || 15,
        };
      }

      const res = await fetch('/api/v1/agents/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao executar agente');
      setResult(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao executar agente');
    } finally {
      setIsRunning(false);
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <span className="text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
            🤖 HOT-M AI-NATIVE • AGENTES &amp; SKILLS REAIS
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white mt-0.5">
            Centro de Agentes Especialistas
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Agentes conectados diretamente ao seu banco de dados Supabase com Skills executáveis (vendas, analytics, LMS e operação).
          </p>
        </div>

        <Link
          href="/dashboard"
          className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition self-start"
        >
          &larr; Voltar ao Painel
        </Link>
      </div>

      {/* Agent Selector Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {agents.map((agent) => {
          const isSelected = activeAgent?.id === agent.id;
          return (
            <button
              key={agent.id}
              type="button"
              onClick={() => {
                setSelectedAgentId(agent.id);
                setResult(null);
                setError(null);
              }}
              className={`text-left p-5 rounded-2xl border transition space-y-2.5 ${
                isSelected
                  ? 'border-orange-500 ring-2 ring-orange-500/25 bg-orange-50/50 dark:bg-orange-950/20 shadow-md'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-orange-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-2xl">{agent.emoji}</span>
                {agent.adminOnly && (
                  <span className="px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-[10px] font-black uppercase">
                    Admin
                  </span>
                )}
              </div>
              <div>
                <h2 className="text-sm font-black text-slate-900 dark:text-white">{agent.name}</h2>
                <p className="text-[11px] font-semibold text-orange-600 dark:text-orange-400">
                  {agent.role}
                </p>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {agent.description}
              </p>
              <div className="flex flex-wrap gap-1 pt-1">
                {agent.skills.map((sk) => (
                  <span
                    key={sk}
                    className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-mono text-slate-600 dark:text-slate-300"
                  >
                    ⚡ {sk}
                  </span>
                ))}
              </div>
            </button>
          );
        })}
      </div>

      {/* Interactive Mission Console */}
      {activeAgent && (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 shadow-sm">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
              <span>{activeAgent.emoji}</span>
              <span>{activeAgent.name}</span>
            </h3>
            <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
              ● Skills conectadas ao Supabase em tempo real
            </span>
          </div>

          {/* 1-Click Mission Presets */}
          <div className="space-y-1.5">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
              Missões Prontas (1 Clique):
            </span>
            <div className="flex flex-wrap gap-2">
              {activeAgent.samplePrompts.map((sample, idx) => (
                <button
                  key={idx}
                  type="button"
                  disabled={isRunning}
                  onClick={() => void handleRun(sample)}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-orange-100 dark:hover:bg-orange-950/50 text-xs font-semibold text-slate-700 dark:text-slate-200 transition text-left"
                >
                  ✨ {sample}
                </button>
              ))}
            </div>
          </div>

          {/* Executable Skill: Create Real Flash Coupon (Closer Agent) */}
          {activeAgent.id === 'CLOSER_AGENT' && creatorProducts.length > 0 && (
            <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50 space-y-3">
              <label className="flex items-center gap-2 text-xs font-black text-amber-900 dark:text-amber-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableCouponSkill}
                  onChange={(e) => setEnableCouponSkill(e.target.checked)}
                  className="rounded border-amber-400"
                />
                <span>⚡ Ativar Skill Executável: Criar Cupom de Desconto Real automaticamente</span>
              </label>

              {enableCouponSkill && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <select
                    value={couponProductId}
                    onChange={(e) => setCouponProductId(e.target.value)}
                    className="rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 px-3 py-2"
                  >
                    {creatorProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                    placeholder="Código (ex: VIP15)"
                    className="rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 px-3 py-2 font-mono uppercase"
                  />
                  <input
                    type="number"
                    min={5}
                    max={80}
                    value={couponDiscount}
                    onChange={(e) => setCouponDiscount(Number(e.target.value))}
                    placeholder="% Desconto"
                    className="rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 px-3 py-2"
                  />
                </div>
              )}
            </div>
          )}

          {/* Prompt Input */}
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleRun();
              }}
              placeholder={`Dê uma missão para o ${activeAgent.name}...`}
              className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
            <button
              type="button"
              disabled={isRunning || !prompt.trim()}
              onClick={() => void handleRun()}
              className="px-6 py-3 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 hover:from-orange-500 hover:to-amber-400 disabled:opacity-50 text-white text-sm font-black shadow transition"
            >
              {isRunning ? '⚡ Executando Skills...' : 'Executar Agente →'}
            </button>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 font-semibold">
              ⚠️ {error}
            </div>
          )}

          {/* Real Skills Trace & AI Output */}
          {result && (
            <div className="space-y-4 pt-2 border-t border-slate-200 dark:border-slate-800">
              {/* Skills Executed Badges */}
              <div className="space-y-1.5">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                  ⚡ Skills Reais Executadas nesta Missão:
                </span>
                <div className="flex flex-wrap gap-2">
                  {result.skillsExecuted.map((sk, idx) => (
                    <div
                      key={idx}
                      className={`px-3 py-1.5 rounded-xl border text-xs flex items-center gap-2 ${
                        sk.status === 'OK'
                          ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300'
                          : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-300'
                      }`}
                    >
                      <span className="font-mono font-bold">{sk.skill}</span>
                      <span className="opacity-80">— {sk.summary}</span>
                    </div>
                  ))}
                </div>
              </div>

              {result.actionResult && (
                <div className="p-3.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900 text-xs font-bold text-indigo-800 dark:text-indigo-200">
                  🎯 Ação Executada no Banco: {result.actionResult.detail}
                </div>
              )}

              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm leading-relaxed whitespace-pre-line text-slate-800 dark:text-slate-200">
                {result.reply}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
