'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { buildWhatsAppShareUrl } from '@/modules/agents/agent-actions';

type AgentId =
  | 'SUPER_CEO_AGENT'
  | 'COPYWRITER_OFFER_AGENT'
  | 'MARKET_RADAR_AGENT'
  | 'RETENTION_LTV_AGENT'
  | 'CLOSER_AGENT'
  | 'RECOVERY_AGENT'
  | 'AFFILIATE_SCOUT_AGENT'
  | 'TRAFFIC_ADS_AGENT'
  | 'CFO_PRICING_AGENT'
  | 'GROWTH_AGENT'
  | 'TUTOR_AGENT'
  | 'ADMIN_OPS_AGENT';

interface AgentDefinition {
  id: AgentId;
  name: string;
  emoji: string;
  role: string;
  description: string;
  adminOnly?: boolean;
  skills: string[];
  samplePrompts: string[];
}

interface AffiliateProgramOption {
  id: string;
  commissionPercentage: number;
  productTitle: string;
  isOwnProduct: boolean;
}

interface SkillTrace {
  skill: string;
  status: 'OK' | 'SKIPPED' | 'ERROR';
  summary: string;
}

interface MobilizedSubAgent {
  id: AgentId;
  name: string;
  emoji: string;
  role: string;
}

interface MissionHistoryItem {
  id: string;
  agent_id: AgentId;
  agent_name: string;
  agent_emoji: string;
  prompt: string;
  reply: string;
  mode: string;
  skills_executed: SkillTrace[];
  sub_agents_mobilized?: MobilizedSubAgent[];
  action_result?: { type: string; detail: string } | null;
  created_at: string;
}

interface AgentRunResult {
  reply: string;
  mode: string;
  skillsExecuted: SkillTrace[];
  subAgentsMobilized?: MobilizedSubAgent[];
  actionResult?: { type: string; detail: string };
  savedMission?: MissionHistoryItem | null;
}

