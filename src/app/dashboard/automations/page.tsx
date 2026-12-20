'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import type {
  AutomationKey,
  AutomationRulesConfig,
  AffiliateTierConfig,
  AutomationRunResult,
} from '@/modules/automations/automation-engine';

interface AutomationRunLog {
  id: string;
  automation_key: AutomationKey;
  status: 'SUCCESS' | 'WARNING' | 'ERROR';
  items_processed: number;
  summary: string;
  created_at: string;
}

interface FlashDealItem {
  id: string;
  product_id: string;
  title: string;
  discount_percent: number;
  coupon_code: string;
  starts_at: string;
  ends_at: string;
  status: 'SCHEDULED' | 'ACTIVE' | 'ENDED' | 'CANCELED';
  products?: { title?: string } | null;
}

interface CreatorProduct {
  id: string;
  title: string;
  slug: string;
  status: string;
  product_type: string;
}

interface AutomationCardMeta {
  num: number;
  key: AutomationKey;
  ruleField: keyof AutomationRulesConfig;
  icon: string;
  title: string;
  category: string;
  description: string;
}

const AUTOMATION_CARDS: AutomationCardMeta[] = [
  {
    num: 1,
    key: 'CART_RECOVERY',
    ruleField: 'cart_recovery_enabled',
    icon: '🛒',
    title: 'Recuperação de Carrinho & Multicaixa',
    category: 'Vendas & Conversão',
    description: 'Detecta referências pendentes (>30 min) e envia link de pagamento + cupão automático de incentivo.',
  },
  {
    num: 2,
    key: 'POST_SALE_SEQUENCE',
    ruleField: 'post_sale_sequence_enabled',
    icon: '🎯',
    title: 'Sequência Pós-Venda (Dia 3 & Dia 7)',
    category: 'Vendas & Conversão',
    description: 'Pede avaliação 5⭐ no Dia 3 e recomenda outro produto teu (Upsell automático) no Dia 7.',
  },
  {
    num: 3,
    key: 'LICENSE_EXPIRY_ALERTS',
    ruleField: 'license_expiry_alerts_enabled',
    icon: '⏰',
    title: 'Alertas de Licenças SaaS a Expirar',
    category: 'SaaS & Cursos',
    description: 'Avisa compradores 7 dias antes do vencimento e actualiza chaves expiradas automaticamente.',
  },
  {
    num: 4,
    key: 'AI_LAUNCH_KIT',
    ruleField: 'ai_launch_kit_enabled',
    icon: '📣',
    title: 'Kit de Lançamento Automático por IA',
    category: 'IA & Suporte',
    description: 'Gera textos prontos para WhatsApp Status, Instagram, Facebook e Script para Afiliados em 1 clique.',
  },
  {
    num: 5,
    key: 'WEEKLY_DIGEST',
    ruleField: 'weekly_digest_enabled',
    icon: '📊',
    title: 'Resumo Semanal Executivo (Kz + IA)',
    category: 'IA & Suporte',
    description: 'Calcula vendas da semana em Kwanzas, licenças activas e 3 recomendações práticas para faturar mais.',
  },
  {
    num: 6,
    key: 'AI_SUPPORT_TRIAGE',
    ruleField: 'ai_support_triage_enabled',
    icon: '🎧',
    title: 'Triagem Automática de Suporte Nível 1',
    category: 'IA & Suporte',
    description: 'Responde automaticamente tickets de acesso, downloads e chaves de licença com os dados reais do cliente.',
  },
  {
    num: 7,
    key: 'REALTIME_SALE_ALERT',
    ruleField: 'realtime_sale_alert_enabled',
    icon: '🔔',
    title: 'Alerta Instantâneo de Venda (Plim)',
    category: 'Vendas & Conversão',
    description: 'Dispara notificação imediata na HOT-M e no teu Bot Telegram sempre que uma venda é aprovada.',
  },
  {
    num: 8,
    key: 'FLASH_DEALS',
    ruleField: 'flash_deals_enabled',
    icon: '⚡',
    title: 'Promoções Relâmpago Agendadas',
    category: 'Vendas & Conversão',
    description: 'Activa o cupão promocional na hora marcada e desactiva-o automaticamente quando o relógio acaba.',
  },
  {
    num: 9,
    key: 'AFFILIATE_TIERS',
    ruleField: 'affiliate_tiers_enabled',
    icon: '🏆',
    title: 'Comissões Progressivas de Afiliados',
    category: 'Afiliados & Ads',
    description: 'Promove automaticamente os teus melhores afiliados de Bronze → Prata → Ouro conforme batem metas.',
  },
  {
    num: 10,
    key: 'LMS_AUTO_CERTIFICATE',
    ruleField: 'lms_auto_certificate_enabled',
    icon: '🎓',
    title: 'Incentivo 50% & Certificado 100% LMS',
    category: 'SaaS & Cursos',
    description: 'Motiva alunos a meio do curso e notifica automaticamente a emissão do Certificado QR Code aos 100%.',
  },
  {
    num: 11,
    key: 'ANTI_ABUSE_RADAR',
    ruleField: 'anti_abuse_radar_enabled',
    icon: '🛡️',
    title: 'Radar de Qualidade & Anti-Abuso',
    category: 'Afiliados & Ads',
    description: 'Detecta produtos sem capa/entregável e chaves de licença saturadas no limite de dispositivos.',
  },
  {
    num: 12,
    key: 'ADS_AUTO_MANAGE',
    ruleField: 'ads_auto_manage_enabled',
    icon: '📈',
    title: 'Auto-Gestão HOT-M Ads (CTR & Pausa)',
    category: 'Afiliados & Ads',
    description: 'Pausa automaticamente campanhas vencidas e calcula o ranking CTR de retorno em tempo real.',
  },
];

