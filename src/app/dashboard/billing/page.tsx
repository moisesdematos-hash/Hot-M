'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  clearBillingIntentExplicitly,
  isValidatedActivationSuccess,
  listPendingBillingIntents,
  prepareBillingIntent,
  purgeOtherUserBillingIntents,
  settleBillingIntent,
  type ListedBillingIntent,
} from './billing-idempotency-store';

interface WalletSummary {
  userId?: string;
  planTier: string;
  balanceCredits: number;
  monthlyAllowance: number;
  totalConsumed: number;
  isUnlimited: boolean;
}

interface BillingPlan {
  id: string;
  tier: string;
  kind: 'SUBSCRIPTION' | 'TOPUP';
  name: string;
  priceAoa: number;
  priceLabel: string;
  monthlyCredits: number;
  productId: string | null;
  highlights: string[];
}

export default function DashboardBillingPage() {
  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  const [plans, setPlans] = useState<BillingPlan[]>([]);
  const [ledgerBalance, setLedgerBalance] = useState<string>('0.00');
  const [activatingId, setActivatingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [pendingIntents, setPendingIntents] = useState<ListedBillingIntent[]>([]);
  const [pendingStorageError, setPendingStorageError] = useState<string | null>(null);
  const [billingRecoveryBlocked, setBillingRecoveryBlocked] = useState<boolean>(false);
  const [bannerHidden, setBannerHidden] = useState<boolean>(false);

  // Lock síncrono anti-duplo clique e pedidos simultâneos acidentais
  const inFlightRef = useRef<boolean>(false);

  const syncPendingIntents = useCallback((userId?: string) => {
    if (!userId) {
      setPendingIntents([]);
      setPendingStorageError(null);
      return;
    }
    purgeOtherUserBillingIntents(userId);
    try {
      const listed = listPendingBillingIntents(userId);
      setPendingIntents(listed);
      setPendingStorageError(null);
    } catch {
      // Não interpretar erro de leitura como ausência de operações pendentes.
      setPendingStorageError('Não foi possível verificar as intenções de activação guardadas. Não inicie uma nova activação até recuperar o armazenamento desta sessão.');
    }
  }, []);

  const loadData = useCallback(async () => {
    try {
      const [credRes, balRes] = await Promise.all([
        fetch('/api/v1/ai-studio/credits'),
        fetch('/api/v1/finance/balance?currency=AOA'),
      ]);
      const credData = await credRes.json();
      const balData = await balRes.json();

      if (credRes.ok) {
        const nextWallet = (credData.wallet || null) as WalletSummary | null;
        setWallet(nextWallet);
        setPlans(credData.plans || []);
        syncPendingIntents(nextWallet?.userId);
      }
      if (balRes.ok && balData.balance) {
        setLedgerBalance(balData.balance.availableAmount || '0.00');
      }
    } catch {
      setError('Falha ao carregar dados de faturação.');
    }
  }, [syncPendingIntents]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleActivateWithBalance(
    plan: BillingPlan,
    options?: { isRecovery?: boolean }
  ) {
    if (inFlightRef.current || !wallet?.userId || pendingStorageError || billingRecoveryBlocked) {
      if (pendingStorageError) setError(pendingStorageError);
      return;
    }

    const userId = wallet.userId;

    // 1. Resolver / persistir chave de idempotência em sessionStorage ANTES do pedido HTTP
    let resolved = prepareBillingIntent({ userId, planId: plan.id });

    if (resolved.kind === 'STORAGE_UNAVAILABLE') {
      // P0-B: Nunca avançar sem persistência da chave de idempotência
      setError(
        'Não foi possível guardar a intenção de compra no armazenamento de sessão (sessionStorage). Nenhuma cobrança foi iniciada.'
      );
      return;
    }

    if (resolved.kind === 'CONFLICT_BLOCKED') {
      setError(
        `A tentativa anterior para "${plan.name}" terminou em conflito de idempotência (IDEMPOTENCY_CONFLICT). Confirme o seu saldo e créditos antes de limpar o conflito manualmente.`
      );
      syncPendingIntents(userId);
      return;
    }

    if (resolved.kind === 'EXPIRED_NEEDS_CONFIRMATION') {
      // P1-E / P1-G: Nunca iniciar automaticamente nova cobrança após expiração ou anomalia de relógio
      const reasonText =
        resolved.reason === 'FUTURE_TIMESTAMP'
          ? 'O registo da tentativa anterior tem data/hora inválida.'
          : 'A tentativa anterior expirou (> 15 min).';
      const confirmedAfterExpiry = window.confirm(
        `${reasonText}\n\nConfirme primeiro o seu saldo e créditos actuais. Deseja iniciar uma NOVA activação para "${plan.name}" (${plan.priceLabel})?`
      );
      if (!confirmedAfterExpiry) {
        syncPendingIntents(userId);
        return;
      }
      resolved = prepareBillingIntent({
        userId,
        planId: plan.id,
        allowFreshAfterExpiry: true,
      });
      if (resolved.kind === 'STORAGE_UNAVAILABLE') {
        setError(
          'Não foi possível guardar a nova intenção de compra no armazenamento de sessão. Nenhuma cobrança foi iniciada.'
        );
        return;
      }
      if (resolved.kind !== 'CREATED' && resolved.kind !== 'REUSED') {
        syncPendingIntents(userId);
        return;
      }
    } else if (!options?.isRecovery && resolved.kind === 'CREATED') {
      if (
        !window.confirm(
          `Ativar "${plan.name}" (${plan.priceLabel}) usando o seu saldo da carteira HOT-M?\n\nReceberá +${plan.monthlyCredits} créditos de Estúdio IA imediatamente.`
        )
      ) {
        clearBillingIntentExplicitly(userId, plan.id);
        syncPendingIntents(userId);
        return;
      }
    }

    const idempotencyKey = resolved.intent.key;

    inFlightRef.current = true;
    setActivatingId(plan.id);
    setError(null);
    setSuccess(null);
    setBannerHidden(false);
    syncPendingIntents(userId);

    let settledHttpStatus: number | null = null;

    try {
      const res = await fetch('/api/v1/billing/activate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({ planId: plan.id }),
      });
      settledHttpStatus = res.status;

      let isValidJson = false;
      let data: {
        success?: boolean;
        outcome?: string;
        creditsAdded?: number;
        planName?: string;
        wallet?: WalletSummary;
        error?: string;
        code?: string;
      } = {};
      try {
        const parsedJson = (await res.json()) as unknown;
        if (parsedJson && typeof parsedJson === 'object' && !Array.isArray(parsedJson)) {
          data = parsedJson as typeof data;
          isValidJson = true;
        }
      } catch {
        isValidJson = false;
      }

      // P0-C / P1-D: Só limpa em 200 validado (success===true + ACTIVATED|ALREADY_ACTIVATED) ou rejeições definitivas classificadas
      const settlement = settleBillingIntent({
        userId,
        planId: plan.id,
        httpStatus: settledHttpStatus,
        isValidJson,
        responseBody: data,
        idempotencyKey,
      });

      if (!isValidatedActivationSuccess(settledHttpStatus, isValidJson, data)) {
        if (settlement === 'STORAGE_ERROR') {
          setBillingRecoveryBlocked(true);
          setPendingStorageError('Não foi possível persistir o estado da activação. A recuperação está bloqueada para evitar uma nova cobrança. Verifique o saldo e os créditos antes de qualquer nova tentativa.');
        }
        if (settledHttpStatus === 200) {
          throw new Error(
            'A resposta do servidor para a activação estava incompleta ou ambígua. A chave foi preservada para recuperação segura.'
          );
        }

        const fallbackByStatus =
          res.status === 409
            ? 'Esta activação não pôde ser concluída por conflito de estado ou regra do plano.'
            : res.status === 422
              ? 'Saldo disponível insuficiente na conta CREATOR_BALANCE (AOA).'
              : 'Erro temporário ou resposta inesperada do servidor. A chave foi preservada para retoma segura.';

        throw new Error(data.error || fallbackByStatus);
      }

      if (settlement === 'STORAGE_ERROR') {
        setBillingRecoveryBlocked(true);
        setSuccess(
          `O servidor confirmou a activação de ${data.planName || plan.name}, mas não foi possível actualizar o registo local de recuperação.`
        );
        setError(
          'A activação foi confirmada no servidor, mas não foi possível limpar/actualizar a intenção local. Não inicie outra compra. Verifique o saldo e os créditos; qualquer recuperação deve reutilizar a mesma chave de idempotência.'
        );
        await loadData();
        return;
      }

      if (data.wallet) {
        setWallet(data.wallet);
      }

      const confirmedCredits =
        typeof data.creditsAdded === 'number' ? data.creditsAdded : plan.monthlyCredits;
      const confirmedName = data.planName || plan.name;
      setSuccess(
        data.outcome === 'ALREADY_ACTIVATED'
          ? `💎 ${confirmedName} já tinha sido ativado nesta operação (+${confirmedCredits} créditos confirmados sem nova cobrança).`
          : `💎 ${confirmedName} ativado com sucesso! +${confirmedCredits} créditos adicionados à sua conta.`
      );
      await loadData();
    } catch (err: unknown) {
      if (settledHttpStatus === null) {
        // Falha de rede / resposta perdida -> preservar chave em sessionStorage para retry/pós-F5
        const networkSettlement = settleBillingIntent({
          userId,
          planId: plan.id,
          httpStatus: null,
          isValidJson: false,
          responseBody: null,
          idempotencyKey,
        });
        if (networkSettlement === 'STORAGE_ERROR') {
          setBillingRecoveryBlocked(true);
          setError('A ligação falhou e também não foi possível actualizar o registo local. Não inicie outra activação; verifique saldo e créditos antes de qualquer acção.');
          return;
        }
      }
      setError(err instanceof Error ? err.message : 'Erro ao processar ativação.');
    } finally {
      inFlightRef.current = false;
      setActivatingId(null);
      syncPendingIntents(userId);
    }
  }

  const subscriptions = plans.filter((p) => p.kind === 'SUBSCRIPTION');
  const topups = plans.filter((p) => p.kind === 'TOPUP');

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <Link href="/dashboard" className="text-xs font-bold text-orange-600 hover:underline">
            ← Voltar ao Painel Geral
          </Link>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight mt-1">
            💎 Planos HOT-M PRO &amp; Créditos de Estúdio IA
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Escale a produção com Whiteboard Studio 2.0 (4K + Voz Neural HD), Estúdio Editorial e 8 Agentes IA.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="px-4 py-2.5 rounded-2xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/70 dark:bg-indigo-950/30 text-right">
            <span className="text-[10px] font-black uppercase text-indigo-600 block">
              Créditos Estúdio IA ({wallet?.planTier || 'STARTER'})
            </span>
            <span className="text-lg font-black text-slate-900 dark:text-white">
              {wallet?.isUnlimited ? '∞ Ilimitados' : `${wallet?.balanceCredits ?? 30} créditos`}
            </span>
          </div>
          <div className="px-4 py-2.5 rounded-2xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 text-right">
            <span className="text-[10px] font-black uppercase text-emerald-700 block">
              Saldo da Carteira
            </span>
            <span className="text-lg font-black text-emerald-900 dark:text-emerald-200">
              {ledgerBalance} Kz
            </span>
          </div>
        </div>
      </div>

      {(pendingStorageError || billingRecoveryBlocked) && (
        <div role="alert" className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 text-rose-800 dark:text-rose-200 text-sm font-semibold">
          ⚠️ {pendingStorageError || 'A recuperação de billing está bloqueada até reconciliação manual. Não inicie outra activação.'}
        </div>
      )}

      {pendingIntents.length > 0 && !bannerHidden && (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-sm space-y-2">
          <div className="font-bold">
            ⏳ Existe uma activação pendente de confirmação nesta sessão ({pendingIntents.map((p) => p.planId).join(', ')}).
          </div>
          <p className="text-xs">
            Se a ligação caiu ou actualizou a página, pode verificar/retomar com a mesma chave de idempotência sem risco de dupla cobrança. Ocultar este aviso não cancela operações já processadas no servidor.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            {pendingIntents.map((intent) => {
              const targetPlan = plans.find((p) => p.id === intent.planId);
              if (!targetPlan) return null;
              return intent.status === 'CONFLICT' ? (
                <button
                  key={intent.key}
                  type="button"
                  onClick={() => {
                    if (
                      wallet?.userId &&
                      window.confirm(
                        'Confirme que já verificou o seu saldo e créditos antes de limpar o registo de conflito local. Esta acção não cancela operações no servidor.'
                      )
                    ) {
                      clearBillingIntentExplicitly(wallet.userId, intent.planId);
                      syncPendingIntents(wallet.userId);
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold"
                >
                  Limpar conflito ({intent.planId})
                </button>
              ) : (
                <button
                  key={intent.key}
                  type="button"
                  disabled={activatingId !== null}
                  onClick={() => void handleActivateWithBalance(targetPlan, { isRecovery: true })}
                  className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold disabled:opacity-50"
                >
                  {intent.isExpired || intent.isFutureTimestamp
                    ? `Confirmar nova tentativa (${targetPlan.name})`
                    : `Verificar / Retomar ${targetPlan.name}`}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setBannerHidden(true)}
              className="px-3 py-1.5 rounded-lg border border-amber-400 text-xs font-semibold hover:bg-amber-100 dark:hover:bg-amber-900/40"
            >
              Ocultar aviso (não cancela operação no servidor)
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 text-rose-700 dark:text-rose-300 text-sm font-semibold">
          ⚠️ {error}
        </div>
      )}

      {success && (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 text-emerald-700 dark:text-emerald-300 text-sm font-semibold">
          ✅ {success}
        </div>
      )}

      {/* 1. Planos Mensais HOT-M */}
      <section className="space-y-4">
        <h2 className="text-lg font-black">1. Planos Mensais para Criadores &amp; Agências</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {subscriptions.map((plan) => (
            <div
              key={plan.id}
              className={`p-6 rounded-2xl border-2 flex flex-col justify-between space-y-5 ${
                plan.id === 'PRO'
                  ? 'border-orange-500 bg-orange-50/40 dark:bg-orange-950/20 shadow-md ring-2 ring-orange-500/20'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-orange-600 text-white">
                    {plan.id === 'PRO' ? '🔥 Mais Popular' : plan.id === 'STUDIO' ? '👑 Agência' : 'Inicial'}
                  </span>
                  <span className="text-xs font-bold text-slate-500">{plan.monthlyCredits} cr/mês</span>
                </div>
                <h3 className="text-xl font-black">{plan.name}</h3>
                <div className="text-2xl font-black text-orange-600">{plan.priceLabel}</div>
                <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300 pt-2">
                  {plan.highlights.map((h, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="text-emerald-600 font-bold">✓</span>
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {plan.priceAoa === 0 ? (
                <div className="py-2.5 text-center rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-500">
                  Plano Inicial Incluído
                </div>
              ) : (
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={activatingId !== null || !wallet?.userId || !!pendingStorageError || billingRecoveryBlocked}
                    onClick={() => void handleActivateWithBalance(plan)}
                    className="w-full py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-black transition disabled:opacity-50"
                  >
                    {activatingId === plan.id ? 'A ativar...' : `⚡ Ativar com Saldo (${plan.priceLabel})`}
                  </button>
                  {plan.productId && (
                    <Link
                      href={`/checkout/direct?productId=${plan.productId}`}
                      className="block w-full py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-center text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 transition"
                    >
                      💳 Pagar via Multicaixa / PayPal
                    </Link>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* 2. Recargas Avulsas de Créditos IA */}
      <section className="space-y-4">
        <h2 className="text-lg font-black">2. Recargas Avulsas de Créditos IA (Sem Mensalidade)</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {topups.map((pack) => (
            <div
              key={pack.id}
              className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <span className="text-[10px] font-black uppercase text-indigo-600">
                  ⚡ +{pack.monthlyCredits} Créditos Imediatos
                </span>
                <h3 className="text-base font-black">{pack.name}</h3>
                <p className="text-xs text-slate-500">{pack.highlights.join(' • ')}</p>
              </div>
              <div className="flex flex-col items-end gap-2 shrink-0">
                <span className="text-xl font-black text-slate-900 dark:text-white">{pack.priceLabel}</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={activatingId !== null || !wallet?.userId || !!pendingStorageError || billingRecoveryBlocked}
                    onClick={() => void handleActivateWithBalance(pack)}
                    className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-orange-600 text-white text-xs font-black transition disabled:opacity-50"
                  >
                    {activatingId === pack.id ? '...' : 'Usar Saldo'}
                  </button>
                  {pack.productId && (
                    <Link
                      href={`/checkout/direct?productId=${pack.productId}`}
                      className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold hover:border-orange-500 transition"
                    >
                      Multicaixa
                    </Link>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}