export default function HotmAgentsHubPage() {
  const [agents, setAgents] = useState<AgentDefinition[]>([]);
  const [creatorProducts, setCreatorProducts] = useState<Array<{ id: string; title: string }>>([]);
  const [affiliatePrograms, setAffiliatePrograms] = useState<AffiliateProgramOption[]>([]);
  const [missionHistory, setMissionHistory] = useState<MissionHistoryItem[]>([]);
  const [copiedReply, setCopiedReply] = useState(false);
  const [whatsAppPhone, setWhatsAppPhone] = useState('');
  const [actionProductId, setActionProductId] = useState('');
  const [isApplyingCopy, setIsApplyingCopy] = useState(false);
  const [applyCopyFeedback, setApplyCopyFeedback] = useState<{
    message: string;
    salesPageEditUrl?: string;
    publicUrl?: string;
  } | null>(null);
  const [selectedAgentId, setSelectedAgentId] = useState<AgentId>('SUPER_CEO_AGENT');
  const [viewMode, setViewMode] = useState<'MOSAIC' | 'DETAILS'>('MOSAIC');
  const [activeAgentsTab, setActiveAgentsTab] = useState<'TOP' | 'ALL' | 'HISTORY'>('TOP');
  const [prompt, setPrompt] = useState('');

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('hotm_agents_view_mode_v1');
      if (saved === 'MOSAIC' || saved === 'DETAILS') setViewMode(saved);
    } catch {
      // ignore
    }
  }, []);

  const handleChangeViewMode = (next: 'MOSAIC' | 'DETAILS') => {
    setViewMode(next);
    try {
      window.localStorage.setItem('hotm_agents_view_mode_v1', next);
    } catch {
      // ignore
    }
  };
  const [isRunning, setIsRunning] = useState(false);
  const [result, setResult] = useState<AgentRunResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Flash Coupon Skill controls (for Closer & Recovery Agents)
  const [enableCouponSkill, setEnableCouponSkill] = useState(false);
  const [couponProductId, setCouponProductId] = useState('');
  const [couponCode, setCouponCode] = useState('VIP15');
  const [couponDiscount, setCouponDiscount] = useState(15);

  // Auto-Join Affiliate Skill controls (for Affiliate Scout Agent)
  const [enableAffiliateJoinSkill, setEnableAffiliateJoinSkill] = useState(false);
  const [selectedProgramId, setSelectedProgramId] = useState('');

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
          setActionProductId(data.creatorProducts[0].id);
        }
        if (Array.isArray(data?.affiliatePrograms) && data.affiliatePrograms.length > 0) {
          setAffiliatePrograms(data.affiliatePrograms);
          const firstJoinable =
            data.affiliatePrograms.find((p: AffiliateProgramOption) => !p.isOwnProduct) ||
            data.affiliatePrograms[0];
          if (firstJoinable) setSelectedProgramId(firstJoinable.id);
        }
        if (Array.isArray(data?.missionHistory)) {
          setMissionHistory(data.missionHistory);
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
      if (
        (activeAgent.id === 'CLOSER_AGENT' || activeAgent.id === 'RECOVERY_AGENT') &&
        enableCouponSkill &&
        couponProductId
      ) {
        payload.couponAction = {
          productId: couponProductId,
          code: couponCode,
          discountPercent: Number(couponDiscount) || 15,
        };
      }
      if (
        activeAgent.id === 'AFFILIATE_SCOUT_AGENT' &&
        enableAffiliateJoinSkill &&
        selectedProgramId
      ) {
        payload.affiliateAction = {
          programId: selectedProgramId,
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
      if (data.savedMission) {
        setMissionHistory((prev) => [
          data.savedMission as MissionHistoryItem,
          ...prev.filter((m) => m.id !== data.savedMission.id),
        ].slice(0, 15));
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao executar agente');
    } finally {
      setIsRunning(false);
    }
  }

  async function handleDeleteMission(missionId: string) {
    try {
      const res = await fetch(`/api/v1/agents/run?missionId=${encodeURIComponent(missionId)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setMissionHistory((prev) => prev.filter((m) => m.id !== missionId));
      }
    } catch {
      // ignore transient network errors
    }
  }

  function handleLoadMission(mission: MissionHistoryItem) {
    setSelectedAgentId(mission.agent_id);
    setPrompt(mission.prompt);
    setError(null);
    setResult({
      reply: mission.reply,
      mode: mission.mode,
      skillsExecuted: Array.isArray(mission.skills_executed) ? mission.skills_executed : [],
      subAgentsMobilized: Array.isArray(mission.sub_agents_mobilized)
        ? mission.sub_agents_mobilized
        : [],
      actionResult: mission.action_result || undefined,
    });
    window.scrollTo({ top: 320, behavior: 'smooth' });
  }

  function handleCopyReply() {
    if (!result?.reply) return;
    void navigator.clipboard?.writeText(result.reply);
    setCopiedReply(true);
    setTimeout(() => setCopiedReply(false), 2000);
  }

  function handleOpenWhatsApp() {
    if (!result?.reply) return;
    const url = buildWhatsAppShareUrl(result.reply, whatsAppPhone);
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  async function handleApplyCopyToSalesPage() {
    if (!result?.reply || !actionProductId) return;
    setIsApplyingCopy(true);
    setApplyCopyFeedback(null);
    setError(null);
    try {
      const res = await fetch('/api/v1/agents/apply-copy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: actionProductId,
          reply: result.reply,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Não foi possível aplicar a copy');
      setApplyCopyFeedback({
        message: `✅ Copy aplicada e publicada na Página de Vendas de "${data.productTitle}"!`,
        salesPageEditUrl: data.salesPageEditUrl,
        publicUrl: data.publicUrl,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao aplicar copy na página de vendas');
    } finally {
      setIsApplyingCopy(false);
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <span className="text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
            🤖 HOT-M AI-NATIVE • {agents.length} AGENTES &amp; SKILLS REAIS
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white mt-0.5">
            Centro de Agentes Especialistas
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Agentes conectados diretamente ao seu banco de dados Supabase com Skills executáveis (vendas, recuperação Multicaixa, afiliados, tráfego, CFO e operação).
          </p>
        </div>

        <div className="flex items-center gap-2 self-start">
          <Link
            href="/dashboard/automations"
            className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold transition"
          >
            ⚡ Automações (12)
          </Link>
          <Link
            href="/dashboard/developer"
            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition"
          >
            🔌 Ligar Claude / MCP
          </Link>
          <Link
            href="/dashboard"
            className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            &larr; Voltar ao Painel
          </Link>
        </div>
      </div>

      {/* Navegação Simplificada em 3 Abas */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-1.5 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        {[
          { id: 'TOP' as const, label: '🚀 1. Essenciais (Top 4)' },
          { id: 'ALL' as const, label: `🤖 2. Todos os Agentes (${agents.length})` },
          { id: 'HISTORY' as const, label: `📜 3. Histórico (${missionHistory.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveAgentsTab(t.id)}
            className={`py-2.5 px-4 rounded-xl text-xs font-black transition ${
              activeAgentsTab === t.id
                ? 'bg-orange-600 text-white shadow-md'
                : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeAgentsTab !== 'HISTORY' && (
      <>
      {/* Featured Super Agente CEO Banner */}
      {(() => {
        const ceoAgent = agents.find((a) => a.id === 'SUPER_CEO_AGENT');
        if (!ceoAgent) return null;
        const isCeoSelected = activeAgent?.id === 'SUPER_CEO_AGENT';
        return (
          <button
            type="button"
            onClick={() => {
              setSelectedAgentId('SUPER_CEO_AGENT');
              setResult(null);
              setError(null);
            }}
            className={`w-full text-left p-6 rounded-3xl border transition-all relative overflow-hidden ${
              isCeoSelected
                ? 'border-amber-400 ring-2 ring-amber-400/40 bg-gradient-to-br from-slate-900 via-slate-900 to-amber-950/80 text-white shadow-xl'
                : 'border-amber-300/70 dark:border-amber-800/60 bg-gradient-to-br from-slate-900 via-slate-900 to-slate-800 text-white hover:border-amber-400 shadow-md'
            }`}
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-2 max-w-3xl">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-3xl">{ceoAgent.emoji}</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-400/20 border border-amber-400/40 text-amber-300 text-[10px] font-black uppercase tracking-wider">
                    Super Agente • Orquestrador Multi-Agente
                  </span>
                  {isCeoSelected && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[10px] font-black uppercase">
                      ● Ativo no Comando
                    </span>
                  )}
                </div>
                <h2 className="text-xl font-black tracking-tight text-white">{ceoAgent.name}</h2>
                <p className="text-xs font-bold text-amber-300">{ceoAgent.role}</p>
                <p className="text-xs text-slate-300 leading-relaxed">{ceoAgent.description}</p>
              </div>
              <div className="flex flex-wrap lg:flex-col items-start lg:items-end gap-1.5 shrink-0">
                {ceoAgent.skills.map((sk) => (
                  <span
                    key={sk}
                    className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/10 text-[10px] font-mono text-amber-200"
                  >
                    ⚡ {sk}
                  </span>
                ))}
              </div>
            </div>
          </button>
        );
      })()}

      {/* Barra de Modo de Visualização: Mosaico vs Linhas em Detalhes */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
            Especialistas Disponíveis ({agents.filter((a) => a.id !== 'SUPER_CEO_AGENT').length})
          </h2>
          <p className="text-xs text-slate-500">
            Escolha um especialista ou alterne entre visualização em mosaico e linhas detalhadas.
          </p>
        </div>

        <div
          role="group"
          aria-label="Modo de visualização dos agentes"
          className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 p-1 gap-1"
        >
          <button
            type="button"
            onClick={() => handleChangeViewMode('MOSAIC')}
            aria-pressed={viewMode === 'MOSAIC'}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
              viewMode === 'MOSAIC'
                ? 'bg-orange-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <span>⊞</span>
            <span>Mosaico</span>
          </button>
          <button
            type="button"
            onClick={() => handleChangeViewMode('DETAILS')}
            aria-pressed={viewMode === 'DETAILS'}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
              viewMode === 'DETAILS'
                ? 'bg-orange-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <span>☰</span>
            <span>Linhas em Detalhes</span>
          </button>
        </div>
      </div>

      {/* Specialist Agent Selector — Mosaico ou Linhas em Detalhes */}
      {viewMode === 'MOSAIC' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {agents
            .filter((a) => {
              if (a.id === 'SUPER_CEO_AGENT') return false;
              if (activeAgentsTab === 'TOP') {
                return ['COPYWRITER_OFFER_AGENT', 'RECOVERY_AGENT', 'TRAFFIC_ADS_AGENT', 'CLOSER_AGENT'].includes(a.id);
              }
              return true;
            })
            .map((agent) => {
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
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden divide-y divide-slate-200 dark:divide-slate-800">
          {agents
            .filter((a) => a.id !== 'SUPER_CEO_AGENT')
            .map((agent) => {
              const isSelected = activeAgent?.id === agent.id;
              return (
                <div
                  key={agent.id}
                  onClick={() => {
                    setSelectedAgentId(agent.id);
                    setResult(null);
                    setError(null);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedAgentId(agent.id);
                      setResult(null);
                      setError(null);
                    }
                  }}
                  className={`p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 cursor-pointer transition ${
                    isSelected
                      ? 'bg-orange-50/70 dark:bg-orange-950/25 border-l-4 border-l-orange-500'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-2xl shrink-0">
                      {agent.emoji}
                    </div>
                    <div className="min-w-0 space-y-1 flex-1">
                      <div className="flex items-center flex-wrap gap-2">
                        <h3 className="text-sm font-black text-slate-900 dark:text-white">{agent.name}</h3>
                        <span className="text-[11px] font-bold text-orange-600 dark:text-orange-400">
                          • {agent.role}
                        </span>
                        {agent.adminOnly && (
                          <span className="px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-[10px] font-black uppercase">
                            Admin
                          </span>
                        )}
                        {isSelected && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-[10px] font-black uppercase">
                            ● Ativo
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {agent.description}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {agent.skills.map((sk) => (
                          <span
                            key={sk}
                            className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-mono text-slate-600 dark:text-slate-300"
                          >
                            ⚡ {sk}
                          </span>
                        ))}
                      </div>
                      {agent.samplePrompts?.[0] && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-0.5 truncate">
                          💡 Exemplo: <span className="italic">&ldquo;{agent.samplePrompts[0]}&rdquo;</span>
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end lg:self-center">
                    <span
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                        isSelected
                          ? 'bg-orange-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {isSelected ? '✓ Selecionado' : '▶ Selecionar'}
                    </span>
                  </div>
                </div>
              );
            })}
        </div>
      )}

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

          {/* Executable Skill: Create Real Flash/Recovery Coupon (Closer & Recovery Agents) */}
          {(activeAgent.id === 'CLOSER_AGENT' || activeAgent.id === 'RECOVERY_AGENT') &&
            creatorProducts.length > 0 && (
              <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50 space-y-3">
                <label className="flex items-center gap-2 text-xs font-black text-amber-900 dark:text-amber-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enableCouponSkill}
                    onChange={(e) => setEnableCouponSkill(e.target.checked)}
                    className="rounded border-amber-400"
                  />
                  <span>
                    ⚡ Ativar Skill Executável: Criar Cupom Real (
                    {activeAgent.id === 'RECOVERY_AGENT' ? 'Resgate Multicaixa' : 'Fechamento Rápido'})
                  </span>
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
                      placeholder="Código (ex: RESGATE15)"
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

          {/* Executable Skill: 1-Click Auto-Join Affiliate Program */}
          {activeAgent.id === 'AFFILIATE_SCOUT_AGENT' && affiliatePrograms.length > 0 && (
            <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50 space-y-3">
              <label className="flex items-center gap-2 text-xs font-black text-emerald-900 dark:text-emerald-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableAffiliateJoinSkill}
                  onChange={(e) => setEnableAffiliateJoinSkill(e.target.checked)}
                  className="rounded border-emerald-400"
                />
                <span>
                  ⚡ Ativar Skill Executável: Afiliar-se Automaticamente e Gerar Link /r/CODIGO Real
                </span>
              </label>

              {enableAffiliateJoinSkill && (
                <div className="text-xs">
                  <select
                    value={selectedProgramId}
                    onChange={(e) => setSelectedProgramId(e.target.value)}
                    className="w-full rounded-lg border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900 px-3 py-2"
                  >
                    {affiliatePrograms.map((pg) => (
                      <option key={pg.id} value={pg.id}>
                        {pg.productTitle} — Comissão {pg.commissionPercentage}%
                        {pg.isOwnProduct ? ' (Produto Próprio)' : ''}
                      </option>
                    ))}
                  </select>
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
              {result.subAgentsMobilized && result.subAgentsMobilized.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-[10px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400">
                    👑 Equipa de Especialistas Mobilizada pelo Super Agente CEO:
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {result.subAgentsMobilized.map((sub) => (
                      <div
                        key={sub.id}
                        className="px-3 py-1.5 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/30 text-xs flex items-center gap-1.5 text-amber-950 dark:text-amber-200"
                      >
                        <span>{sub.emoji}</span>
                        <span className="font-bold">{sub.name}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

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

              <div className="relative p-5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm leading-relaxed whitespace-pre-line text-slate-800 dark:text-slate-200">
                <button
                  type="button"
                  onClick={handleCopyReply}
                  className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-orange-400 text-[11px] font-bold text-slate-600 dark:text-slate-300 transition"
                >
                  {copiedReply ? '✅ Copiado' : '📋 Copiar'}
                </button>
                <div className="pr-20">{result.reply}</div>
              </div>

              {/* 1-Click Execution Bar: WhatsApp + Apply Copy to Sales Page + Quick Launch */}
              <div className="p-4 rounded-2xl border border-orange-200 dark:border-orange-900/50 bg-orange-50/50 dark:bg-orange-950/20 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="text-[11px] font-black uppercase tracking-wider text-orange-800 dark:text-orange-300">
                    ⚡ Executar Ação Agora (1 Clique)
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="tel"
                      value={whatsAppPhone}
                      onChange={(e) => setWhatsAppPhone(e.target.value)}
                      placeholder="WhatsApp (opcional: 923...)"
                      className="w-44 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <button
                      type="button"
                      onClick={handleOpenWhatsApp}
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black shadow-sm transition"
                    >
                      📲 Abrir no WhatsApp
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-orange-200/70 dark:border-orange-900/40">
                  {creatorProducts.length > 0 && (
                    <>
                      <select
                        value={actionProductId}
                        onChange={(e) => setActionProductId(e.target.value)}
                        className="rounded-lg border border-orange-300 dark:border-orange-800 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs max-w-[220px]"
                      >
                        {creatorProducts.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.title}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={isApplyingCopy || !actionProductId}
                        onClick={() => void handleApplyCopyToSalesPage()}
                        className="px-3.5 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-black shadow-sm transition"
                      >
                        {isApplyingCopy ? 'Aplicando...' : '✍️ Aplicar Copy na Página de Vendas'}
                      </button>
                      <Link
                        href={`/dashboard/products/${actionProductId}/ai-studio?tab=WHITEBOARD&preset=hotplace8s`}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white text-xs font-bold transition"
                      >
                        🎬 Gerar Vídeo Capa 8s
                      </Link>
                      <Link
                        href={`/dashboard/products/${actionProductId}/sponsor`}
                        className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black transition"
                      >
                        🚀 Impulsionar 1.ª Página
                      </Link>
                    </>
                  )}
                  <Link
                    href="/dashboard/ai-studio"
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-orange-400 text-xs font-bold text-slate-700 dark:text-slate-200 transition"
                  >
                    ✨ Abrir Estúdio IA
                  </Link>
                </div>

                {applyCopyFeedback && (
                  <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold">{applyCopyFeedback.message}</span>
                    <div className="flex items-center gap-2">
                      {applyCopyFeedback.salesPageEditUrl && (
                        <Link
                          href={applyCopyFeedback.salesPageEditUrl}
                          className="underline font-black hover:text-emerald-600"
                        >
                          Editar Página →
                        </Link>
                      )}
                      {applyCopyFeedback.publicUrl && (
                        <Link
                          href={applyCopyFeedback.publicUrl}
                          target="_blank"
                          className="underline font-black hover:text-emerald-600"
                        >
                          Ver Pública ↗
                        </Link>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Persistent Mission History Panel */}
      </>
      )}

      {activeAgentsTab === 'HISTORY' && (
      <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-sm">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <span>🗂️</span>
              <span>Histórico de Missões &amp; Planos Executivos Salvos</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Todas as execuções do Super Agente CEO e especialistas ficam guardadas automaticamente na sua conta.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-300">
            {missionHistory.length} missão(ões) salva(s)
          </span>
        </div>

        {missionHistory.length === 0 ? (
          <div className="p-5 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500">
            Nenhuma missão guardada ainda. Execute o <strong>👑 Super Agente CEO</strong> ou qualquer especialista acima para arquivar o plano automaticamente.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {missionHistory.map((m) => (
              <div
                key={m.id}
                className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-col justify-between gap-3 hover:border-orange-300 dark:hover:border-orange-700 transition"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-slate-900 dark:text-white truncate">
                      {m.agent_emoji} {m.agent_name}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400 shrink-0">
                      {new Date(m.created_at).toLocaleDateString('pt-AO', {
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 line-clamp-2">
                    &ldquo;{m.prompt}&rdquo;
                  </p>
                  <p className="text-[11px] text-slate-500 line-clamp-2">{m.reply}</p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      handleLoadMission(m);
                      setActiveAgentsTab('TOP');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-bold transition"
                  >
                    Abrir Plano →
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteMission(m.id)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-200/80 dark:bg-slate-800 hover:bg-rose-100 dark:hover:bg-rose-950/60 text-slate-600 dark:text-slate-300 hover:text-rose-700 text-[11px] font-semibold transition"
                  >
                    🗑️ Apagar
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      )}
    </div>
  );
}