export default function AutomationsHubPage() {
  const [rules, setRules] = useState<AutomationRulesConfig | null>(null);
  const [tiers, setTiers] = useState<AffiliateTierConfig | null>(null);
  const [runs, setRuns] = useState<AutomationRunLog[]>([]);
  const [flashDeals, setFlashDeals] = useState<FlashDealItem[]>([]);
  const [products, setProducts] = useState<CreatorProduct[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [runningKey, setRunningKey] = useState<string | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);
  const [activeAutoTab, setActiveAutoTab] = useState<'MOTORS' | 'CONFIG'>('MOTORS');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [lastResults, setLastResults] = useState<Record<string, AutomationRunResult>>({});

  // Interactive Launch Kit (#4)
  const [kitProductId, setKitProductId] = useState('');
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Interactive Flash Deal form (#8)
  const [dealProductId, setDealProductId] = useState('');
  const [dealDiscount, setDealDiscount] = useState('20');
  const [dealCoupon, setDealCoupon] = useState('FLASH20');
  const [dealHours, setDealHours] = useState('48');

  const loadAll = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/v1/automations');
      const data = await res.json();
      if (res.ok) {
        setRules(data.rules);
        setTiers(data.affiliateTiers);
        setRuns(data.runs || []);
        setFlashDeals(data.flashDeals || []);
        setProducts(data.products || []);
        if (!kitProductId && data.products?.[0]?.id) setKitProductId(data.products[0].id);
        if (!dealProductId && data.products?.[0]?.id) setDealProductId(data.products[0].id);
      } else {
        setBanner({ type: 'err', text: data.error || 'Erro ao carregar Central de Automações' });
      }
    } catch {
      setBanner({ type: 'err', text: 'Falha de ligação ao servidor.' });
    } finally {
      setIsLoading(false);
    }
  }, [kitProductId, dealProductId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function toggleRule(field: keyof AutomationRulesConfig, nextValue: boolean) {
    if (!rules) return;
    const updated = { ...rules, [field]: nextValue };
    setRules(updated);
    try {
      const res = await fetch('/api/v1/automations', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rules: { [field]: nextValue } }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setBanner({ type: 'err', text: d.error || 'Erro ao guardar estado da automação.' });
      }
    } catch {
      setBanner({ type: 'err', text: 'Erro de rede ao guardar automação.' });
    }
  }

  async function saveAdvancedConfig() {
    if (!rules || !tiers) return;
    setSavingConfig(true);
    setBanner(null);
    try {
      const res = await fetch('/api/v1/automations', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rules: {
            cart_recovery_coupon_pct: rules.cart_recovery_coupon_pct,
            telegram_bot_token: rules.telegram_bot_token || null,
            telegram_chat_id: rules.telegram_chat_id || null,
            whatsapp_alert_phone: rules.whatsapp_alert_phone || null,
          },
          affiliateTiers: {
            bronze_pct: tiers.bronze_pct,
            silver_min_sales: tiers.silver_min_sales,
            silver_pct: tiers.silver_pct,
            gold_min_sales: tiers.gold_min_sales,
            gold_pct: tiers.gold_pct,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao guardar configurações');
      setBanner({ type: 'ok', text: '✅ Configurações de Telegram, WhatsApp, Cupão e Níveis de Afiliados guardadas!' });
    } catch (err: unknown) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao guardar configurações' });
    } finally {
      setSavingConfig(false);
    }
  }

  async function runOne(key: AutomationKey) {
    setRunningKey(key);
    setBanner(null);
    try {
      const res = await fetch('/api/v1/automations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          automationKey: key,
          productId: key === 'AI_LAUNCH_KIT' ? kitProductId : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao executar automação');
      if (data.result) {
        setLastResults((prev) => ({ ...prev, [key]: data.result }));
        setBanner({ type: 'ok', text: `⚡ ${data.result.summary}` });
      }
      await loadAll();
    } catch (err: unknown) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao executar automação' });
    } finally {
      setRunningKey(null);
    }
  }

  async function runAll() {
    setRunningKey('RUN_ALL');
    setBanner(null);
    try {
      const res = await fetch('/api/v1/automations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'RUN_ALL' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao executar suite completa');
      const list = (data.results || []) as AutomationRunResult[];
      const map: Record<string, AutomationRunResult> = {};
      for (const r of list) map[r.automationKey] = r;
      setLastResults((prev) => ({ ...prev, ...map }));
      setBanner({
        type: 'ok',
        text: `🚀 Suite concluída! ${list.length} automações executadas com sucesso.`,
      });
      await loadAll();
    } catch (err: unknown) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao executar automações' });
    } finally {
      setRunningKey(null);
    }
  }

  async function handleCreateFlashDeal(e: React.FormEvent) {
    e.preventDefault();
    if (!dealProductId) return;
    setRunningKey('CREATE_FLASH_DEAL');
    setBanner(null);
    try {
      const hours = Math.max(1, Number(dealHours) || 48);
      const startsAt = new Date().toISOString();
      const endsAt = new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();

      const res = await fetch('/api/v1/automations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'CREATE_FLASH_DEAL',
          productId: dealProductId,
          discountPercent: Number(dealDiscount) || 20,
          couponCode: dealCoupon,
          startsAt,
          endsAt,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao agendar Flash Deal');
      setBanner({ type: 'ok', text: `⚡ Promoção Relâmpago ${dealCoupon.toUpperCase()} activada por ${hours}h!` });
      await loadAll();
    } catch (err: unknown) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao agendar promoção' });
    } finally {
      setRunningKey(null);
    }
  }

  async function cancelFlashDeal(id: string) {
    await fetch(`/api/v1/automations?flashDealId=${encodeURIComponent(id)}`, { method: 'DELETE' });
    await loadAll();
  }

  function copyText(id: string, text: string) {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedField(id);
    setTimeout(() => setCopiedField(null), 2000);
  }

  const activeTotal = rules
    ? AUTOMATION_CARDS.filter((c) => Boolean(rules[c.ruleField])).length
    : 0;

  const launchKitDetails = lastResults.AI_LAUNCH_KIT?.details as
    | {
        productTitle?: string;
        kit?: {
          whatsappStatus: string;
          instagramCaption: string;
          facebookPost: string;
          affiliateKit: string;
        };
      }
    | undefined;

  const weeklyDetails = lastResults.WEEKLY_DIGEST?.details as
    | {
        weeklySalesCount?: number;
        weeklyRevenueAoa?: number;
        publishedCount?: number;
        activeLicenses?: number;
        recommendations?: string[];
      }
    | undefined;

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 pb-24 space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <Link href="/dashboard" className="text-xs text-orange-600 font-semibold hover:underline">
            &larr; Voltar ao Painel
          </Link>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight mt-1">
            ⚡ Central de Automações HOT-M (12 Motores)
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Activa, configura e executa em 1 clique as 12 automações de vendas, SaaS, IA, afiliados, cursos e publicidade.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/dashboard/agents"
            className="px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            🤖 Agentes IA (12)
          </Link>
          <button
            type="button"
            disabled={runningKey !== null || isLoading}
            onClick={() => void runAll()}
            className="px-5 py-3 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white text-sm font-black shadow-md disabled:opacity-50 transition"
          >
            {runningKey === 'RUN_ALL' ? '⏳ A executar todas...' : '⚡ Executar Todas Agora'}
          </button>
        </div>
      </div>

      {/* Navegação Simplificada em 2 Abas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1.5 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setActiveAutoTab('MOTORS')}
          className={`py-2.5 px-4 rounded-xl text-xs font-black transition ${
            activeAutoTab === 'MOTORS'
              ? 'bg-orange-600 text-white shadow-md'
              : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
          }`}
        >
          ⚡ 1. Motores de Automação (12)
        </button>
        <button
          type="button"
          onClick={() => setActiveAutoTab('CONFIG')}
          className={`py-2.5 px-4 rounded-xl text-xs font-black transition ${
            activeAutoTab === 'CONFIG'
              ? 'bg-orange-600 text-white shadow-md'
              : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
          }`}
        >
          ⚙️ 2. Flash Deals, Configurações &amp; Histórico ({runs.length})
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-xs font-bold text-slate-500 uppercase">Automações Activas</div>
          <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
            {activeTotal} / 12
          </div>
        </div>
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-xs font-bold text-slate-500 uppercase">Execuções Registadas</div>
          <div className="text-2xl font-black mt-1">{runs.length}</div>
        </div>
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-xs font-bold text-slate-500 uppercase">Flash Deals Activos</div>
          <div className="text-2xl font-black text-orange-600 mt-1">
            {flashDeals.filter((d) => d.status === 'ACTIVE').length}
          </div>
        </div>
      </div>

      {banner && (
        <div
          className={`p-4 rounded-xl text-sm font-semibold border ${
            banner.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* 12 Automation Cards Grid (Aba 1) */}
      {activeAutoTab === 'MOTORS' && (
      <div className="space-y-4">
        <div className="flex flex-wrap gap-1.5 text-xs">
          {[
            { id: 'ALL', label: 'Todas (12)' },
            { id: 'Vendas & Conversão', label: '💰 Vendas & Conversão' },
            { id: 'IA & Suporte', label: '🤖 IA & Suporte' },
            { id: 'SaaS & Cursos', label: '🔑 SaaS & Cursos' },
            { id: 'Afiliados & Ads', label: '🤝 Afiliados & Ads' },
          ].map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryFilter(cat.id)}
              className={`px-3 py-1.5 rounded-xl font-bold transition ${
                categoryFilter === cat.id
                  ? 'bg-orange-600 text-white shadow-xs'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-orange-400'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

      {isLoading ? (
        <div className="p-12 text-center text-sm text-slate-500">A carregar os 12 motores de automação...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {AUTOMATION_CARDS.filter(
            (card) => categoryFilter === 'ALL' || card.category === categoryFilter
          ).map((card) => {
            const enabled = rules ? Boolean(rules[card.ruleField]) : true;
            const last = lastResults[card.key];
            return (
              <div
                key={card.key}
                className={`p-5 rounded-2xl border flex flex-col justify-between gap-4 transition ${
                  enabled
                    ? 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs'
                    : 'border-slate-200/60 dark:border-slate-800/60 bg-slate-50/70 dark:bg-slate-950/50 opacity-75'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xl">{card.icon}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        #{card.num} &bull; {card.category}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void toggleRule(card.ruleField, !enabled)}
                      className={`px-2.5 py-1 rounded-full text-[10px] font-black transition ${
                        enabled
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-300 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {enabled ? 'ON' : 'OFF'}
                    </button>
                  </div>

                  <h3 className="font-black text-sm text-slate-900 dark:text-white">{card.title}</h3>
                  <p className="text-xs text-slate-500 leading-relaxed">{card.description}</p>

                  {last && (
                    <div className="p-2.5 rounded-lg bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                      {last.summary}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={runningKey !== null}
                  onClick={() => void runOne(card.key)}
                  className="w-full py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold transition disabled:opacity-50"
                >
                  {runningKey === card.key ? '⏳ A executar...' : '▶ Executar Agora'}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Interactive Panel #4 — AI Launch Kit */}
      <div className="p-6 rounded-2xl border border-indigo-200 dark:border-indigo-900/60 bg-white dark:bg-slate-900 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-black text-base">📣 #4 Gerador de Kit de Lançamento IA (1 Clique)</h2>
            <p className="text-xs text-slate-500">
              Escolhe qualquer produto teu para gerar textos prontos para WhatsApp Status, Instagram, Facebook e Afiliados.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={kitProductId}
              onChange={(e) => setKitProductId(e.target.value)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-semibold"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={runningKey !== null || !kitProductId}
              onClick={() => void runOne('AI_LAUNCH_KIT')}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black disabled:opacity-50"
            >
              {runningKey === 'AI_LAUNCH_KIT' ? '✨ A gerar...' : '✨ Gerar Kit Agora'}
            </button>
          </div>
        </div>

        {launchKitDetails?.kit && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
            {[
              { id: 'wa', label: '💬 WhatsApp Status', text: launchKitDetails.kit.whatsappStatus },
              { id: 'ig', label: '📸 Instagram', text: launchKitDetails.kit.instagramCaption },
              { id: 'fb', label: '📘 Facebook', text: launchKitDetails.kit.facebookPost },
              { id: 'af', label: '🤝 Script para Afiliados', text: launchKitDetails.kit.affiliateKit },
            ].map((item) => (
              <div
                key={item.id}
                className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black">{item.label}</span>
                  <button
                    type="button"
                    onClick={() => copyText(item.id, item.text)}
                    className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[10px] font-bold"
                  >
                    {copiedField === item.id ? '✅ Copiado!' : '📋 Copiar'}
                  </button>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                  {item.text}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Interactive Panel #5 — Weekly Digest Result */}
      {weeklyDetails && (
        <div className="p-6 rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20 space-y-3">
          <h2 className="font-black text-base">📊 #5 Relatório Semanal Executivo</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500 font-bold">Vendas (7d)</div>
              <div className="text-lg font-black">{weeklyDetails.weeklySalesCount ?? 0}</div>
            </div>
            <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500 font-bold">Receita (7d)</div>
              <div className="text-lg font-black text-emerald-600">
                {(weeklyDetails.weeklyRevenueAoa ?? 0).toLocaleString('pt-AO')} Kz
              </div>
            </div>
            <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500 font-bold">Publicados</div>
              <div className="text-lg font-black">{weeklyDetails.publishedCount ?? 0}</div>
            </div>
            <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500 font-bold">Licenças Activas</div>
              <div className="text-lg font-black">{weeklyDetails.activeLicenses ?? 0}</div>
            </div>
          </div>
          {weeklyDetails.recommendations && (
            <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-disc pl-5">
              {weeklyDetails.recommendations.map((rec, i) => (
                <li key={i}>{rec}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Interactive Panel #8 — Flash Deals Scheduler (Aba 2) */}
      </div>
      )}

      {activeAutoTab === 'CONFIG' && (
      <div className="space-y-6">
      <div className="p-6 rounded-2xl border border-orange-200 dark:border-orange-900/60 bg-white dark:bg-slate-900 space-y-4">
        <h2 className="font-black text-base">⚡ #8 Agendar Promoção Relâmpago Automática (Flash Deal)</h2>
        <form onSubmit={handleCreateFlashDeal} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <select
            value={dealProductId}
            onChange={(e) => setDealProductId(e.target.value)}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-semibold lg:col-span-2"
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={dealCoupon}
            onChange={(e) => setDealCoupon(e.target.value)}
            placeholder="Cupão (ex: FLASH20)"
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-xs font-mono uppercase"
          />
          <div className="flex gap-2">
            <input
              type="number"
              min="5"
              max="80"
              value={dealDiscount}
              onChange={(e) => setDealDiscount(e.target.value)}
              placeholder="% OFF"
              className="w-1/2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-2 text-xs"
            />
            <input
              type="number"
              min="1"
              max="168"
              value={dealHours}
              onChange={(e) => setDealHours(e.target.value)}
              placeholder="Horas"
              className="w-1/2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-2 text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={runningKey !== null || !dealProductId}
            className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-black disabled:opacity-50"
          >
            ⚡ Activar Agora
          </button>
        </form>

        {flashDeals.length > 0 && (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800 pt-2">
            {flashDeals.map((d) => (
              <div key={d.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <strong className="text-slate-900 dark:text-white">{d.products?.title || d.title}</strong> &bull;{' '}
                  <code className="px-1.5 py-0.5 rounded bg-orange-100 dark:bg-orange-950 text-orange-700 dark:text-orange-300 font-bold">
                    {d.coupon_code} ({d.discount_percent}% OFF)
                  </code>{' '}
                  &bull; <span className="font-bold">{d.status}</span>
                </div>
                {(d.status === 'ACTIVE' || d.status === 'SCHEDULED') && (
                  <button
                    type="button"
                    onClick={() => void cancelFlashDeal(d.id)}
                    className="text-rose-600 hover:underline font-bold"
                  >
                    Cancelar
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Advanced Config (#1 Coupon, #7 Telegram/WhatsApp, #9 Affiliate Tiers) */}
      {rules && tiers && (
        <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-black text-base">⚙️ Configurações Avançadas (#1, #7 e #9)</h2>
            <button
              type="button"
              disabled={savingConfig}
              onClick={() => void saveAdvancedConfig()}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black disabled:opacity-50"
            >
              {savingConfig ? 'A guardar...' : '💾 Guardar Configurações'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block font-bold text-slate-500 mb-1">🛒 #1 Cupão Recuperação (%)</label>
              <input
                type="number"
                min="0"
                max="80"
                value={rules.cart_recovery_coupon_pct}
                onChange={(e) => setRules({ ...rules, cart_recovery_coupon_pct: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-500 mb-1">🔔 #7 Telegram Bot Token</label>
              <input
                type="password"
                value={rules.telegram_bot_token || ''}
                onChange={(e) => setRules({ ...rules, telegram_bot_token: e.target.value })}
                placeholder="123456:ABC-DEF..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-500 mb-1">🔔 #7 Telegram Chat ID</label>
              <input
                type="text"
                value={rules.telegram_chat_id || ''}
                onChange={(e) => setRules({ ...rules, telegram_chat_id: e.target.value })}
                placeholder="Ex: 987654321"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-500 mb-1">💬 #7 WhatsApp Alertas</label>
              <input
                type="text"
                value={rules.whatsapp_alert_phone || ''}
                onChange={(e) => setRules({ ...rules, whatsapp_alert_phone: e.target.value })}
                placeholder="Ex: 244923000000"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="p-3 rounded-xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/50 space-y-1.5">
              <div className="font-black text-amber-800 dark:text-amber-300">🥉 #9 Afiliado Bronze (%)</div>
              <input
                type="number"
                min="5"
                max="80"
                value={tiers.bronze_pct}
                onChange={(e) => setTiers({ ...tiers, bronze_pct: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
              />
            </div>
            <div className="p-3 rounded-xl bg-slate-100/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-1.5">
              <div className="font-black">🥈 #9 Prata (vendas / %)</div>
              <div className="flex gap-2">
                <input
                  type="number"
                  min="1"
                  value={tiers.silver_min_sales}
                  onChange={(e) => setTiers({ ...tiers, silver_min_sales: Number(e.target.value) })}
                  className="w-1/2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
                />
                <input
                  type="number"
                  min="5"
                  max="80"
                  value={tiers.silver_pct}
                  onChange={(e) => setTiers({ ...tiers, silver_pct: Number(e.target.value) })}
                  className="w-1/2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
                />
              </div>
            </div>
            <div className="p-3 rounded-xl bg-yellow-50/60 dark:bg-yellow-950/20 border border-yellow-300/70 dark:border-yellow-900/50 space-y-1.5">
              <div className="font-black text-yellow-800 dark:text-yellow-300">🥇 #9 Ouro (vendas / %)</div>
              <div className="flex gap-2">
                <input
                  type="number"
                  min="2"
                  value={tiers.gold_min_sales}
                  onChange={(e) => setTiers({ ...tiers, gold_min_sales: Number(e.target.value) })}
                  className="w-1/2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
                />
                <input
                  type="number"
                  min="5"
                  max="85"
                  value={tiers.gold_pct}
                  onChange={(e) => setTiers({ ...tiers, gold_pct: Number(e.target.value) })}
                  className="w-1/2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Recent Automation Runs Log */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-black text-sm">
          📜 Histórico de Execuções Recentes ({runs.length})
        </div>
        {runs.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            Clique em &ldquo;⚡ Executar Todas Agora&rdquo; para ver o histórico ao vivo aqui.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {runs.slice(0, 12).map((run) => (
              <div key={run.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="space-y-0.5">
                  <span className="font-black text-slate-900 dark:text-white mr-2">{run.automation_key}</span>
                  <span className="text-slate-600 dark:text-slate-300">{run.summary}</span>
                </div>
                <span className="text-[11px] text-slate-400">
                  {new Date(run.created_at).toLocaleString('pt-AO')}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
      </div>
      )}
    </div>
  );
}
