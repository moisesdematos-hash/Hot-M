'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import AiHealthAdminPanel from '@/components/admin/AiHealthAdminPanel';
import AdminTrustSettingsPanel from '@/components/admin/AdminTrustSettingsPanel';
import AdminAdsPanel from '@/components/admin/AdminAdsPanel';

interface PlatformMetrics {
  totalOrders: number;
  paidOrders: number;
  gmvByCurrency: Record<string, string>;
  totalUsers: number;
  creatorsCount: number;
  pendingWithdrawalsCount: number;
  pendingWithdrawalsAmountMinor: string;
  openTicketsCount: number;
  platformFeePercent: number;
}

interface AdminUser {
  id: string;
  fullName: string;
  email: string;
  role: string;
  roles?: string[];
  createdAt: string;
}

interface PlatformSetting {
  key: string;
  value: unknown;
  description: string | null;
  updatedAt: string;
}

interface AdminWithdrawal {
  id: string;
  userId: string;
  currency: string;
  amount: string;
  status: string;
  referenceCode?: string | null;
  payoutReference?: string | null;
  rejectionReason?: string | null;
  requestedAt: string;
  method?: {
    bank_name?: string;
    account_number?: string;
    holder_name?: string;
    iban?: string;
    account_holder_name?: string;
  } | null;
}

interface AdminRefund {
  id: string;
  orderId?: string;
  order_id?: string;
  reason?: string;
  status: string;
  createdAt?: string;
  created_at?: string;
}

interface AdminRankedProduct {
  rank: number;
  id: string;
  title: string;
  slug: string;
  productType: string;
  isSaas: boolean;
  status: string;
  creatorName: string;
  creatorEmail: string;
  salesCount: number;
  refundCount: number;
  revenueMajor: string;
  temperature: number;
  rating: number;
  reviewCount: number;
  blueprintScore: number;
  affiliateCommissionPercent: number;
}

interface AdminAuditLog {
  id: string;
  actorId: string | null;
  actorRole: string | null;
  action: string;
  entity: string;
  entityId: string;
  reason: string | null;
  createdAt: string;
}

type AdminTab =
  | 'METRICS'
  | 'ADS'
  | 'RANKING'
  | 'USERS'
  | 'WITHDRAWALS'
  | 'REFUNDS'
  | 'SETTINGS'
  | 'AUDIT';

export default function AdminOperationsPage() {
  const [sessionUserId, setSessionUserId] = useState<string | null>(null);
  const [sessionRoles, setSessionRoles] = useState<string[]>([]);
  const [accessDenied, setAccessDenied] = useState(false);

  const [metrics, setMetrics] = useState<PlatformMetrics | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [settings, setSettings] = useState<PlatformSetting[]>([]);
  const [withdrawals, setWithdrawals] = useState<AdminWithdrawal[]>([]);
  const [refunds, setRefunds] = useState<AdminRefund[]>([]);
  const [rankedProducts, setRankedProducts] = useState<AdminRankedProduct[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);

  const [userSearch, setUserSearch] = useState('');
  const [activeTab, setActiveTab] = useState<AdminTab>('METRICS');
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Role edit modal
  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null);
  const [newRole, setNewRole] = useState('BUYER');
  const [isUpdatingRole, setIsUpdatingRole] = useState(false);

  // AI Credits grant modal
  const [creditTargetUser, setCreditTargetUser] = useState<AdminUser | null>(null);
  const [creditAmount, setCreditAmount] = useState(100);
  const [creditReason, setCreditReason] = useState('BÓNUS ADMIN HOT-M');
  const [isGrantingCredits, setIsGrantingCredits] = useState(false);

  // Inline Settings editor
  const [editingSetting, setEditingSetting] = useState<PlatformSetting | null>(null);
  const [editingSettingRaw, setEditingSettingRaw] = useState('');
  const [isSavingSetting, setIsSavingSetting] = useState(false);

  const isSuperAdmin = sessionRoles.includes('SUPER_ADMIN');
  const isFullAdmin = sessionRoles.includes('ADMIN') || isSuperAdmin;

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const sessionRes = await fetch('/api/v1/auth/session');
      if (!sessionRes.ok) {
        setAccessDenied(true);
        setIsLoading(false);
        return;
      }
      const sessionData = await sessionRes.json();
      const roles: string[] = Array.isArray(sessionData?.user?.roles)
        ? sessionData.user.roles
        : [];
      setSessionUserId(sessionData?.user?.id || null);
      setSessionRoles(roles);

      const allowed = roles.some((r) => ['ADMIN', 'SUPER_ADMIN', 'FINANCE'].includes(r));
      if (!allowed) {
        setAccessDenied(true);
        setIsLoading(false);
        return;
      }
      setAccessDenied(false);

      const [metricsRes, usersRes, settingsRes, wdRes, refRes, rankRes, auditRes] =
        await Promise.all([
          fetch('/api/v1/admin/analytics'),
          fetch(`/api/v1/admin/users${userSearch ? `?search=${encodeURIComponent(userSearch)}` : ''}`),
          fetch('/api/v1/admin/settings'),
          fetch('/api/v1/finance/withdrawals?scope=admin'),
          fetch('/api/v1/finance/refunds'),
          fetch('/api/v1/admin/products-ranking'),
          fetch('/api/v1/admin/audit-logs?limit=50'),
        ]);

      const metricsData = await metricsRes.json().catch(() => ({}));
      const usersData = await usersRes.json().catch(() => ({}));
      const settingsData = await settingsRes.json().catch(() => ({}));
      const wdData = await wdRes.json().catch(() => ({}));
      const refData = await refRes.json().catch(() => ({}));
      const rankData = await rankRes.json().catch(() => ({}));
      const auditData = await auditRes.json().catch(() => ({}));

      if (metricsRes.ok) setMetrics(metricsData.metrics);
      else if (metricsRes.status !== 403) setError(metricsData.error || 'Erro ao carregar métricas');

      if (usersRes.ok) setUsers(usersData.users || []);
      if (settingsRes.ok) setSettings(settingsData.settings || []);
      if (wdRes.ok) setWithdrawals(wdData.withdrawals || []);
      if (refRes.ok) setRefunds(refData.refundRequests || []);
      if (rankRes.ok) setRankedProducts(rankData.products || []);
      if (auditRes.ok) setAuditLogs(auditData.logs || []);
    } catch {
      setError('Falha de comunicação com o servidor de administração');
    } finally {
      setIsLoading(false);
    }
  }, [userSearch]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleWithdrawalAction = async (id: string, action: 'approve' | 'reject') => {
    let reason: string | undefined;
    if (action === 'reject') {
      reason = prompt('Motivo da rejeição do saque:') || undefined;
      if (!reason) return;
    } else if (!confirm('Confirmar aprovação e liquidação deste saque?')) {
      return;
    }

    setProcessingId(id);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/v1/finance/withdrawals/${id}/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(action === 'reject' ? { reason } : {}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao processar saque');
      setSuccess(
        action === 'approve' ? '✅ Saque aprovado e liquidado!' : '❌ Saque rejeitado e saldo estornado.'
      );
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao processar saque');
    } finally {
      setProcessingId(null);
    }
  };

  const handleRefundAction = async (id: string, action: 'approve' | 'reject') => {
    let reason: string | undefined;
    if (action === 'reject') {
      reason = prompt('Motivo da rejeição do reembolso:') || undefined;
      if (!reason) return;
    } else if (!confirm('Confirmar aprovação deste reembolso (estorna ledger e revoga acesso)?')) {
      return;
    }

    setProcessingId(id);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/v1/finance/refunds/${id}/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(action === 'reject' ? { reason } : {}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao processar reembolso');
      setSuccess(action === 'approve' ? '✅ Reembolso aprovado!' : '❌ Reembolso rejeitado.');
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao processar reembolso');
    } finally {
      setProcessingId(null);
    }
  };

  const handleModerateProduct = async (
    product: AdminRankedProduct,
    nextStatus: 'PUBLISHED' | 'SUSPENDED'
  ) => {
    const label = nextStatus === 'SUSPENDED' ? 'SUSPENDER do Hotplace' : 'PUBLICAR no Hotplace';
    if (!confirm(`Confirmar: deseja ${label} o produto "${product.title}"?`)) return;

    setProcessingId(product.id);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/v1/products/${product.id}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: nextStatus,
          reason: `Moderação Admin (${nextStatus})`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao moderar produto');
      setSuccess(
        nextStatus === 'SUSPENDED'
          ? `🛑 Produto "${product.title}" suspenso por moderação Admin.`
          : `🚀 Produto "${product.title}" publicado no Hotplace!`
      );
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao moderar produto');
    } finally {
      setProcessingId(null);
    }
  };

  const handleUpdateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;

    setIsUpdatingRole(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/v1/admin/users/${selectedUser.id}/role`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: newRole }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao atualizar papel');

      setSuccess(`✅ Papel de ${selectedUser.fullName || selectedUser.email} atualizado para ${newRole}!`);
      setSelectedUser(null);
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro na operação');
    } finally {
      setIsUpdatingRole(false);
    }
  };

  const handleGrantCredits = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!creditTargetUser) return;

    setIsGrantingCredits(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch('/api/v1/ai-studio/credits/grant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: creditTargetUser.id,
          amount: Number(creditAmount),
          reason: creditReason.trim() || 'ADMIN_BONUS',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao atribuir créditos IA');
      setSuccess(
        `⚡ +${creditAmount} créditos IA atribuídos a ${creditTargetUser.fullName || creditTargetUser.email}!`
      );
      setCreditTargetUser(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao conceder créditos IA');
    } finally {
      setIsGrantingCredits(false);
    }
  };

  const handleSaveSetting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSetting) return;

    setIsSavingSetting(true);
    setError(null);
    setSuccess(null);
    try {
      let parsedValue: unknown = editingSettingRaw.trim();
      if (parsedValue === 'true') parsedValue = true;
      else if (parsedValue === 'false') parsedValue = false;
      else if (parsedValue !== '' && !Number.isNaN(Number(parsedValue))) {
        parsedValue = Number(parsedValue);
      } else {
        try {
          parsedValue = JSON.parse(editingSettingRaw);
        } catch {
          parsedValue = editingSettingRaw.trim();
        }
      }

      const res = await fetch('/api/v1/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: editingSetting.key,
          value: parsedValue,
          description: editingSetting.description || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao atualizar parâmetro');

      setSuccess(`✅ Parâmetro "${editingSetting.key}" atualizado para ${JSON.stringify(parsedValue)}!`);
      setEditingSetting(null);
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao guardar parâmetro');
    } finally {
      setIsSavingSetting(false);
    }
  };

  const conversionRate =
    metrics && metrics.totalOrders > 0
      ? Math.round((metrics.paidOrders / metrics.totalOrders) * 100)
      : 0;

  if (accessDenied) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl border border-rose-500/30 bg-slate-900/90 p-8 text-center space-y-4 shadow-2xl">
          <div className="w-16 h-16 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center text-3xl mx-auto">
            🛡️
          </div>
          <span className="inline-block px-3 py-1 rounded-full bg-rose-500/15 text-rose-300 text-[10px] font-black uppercase tracking-wider">
            Erro 403 • Acesso Restrito
          </span>
          <h1 className="text-xl font-black text-white">Área Exclusiva da Administração HOT-M</h1>
          <p className="text-xs text-slate-400 leading-relaxed">
            Apenas utilizadores autorizados com papel <strong>SUPER_ADMIN</strong>, <strong>ADMIN</strong> ou{' '}
            <strong>FINANCE</strong> podem aceder ao Centro de Comando e Governança Global.
          </p>
          <div className="pt-2 flex justify-center gap-3">
            <Link
              href="/dashboard"
              className="px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-black transition"
            >
              ← Voltar ao Painel do Produtor
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 relative overflow-hidden">
      {/* Futuristic Ambient Glow */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_rgba(56,189,248,0.14),_transparent_45%),radial-gradient(ellipse_at_bottom_left,_rgba(249,115,22,0.12),_transparent_45%)]" />

      <div className="relative max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        {/* Command Center Header */}
        <div className="rounded-3xl border border-slate-800/80 bg-slate-900/70 backdrop-blur-xl p-6 shadow-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Link href="/dashboard" className="hover:text-cyan-400 transition">
                Painel
              </Link>
              <span>/</span>
              <span className="text-cyan-400 font-bold tracking-wide uppercase">HOT-M Command Center</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight bg-gradient-to-r from-white via-cyan-200 to-orange-300 bg-clip-text text-transparent">
              Centro de Comando &amp; Governança Global
            </h1>
            <p className="text-xs sm:text-sm text-slate-400">
              Telemetria de liquidez em tempo real, governança RBAC, liquidação de saques e auditoria de reembolsos.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              Ledger Operacional
            </span>
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-amber-500/15 border border-amber-500/30 text-amber-300">
              🛡️ {isSuperAdmin ? 'SuperAdmin RBAC' : isFullAdmin ? 'Admin RBAC' : 'Finance RBAC'}
            </span>
            <button
              type="button"
              onClick={() => void loadData()}
              className="px-3.5 py-1.5 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 transition"
            >
              ↻ Atualizar
            </button>
          </div>
        </div>

        {/* Alerts */}
        {error && (
          <div className="p-4 rounded-2xl bg-rose-950/70 border border-rose-500/40 text-rose-200 text-sm flex items-center justify-between">
            <span>⚠️ {error}</span>
            <button onClick={() => setError(null)} className="font-bold ml-2">✕</button>
          </div>
        )}
        {success && (
          <div className="p-4 rounded-2xl bg-emerald-950/70 border border-emerald-500/40 text-emerald-200 text-sm flex items-center justify-between">
            <span>{success}</span>
            <button onClick={() => setSuccess(null)} className="font-bold ml-2">✕</button>
          </div>
        )}

        {/* 4 Macro-Áreas Executivas + Sub-abas contextuais */}
        {(() => {
          const macroGroups = [
            {
              id: 'OVERVIEW',
              label: '📊 Visão & IA',
              tabs: [{ id: 'METRICS' as const, label: '📊 Telemetria & Nuvens IA' }],
            },
            {
              id: 'FINANCE',
              label: `💰 Financeiro (${withdrawals.length + refunds.length})`,
              tabs: [
                { id: 'WITHDRAWALS' as const, label: `💸 Saques (${withdrawals.length})` },
                { id: 'REFUNDS' as const, label: `↩️ Reembolsos (${refunds.length})` },
              ],
            },
            {
              id: 'MARKETPLACE',
              label: `🏪 Comunidade & Loja (${users.length})`,
              tabs: [
                { id: 'USERS' as const, label: `👥 Utilizadores (${users.length})` },
                { id: 'RANKING' as const, label: `🏆 Ranking (${rankedProducts.length})` },
                { id: 'ADS' as const, label: '📣 Publicidade (Ads)' },
              ],
            },
            {
              id: 'SYSTEM',
              label: '🛡️ Sistema',
              tabs: [
                { id: 'AUDIT' as const, label: `🛡️ Auditoria (${auditLogs.length})` },
                { id: 'SETTINGS' as const, label: '⚙️ Parâmetros Globais' },
              ],
            },
          ];

          const activeGroup =
            macroGroups.find((g) => g.tabs.some((t) => t.id === activeTab)) || macroGroups[0]!;

          return (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 p-1.5 rounded-2xl bg-slate-900/80 border border-slate-800/80 backdrop-blur-md">
                {macroGroups.map((group) => {
                  const isGroupActive = group.id === activeGroup.id;
                  return (
                    <button
                      key={group.id}
                      type="button"
                      onClick={() => {
                        const first = group.tabs[0];
                        if (first) setActiveTab(first.id);
                      }}
                      className={`h-11 px-4 rounded-xl text-xs font-black whitespace-nowrap transition flex items-center justify-center ${
                        isGroupActive
                          ? 'bg-gradient-to-r from-cyan-600 to-indigo-600 text-white shadow-lg shadow-cyan-500/20'
                          : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
                      }`}
                    >
                      {group.label}
                    </button>
                  );
                })}
              </div>

              {activeGroup.tabs.length > 1 && (
                <div className="flex flex-wrap items-center gap-2">
                  {activeGroup.tabs.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                        activeTab === tab.id
                          ? 'bg-cyan-500/20 border border-cyan-500/50 text-cyan-300'
                          : 'bg-slate-900/60 border border-slate-800 text-slate-400 hover:text-white hover:border-slate-700'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })()}

        {isLoading ? (
          <div className="text-center py-20 text-cyan-400 text-sm animate-pulse font-mono">
            A sincronizar telemetria do ecossistema HOT-M...
          </div>
        ) : activeTab === 'METRICS' ? (
          <div className="space-y-6">
            {/* Primary Neon KPI Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 border-t-2 border-t-cyan-500 shadow-xl space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">GMV (Kwanza AOA)</span>
                  <span className="text-cyan-400 text-sm">🇦🇴</span>
                </div>
                <div className="text-3xl font-black text-white tracking-tight">
                  {metrics?.gmvByCurrency['AOA'] || '0.00'} <span className="text-sm text-cyan-400">Kz</span>
                </div>
                <p className="text-[11px] text-slate-400">Volume bruto transacionado local</p>
              </div>

              <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 border-t-2 border-t-emerald-500 shadow-xl space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">GMV (USD / EUR / BRL)</span>
                  <span className="text-emerald-400 text-sm">🌍</span>
                </div>
                <div className="text-3xl font-black text-white tracking-tight">
                  ${metrics?.gmvByCurrency['USD'] || '0.00'}
                </div>
                <p className="text-[11px] text-slate-400">
                  EUR €{metrics?.gmvByCurrency['EUR'] || '0.00'} • BRL R${metrics?.gmvByCurrency['BRL'] || '0.00'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setActiveTab('WITHDRAWALS')}
                className="text-left p-5 rounded-2xl bg-slate-900/80 border border-slate-800 border-t-2 border-t-orange-500 hover:border-orange-500/60 shadow-xl space-y-2 transition"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">Saques Pendentes</span>
                  <span className="text-orange-400 text-sm">💸</span>
                </div>
                <div className="text-3xl font-black text-orange-400">
                  {metrics?.pendingWithdrawalsCount ?? 0}
                </div>
                <p className="text-[11px] text-slate-400">Clique para aprovar/rejeitar na fila →</p>
              </button>

              <Link
                href="/dashboard/support"
                className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 border-t-2 border-t-violet-500 hover:border-violet-500/60 shadow-xl space-y-2 transition block"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">Chamados Abertos</span>
                  <span className="text-violet-400 text-sm">🎧</span>
                </div>
                <div className="text-3xl font-black text-violet-400">
                  {metrics?.openTicketsCount ?? 0}
                </div>
                <p className="text-[11px] text-slate-400">Abrir central de suporte &amp; disputas →</p>
              </Link>
            </div>

            {/* Monitor de Saúde & Sobrecarga da IA em Tempo Real */}
            <AiHealthAdminPanel />

            {/* Operational Community & Conversion Panel */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 p-6 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-black uppercase tracking-wider text-slate-300">
                    ⚡ Pulso Operacional da Comunidade
                  </h2>
                  <span className="text-xs font-mono text-cyan-400">Taxa Plataforma: {metrics?.platformFeePercent ?? 10}%</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Utilizadores</span>
                    <span className="text-2xl font-black text-white">{metrics?.totalUsers ?? 0}</span>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Produtores Ativos</span>
                    <span className="text-2xl font-black text-cyan-400">{metrics?.creatorsCount ?? 0}</span>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Pedidos Pagos</span>
                    <span className="text-2xl font-black text-emerald-400">
                      {metrics?.paidOrders ?? 0} / {metrics?.totalOrders ?? 0}
                    </span>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Conversão Global</span>
                    <span className="text-2xl font-black text-orange-400">{conversionRate}%</span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-[11px] font-bold text-slate-400">
                    <span>Taxa de Liquidação de Pedidos</span>
                    <span className="text-emerald-400">{conversionRate}%</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-cyan-500 via-indigo-500 to-emerald-500 transition-all duration-700"
                      style={{ width: `${Math.max(4, conversionRate)}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3">
                <h2 className="text-sm font-black uppercase tracking-wider text-slate-300">
                  🛰️ Estado dos Serviços
                </h2>
                <div className="space-y-2.5 text-xs">
                  {[
                    { name: 'Supabase Auth & RLS', status: 'ONLINE', color: 'text-emerald-400' },
                    { name: 'Double-Entry Ledger', status: 'AUDITÁVEL', color: 'text-emerald-400' },
                    { name: 'Groq AI Failover Engine', status: 'ATIVO', color: 'text-cyan-400' },
                    { name: 'Multi-Gateway Webhooks', status: 'PRONTO', color: 'text-amber-400' },
                  ].map((svc) => (
                    <div
                      key={svc.name}
                      className="flex items-center justify-between p-3 rounded-xl bg-slate-950/70 border border-slate-800/80"
                    >
                      <span className="text-slate-300 font-medium">{svc.name}</span>
                      <span className={`font-mono text-[10px] font-black ${svc.color}`}>● {svc.status}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ) : activeTab === 'ADS' ? (
          <AdminAdsPanel />
        ) : activeTab === 'RANKING' ? (
          <div className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-black text-white">
                  🏆 Ranking Global &amp; Moderação ({rankedProducts.length})
                </h2>
                <p className="text-xs text-slate-400">
                  Temperatura (°C), Vendas Reais, GMV, Comissão de Afiliados, Blueprint % e Moderação instantânea.
                </p>
              </div>
              <Link
                href="/marketplace"
                target="_blank"
                className="px-3.5 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold whitespace-nowrap"
              >
                🔥 Ver Ranking Público
              </Link>
            </div>

            {rankedProducts.length === 0 ? (
              <p className="text-xs text-slate-400">Nenhum produto cadastrado na plataforma.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950/80 uppercase text-slate-400 font-bold border-b border-slate-800">
                    <tr>
                      <th className="p-3">#</th>
                      <th className="p-3">Produto / SaaS</th>
                      <th className="p-3">Produtor</th>
                      <th className="p-3">Temp.</th>
                      <th className="p-3">Vendas</th>
                      <th className="p-3">GMV (AOA)</th>
                      <th className="p-3">Afiliado</th>
                      <th className="p-3">Estado</th>
                      <th className="p-3 text-right">Moderação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {rankedProducts.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-800/40 transition">
                        <td className="p-3">
                          <span
                            className={`inline-flex items-center justify-center w-7 h-7 rounded-full text-[11px] font-black ${
                              p.rank === 1
                                ? 'bg-amber-400 text-slate-950'
                                : p.rank === 2
                                ? 'bg-slate-200 text-slate-900'
                                : p.rank === 3
                                ? 'bg-orange-400 text-slate-950'
                                : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            #{p.rank}
                          </span>
                        </td>
                        <td className="p-3">
                          <Link
                            href={`/p/${p.slug}`}
                            target="_blank"
                            className="font-bold text-white hover:text-cyan-400 transition line-clamp-1"
                          >
                            {p.title} ↗
                          </Link>
                          <div className="text-[10px] text-slate-400">
                            {p.isSaas ? '🚀 SAAS' : p.productType} &bull; Blueprint {p.blueprintScore}%
                          </div>
                        </td>
                        <td className="p-3 text-slate-300">
                          <div>{p.creatorName}</div>
                          <div className="text-[10px] text-slate-500">{p.creatorEmail}</div>
                        </td>
                        <td className="p-3 font-black text-orange-400">🔥 {p.temperature}°</td>
                        <td className="p-3 font-black text-cyan-400">
                          {p.salesCount}
                          {p.refundCount > 0 && (
                            <span className="text-rose-400 font-normal ml-1">(-{p.refundCount})</span>
                          )}
                        </td>
                        <td className="p-3 font-black text-emerald-400">
                          {Number(p.revenueMajor).toLocaleString('pt-AO', { minimumFractionDigits: 2 })} Kz
                        </td>
                        <td className="p-3 font-mono text-slate-300">{p.affiliateCommissionPercent}%</td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                              p.status === 'PUBLISHED'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : p.status === 'SUSPENDED'
                                ? 'bg-rose-500/15 text-rose-300'
                                : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {p.status}
                          </span>
                        </td>
                        <td className="p-3 text-right space-x-1.5 whitespace-nowrap">
                          {isFullAdmin && p.status === 'PUBLISHED' && (
                            <button
                              type="button"
                              disabled={processingId === p.id}
                              onClick={() => void handleModerateProduct(p, 'SUSPENDED')}
                              className="px-2.5 py-1 rounded-lg bg-rose-600/80 hover:bg-rose-600 text-white text-[10px] font-bold disabled:opacity-50"
                            >
                              Suspender
                            </button>
                          )}
                          {isFullAdmin && p.status !== 'PUBLISHED' && p.status !== 'ARCHIVED' && (
                            <button
                              type="button"
                              disabled={processingId === p.id}
                              onClick={() => void handleModerateProduct(p, 'PUBLISHED')}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600/80 hover:bg-emerald-600 text-white text-[10px] font-bold disabled:opacity-50"
                            >
                              Publicar
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : activeTab === 'USERS' ? (
          <div className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-black text-white">👥 Diretório de Utilizadores, RBAC &amp; Créditos IA</h2>
                {!isSuperAdmin && (
                  <p className="text-[11px] text-amber-300">
                    Nota: apenas SUPER_ADMIN pode alterar papéis RBAC (INV-010).
                  </p>
                )}
              </div>
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Pesquisar por nome ou e-mail..."
                className="w-full sm:w-72 rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950/80 uppercase text-slate-400 font-bold border-b border-slate-800">
                  <tr>
                    <th className="p-3.5">Utilizador</th>
                    <th className="p-3.5">Papel RBAC</th>
                    <th className="p-3.5">Registo</th>
                    <th className="p-3.5 text-right">Governança &amp; IA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {users.map((u) => {
                    const isSelf = sessionUserId === u.id;
                    return (
                      <tr key={u.id} className="hover:bg-slate-800/40 transition">
                        <td className="p-3.5">
                          <div className="font-bold text-white">
                            {u.fullName || 'Sem nome'} {isSelf && <span className="text-[10px] text-cyan-400">(Você)</span>}
                          </div>
                          <div className="text-[11px] text-slate-400">{u.email}</div>
                        </td>
                        <td className="p-3.5">
                          <span className="px-2.5 py-1 rounded-full bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-[10px] font-black">
                            {u.role}
                          </span>
                        </td>
                        <td className="p-3.5 text-slate-400">
                          {new Date(u.createdAt).toLocaleDateString('pt-AO')}
                        </td>
                        <td className="p-3.5 text-right space-x-2 whitespace-nowrap">
                          {isFullAdmin && (
                            <button
                              type="button"
                              onClick={() => {
                                setCreditTargetUser(u);
                                setCreditAmount(100);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500 border border-amber-500/30 text-amber-300 hover:text-slate-950 text-[11px] font-bold transition"
                            >
                              ⚡ +Créditos IA
                            </button>
                          )}
                          {isSuperAdmin && !isSelf && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedUser(u);
                                setNewRole(u.role);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-cyan-600 text-slate-200 hover:text-white text-[11px] font-bold transition"
                            >
                              Alterar Papel
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : activeTab === 'WITHDRAWALS' ? (
          <div className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-4">
            <h2 className="text-base font-black text-white">💸 Fila de Liquidação de Saques ({withdrawals.length})</h2>
            {withdrawals.length === 0 ? (
              <p className="text-xs text-slate-400">Nenhum pedido de saque registado.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950/80 uppercase text-slate-400 font-bold border-b border-slate-800">
                    <tr>
                      <th className="p-3.5">Valor</th>
                      <th className="p-3.5">Banco / IBAN / Titular</th>
                      <th className="p-3.5">Velocidade / Estado</th>
                      <th className="p-3.5">Data</th>
                      <th className="p-3.5 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {withdrawals.map((w) => {
                      const accountDisplay = w.method?.account_number || w.method?.iban || w.userId;
                      const holderDisplay = w.method?.holder_name || w.method?.account_holder_name;
                      const isExpress = w.payoutReference === 'EXPRESS_24H_3PCT' || w.referenceCode === 'EXPRESS_24H_3PCT';
                      return (
                        <tr key={w.id} className="hover:bg-slate-800/40">
                          <td className="p-3.5 font-black text-white">
                            {w.amount} {w.currency}
                          </td>
                          <td className="p-3.5 text-slate-300">
                            <div className="font-bold">
                              {w.method?.bank_name || 'Conta Bancária'}
                              {holderDisplay ? ` • ${holderDisplay}` : ''}
                            </div>
                            <div className="font-mono text-[11px] text-slate-400">{accountDisplay}</div>
                          </td>
                          <td className="p-3.5 space-x-1">
                            <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 text-[10px] font-black">
                              {w.status}
                            </span>
                            {isExpress && (
                              <span className="px-2 py-0.5 rounded-full bg-orange-500/20 border border-orange-400/40 text-orange-300 text-[10px] font-black">
                                ⚡ EXPRESS 24H
                              </span>
                            )}
                          </td>
                          <td className="p-3.5 text-slate-400">
                            {new Date(w.requestedAt).toLocaleDateString('pt-AO')}
                          </td>
                          <td className="p-3.5 text-right space-x-2">
                            {['REQUESTED', 'UNDER_REVIEW', 'PENDING', 'PROCESSING'].includes(w.status) ? (
                              <>
                                <button
                                  type="button"
                                  disabled={processingId === w.id}
                                  onClick={() => handleWithdrawalAction(w.id, 'approve')}
                                  className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold disabled:opacity-50"
                                >
                                  ✅ Aprovar
                                </button>
                                <button
                                  type="button"
                                  disabled={processingId === w.id}
                                  onClick={() => handleWithdrawalAction(w.id, 'reject')}
                                  className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold disabled:opacity-50"
                                >
                                  ❌ Rejeitar
                                </button>
                              </>
                            ) : (
                              <span className="text-slate-500">Processado</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : activeTab === 'REFUNDS' ? (
          <div className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-4">
            <h2 className="text-base font-black text-white">↩️ Disputas &amp; Reembolsos ({refunds.length})</h2>
            {refunds.length === 0 ? (
              <p className="text-xs text-slate-400">Nenhuma solicitação de reembolso registada.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950/80 uppercase text-slate-400 font-bold border-b border-slate-800">
                    <tr>
                      <th className="p-3.5">Pedido</th>
                      <th className="p-3.5">Motivo</th>
                      <th className="p-3.5">Estado</th>
                      <th className="p-3.5 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {refunds.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-800/40">
                        <td className="p-3.5 font-mono font-bold text-white">
                          {r.orderId || r.order_id || r.id.slice(0, 8)}
                        </td>
                        <td className="p-3.5 text-slate-300">{r.reason || 'Solicitado pelo comprador'}</td>
                        <td className="p-3.5">
                          <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 text-[10px] font-black">
                            {r.status}
                          </span>
                        </td>
                        <td className="p-3.5 text-right space-x-2">
                          {['REQUESTED', 'PENDING', 'OPEN'].includes(r.status) ? (
                            <>
                              <button
                                type="button"
                                disabled={processingId === r.id}
                                onClick={() => handleRefundAction(r.id, 'approve')}
                                className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold disabled:opacity-50"
                              >
                                ✅ Aprovar
                              </button>
                              <button
                                type="button"
                                disabled={processingId === r.id}
                                onClick={() => handleRefundAction(r.id, 'reject')}
                                className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold disabled:opacity-50"
                              >
                                ❌ Rejeitar
                              </button>
                            </>
                          ) : (
                            <span className="text-slate-500">Processado</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : activeTab === 'AUDIT' ? (
          <div className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-black text-white">🛡️ Registo Imutável de Auditoria ({auditLogs.length})</h2>
                <p className="text-xs text-slate-400">
                  Alterações RBAC, aprovações/rejeições financeiras e modificações de parâmetros da plataforma.
                </p>
              </div>
            </div>
            {auditLogs.length === 0 ? (
              <p className="text-xs text-slate-400">Nenhum evento registado em audit_logs ainda.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950/80 uppercase text-slate-400 font-bold border-b border-slate-800">
                    <tr>
                      <th className="p-3">Ação</th>
                      <th className="p-3">Entidade</th>
                      <th className="p-3">Papel</th>
                      <th className="p-3">Motivo / Detalhe</th>
                      <th className="p-3">Data</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-800/40">
                        <td className="p-3 font-mono font-bold text-cyan-300">{log.action}</td>
                        <td className="p-3 font-mono text-slate-300">
                          {log.entity} ({log.entityId.slice(0, 8)})
                        </td>
                        <td className="p-3">
                          <span className="px-2 py-0.5 rounded-full bg-slate-800 text-amber-300 text-[10px] font-black">
                            {log.actorRole || 'SYSTEM'}
                          </span>
                        </td>
                        <td className="p-3 text-slate-300">{log.reason || '—'}</td>
                        <td className="p-3 text-slate-400 whitespace-nowrap">
                          {new Date(log.createdAt).toLocaleString('pt-AO')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          <div className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-6">
            <AdminTrustSettingsPanel onSaved={loadData} />

            <div className="space-y-4">
              <h2 className="text-base font-black text-white">⚙️ Parâmetros Globais do Sistema</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950/80 uppercase text-slate-400 font-bold border-b border-slate-800">
                    <tr>
                      <th className="p-3.5">Chave</th>
                      <th className="p-3.5">Valor Atual</th>
                      <th className="p-3.5">Descrição</th>
                      <th className="p-3.5 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {settings.map((s) => (
                      <tr key={s.key} className="hover:bg-slate-800/40">
                        <td className="p-3.5 font-mono font-bold text-white">{s.key}</td>
                        <td className="p-3.5 font-mono text-cyan-400">{JSON.stringify(s.value)}</td>
                        <td className="p-3.5 text-slate-400">{s.description || '—'}</td>
                        <td className="p-3.5 text-right">
                          {isFullAdmin && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSetting(s);
                                setEditingSettingRaw(
                                  typeof s.value === 'string' ? s.value : JSON.stringify(s.value)
                                );
                              }}
                              className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-cyan-600 text-slate-200 hover:text-white text-[11px] font-bold transition"
                            >
                              Editar
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Role Edit Modal */}
        {selectedUser && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-slate-900 rounded-2xl max-w-sm w-full p-6 border border-slate-700 space-y-4 shadow-2xl">
              <div className="flex justify-between items-center border-b border-slate-800 pb-3">
                <h3 className="text-base font-bold text-white">Definir Papel de Segurança</h3>
                <button onClick={() => setSelectedUser(null)} className="text-slate-400 hover:text-white font-bold">
                  ✕
                </button>
              </div>
              <form onSubmit={handleUpdateRole} className="space-y-4">
                <div>
                  <span className="text-xs text-slate-400 block mb-1">Utilizador</span>
                  <span className="text-sm font-bold text-white block">
                    {selectedUser.fullName || selectedUser.email}
                  </span>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Novo Papel</label>
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-700 bg-slate-950 text-white font-semibold"
                  >
                    <option value="BUYER">BUYER</option>
                    <option value="CREATOR">CREATOR</option>
                    <option value="AFFILIATE">AFFILIATE</option>
                    <option value="SUPPORT">SUPPORT</option>
                    <option value="COMPLIANCE">COMPLIANCE</option>
                    <option value="FINANCE">FINANCE</option>
                    <option value="ADMIN">ADMIN</option>
                    <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                  </select>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setSelectedUser(null)}
                    className="px-4 py-2 text-xs text-slate-400 hover:text-white"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isUpdatingRole}
                    className="px-5 py-2 text-xs font-bold text-white bg-cyan-600 rounded-xl hover:bg-cyan-500 disabled:opacity-50"
                  >
                    {isUpdatingRole ? 'Salvando...' : 'Salvar Papel'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* AI Credits Grant Modal */}
        {creditTargetUser && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-slate-900 rounded-2xl max-w-sm w-full p-6 border border-amber-500/40 space-y-4 shadow-2xl">
              <div className="flex justify-between items-center border-b border-slate-800 pb-3">
                <h3 className="text-base font-bold text-white">⚡ Atribuir Créditos IA</h3>
                <button onClick={() => setCreditTargetUser(null)} className="text-slate-400 hover:text-white font-bold">
                  ✕
                </button>
              </div>
              <form onSubmit={handleGrantCredits} className="space-y-4">
                <div>
                  <span className="text-xs text-slate-400 block mb-1">Produtor</span>
                  <span className="text-sm font-bold text-white block">
                    {creditTargetUser.fullName || creditTargetUser.email}
                  </span>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Quantidade de Créditos</label>
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    required
                    value={creditAmount}
                    onChange={(e) => setCreditAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-700 bg-slate-950 text-white font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Motivo</label>
                  <input
                    type="text"
                    required
                    value={creditReason}
                    onChange={(e) => setCreditReason(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-700 bg-slate-950 text-white"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setCreditTargetUser(null)}
                    className="px-4 py-2 text-xs text-slate-400 hover:text-white"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isGrantingCredits}
                    className="px-5 py-2 text-xs font-black text-slate-950 bg-amber-400 rounded-xl hover:bg-amber-300 disabled:opacity-50"
                  >
                    {isGrantingCredits ? 'Atribuindo...' : 'Confirmar Créditos'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Platform Setting Edit Modal */}
        {editingSetting && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-slate-900 rounded-2xl max-w-sm w-full p-6 border border-cyan-500/40 space-y-4 shadow-2xl">
              <div className="flex justify-between items-center border-b border-slate-800 pb-3">
                <h3 className="text-base font-bold text-white">⚙️ Editar Parâmetro</h3>
                <button onClick={() => setEditingSetting(null)} className="text-slate-400 hover:text-white font-bold">
                  ✕
                </button>
              </div>
              <form onSubmit={handleSaveSetting} className="space-y-4">
                <div>
                  <span className="text-xs text-slate-400 block mb-1">Chave</span>
                  <span className="text-xs font-mono font-bold text-cyan-300 block">{editingSetting.key}</span>
                  {editingSetting.description && (
                    <span className="text-[11px] text-slate-400 block mt-1">{editingSetting.description}</span>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Novo Valor (JSON / Número / Texto)</label>
                  <input
                    type="text"
                    required
                    value={editingSettingRaw}
                    onChange={(e) => setEditingSettingRaw(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-700 bg-slate-950 text-white"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingSetting(null)}
                    className="px-4 py-2 text-xs text-slate-400 hover:text-white"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingSetting}
                    className="px-5 py-2 text-xs font-bold text-white bg-cyan-600 rounded-xl hover:bg-cyan-500 disabled:opacity-50"
                  >
                    {isSavingSetting ? 'Guardando...' : 'Guardar Valor'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
