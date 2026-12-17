import { describe, it, expect } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  AI_OPERATION_COSTS,
  AI_PLANS,
  AiCreditsService,
  type AiCreditOperationStatus,
} from '@/modules/ai-studio/ai-credits-service';
import { createTrustedAuthIdentity, type TrustedAuthIdentity } from '@/modules/ai-core';

interface MockOpRecord {
  id: string;
  userId: string;
  operation: string;
  idempotencyKey: string;
  requestHash: string;
  status: AiCreditOperationStatus;
  cost: number;
  debitTxId: string;
  compTxId: string | null;
  resultPayload: unknown;
}

function createAtomicMockSupabase(
  initialBalance = 30,
  fixtures?: {
    paidOrders?: Record<string, { id: string; buyer_id: string; status: string }>;
    ledgerTxs?: Record<string, { id: string; hasDebit: boolean; amountMinor?: number }>;
  }
) {
  let balance = initialBalance;
  let planTier: 'STARTER' | 'PRO' | 'AGENCY' = 'STARTER';
  let monthlyAllowance = 30;
  let totalConsumed = 0;
  let seq = 0;
  const ops = new Map<string, MockOpRecord>();
  const grants = new Map<string, { txId: string; requestHash: string }>();
  const dbTablesTouched: string[] = [];

  const client = {
    rpc: async (fn: string, args: Record<string, unknown> = {}) => {
      if (fn === 'consume_ai_credits_atomic') {
        const userId = String(args.p_user_id || '');
        const op = String(args.p_operation || '');
        const cost = Number(args.p_cost || 0);
        const key = String(args.p_idempotency_key || '');
        const hash = String(args.p_request_hash || '');
        if (!userId || !op || cost <= 0 || !key || !hash) {
          return { data: [{ outcome: 'INVALID_REQUEST' }], error: null };
        }
        const mapKey = `${userId}:${op}:${key}`;
        const existing = ops.get(mapKey);
        if (existing) {
          if (existing.requestHash !== hash) {
            return {
              data: [
                {
                  outcome: 'IDEMPOTENCY_CONFLICT',
                  operation_id: existing.id,
                  operation_status: existing.status,
                  debit_transaction_id: existing.debitTxId,
                  balance_credits: balance,
                  total_consumed: totalConsumed,
                  result_payload: null,
                },
              ],
              error: null,
            };
          }
          return {
            data: [
              {
                outcome: 'ALREADY_EXISTS',
                operation_id: existing.id,
                operation_status: existing.status,
                debit_transaction_id: existing.debitTxId,
                balance_credits: balance,
                total_consumed: totalConsumed,
                result_payload: existing.resultPayload,
              },
            ],
            error: null,
          };
        }
        if (balance < cost) {
          return {
            data: [
              {
                outcome: 'INSUFFICIENT_CREDITS',
                operation_id: null,
                operation_status: null,
                debit_transaction_id: null,
                balance_credits: balance,
                total_consumed: totalConsumed,
                result_payload: null,
              },
            ],
            error: null,
          };
        }
        seq += 1;
        balance -= cost;
        totalConsumed += cost;
        const rec: MockOpRecord = {
          id: `op_${seq}`,
          userId,
          operation: op,
          idempotencyKey: key,
          requestHash: hash,
          status: 'DEBITED',
          cost,
          debitTxId: `tx_debit_${seq}`,
          compTxId: null,
          resultPayload: null,
        };
        ops.set(mapKey, rec);
        return {
          data: [
            {
              outcome: 'DEBIT_CREATED',
              operation_id: rec.id,
              operation_status: rec.status,
              debit_transaction_id: rec.debitTxId,
              balance_credits: balance,
              total_consumed: totalConsumed,
              result_payload: null,
            },
          ],
          error: null,
        };
      }

      if (fn === 'transition_ai_credit_operation_state') {
        const opId = String(args.p_operation_id || '');
        const userId = String(args.p_user_id || '');
        const nextStatus = String(args.p_next_status || '') as AiCreditOperationStatus;
        const rec = Array.from(ops.values()).find((o) => o.id === opId && o.userId === userId);
        if (!rec) return { data: [{ outcome: 'NOT_FOUND' }], error: null };
        const prev = rec.status;
        const allowed =
          (prev === 'RECEIVED' && nextStatus === 'DEBITED') ||
          (prev === 'DEBITED' && (nextStatus === 'PROCESSING' || nextStatus === 'FAILED')) ||
          (prev === 'PROCESSING' &&
            (nextStatus === 'SUCCEEDED' || nextStatus === 'FAILED' || nextStatus === 'UNKNOWN')) ||
          (prev === 'UNKNOWN' &&
            (nextStatus === 'SUCCEEDED' || nextStatus === 'RECONCILIATION_REQUIRED')) ||
          (prev === 'RECONCILIATION_REQUIRED' && nextStatus === 'SUCCEEDED');
        if (!allowed) {
          return {
            data: [{ outcome: 'INVALID_TRANSITION', operation_id: rec.id, previous_status: prev, current_status: prev }],
            error: null,
          };
        }
        rec.status = nextStatus;
        if (args.p_result_payload !== undefined && args.p_result_payload !== null) {
          rec.resultPayload = args.p_result_payload;
        }
        return {
          data: [{ outcome: 'TRANSITIONED', operation_id: rec.id, previous_status: prev, current_status: nextStatus }],
          error: null,
        };
      }

      if (fn === 'compensate_ai_credits_atomic') {
        const userId = String(args.p_user_id || '');
        const op = String(args.p_operation || '');
        const key = String(args.p_idempotency_key || '');
        const reconciled = Boolean(args.p_reconciled);
        const reconciledBy = args.p_reconciled_by ? String(args.p_reconciled_by) : null;
        const note = args.p_reconciliation_note ? String(args.p_reconciliation_note) : null;
        const rec = ops.get(`${userId}:${op}:${key}`);
        if (!rec) {
          return { data: [{ outcome: 'DEBIT_NOT_FOUND', balance_credits: balance, total_consumed: totalConsumed }], error: null };
        }
        if (rec.status === 'COMPENSATED' || rec.compTxId) {
          return {
            data: [
              {
                outcome: 'ALREADY_COMPENSATED',
                operation_id: rec.id,
                operation_status: rec.status,
                compensation_transaction_id: rec.compTxId,
                balance_credits: balance,
                total_consumed: totalConsumed,
              },
            ],
            error: null,
          };
        }
        if (rec.status === 'RECONCILIATION_REQUIRED') {
          if (!reconciled || !reconciledBy || !note || note.trim().length < 5) {
            return {
              data: [{ outcome: 'RECONCILIATION_REQUIRED', operation_id: rec.id, operation_status: rec.status, balance_credits: balance, total_consumed: totalConsumed }],
              error: null,
            };
          }
        } else if (rec.status !== 'FAILED') {
          return {
            data: [{ outcome: 'NOT_ELIGIBLE', operation_id: rec.id, operation_status: rec.status, balance_credits: balance, total_consumed: totalConsumed }],
            error: null,
          };
        }
        seq += 1;
        balance += rec.cost;
        totalConsumed = Math.max(0, totalConsumed - rec.cost);
        rec.status = 'COMPENSATED';
        rec.compTxId = `tx_comp_${seq}`;
        return {
          data: [
            {
              outcome: 'COMPENSATED',
              operation_id: rec.id,
              operation_status: 'COMPENSATED',
              compensation_transaction_id: rec.compTxId,
              balance_credits: balance,
              total_consumed: totalConsumed,
            },
          ],
          error: null,
        };
      }

      if (fn === 'grant_ai_credits_atomic') {
        const userId = String(args.p_user_id || '').trim();
        const amount = Number(args.p_amount || 0);
        const grantType = String(args.p_grant_type || '').trim();
        const reason = String(args.p_reason || '').trim();
        const key = String(args.p_idempotency_key || '').trim();
        const hash = String(args.p_request_hash || '').trim();
        const grantedBy = String(args.p_granted_by || '').trim();
        const sourceRef = typeof args.p_source_reference === 'string' ? args.p_source_reference.trim() : '';
        const reqPlan = args.p_plan_tier as 'STARTER' | 'PRO' | 'AGENCY' | null | undefined;

        if (!userId || amount <= 0 || !grantType || !reason || !key || !hash || !grantedBy) {
          return { data: [{ outcome: 'INVALID_REQUEST' }], error: null };
        }
        if (
          (grantType === 'BILLING_SUBSCRIPTION' ||
            grantType === 'BILLING_TOPUP' ||
            grantType === 'ORDER_FULFILLMENT') &&
          !sourceRef
        ) {
          return { data: [{ outcome: 'MISSING_BILLING_PROOF' }], error: null };
        }
        if (/(COMPENSAT|REFUND|ESTORNO|REEMBOLSO|REVERSAL|ROLLBACK)/i.test(reason)) {
          return { data: [{ outcome: 'COMPENSATION_BYPASS_BLOCKED' }], error: null };
        }

        const grantKey = `grant:${grantType}:${userId}:${key}`;
        const existing = grants.get(grantKey);
        if (existing) {
          if (existing.requestHash === hash) {
            return {
              data: [
                {
                  outcome: 'ALREADY_GRANTED',
                  grant_transaction_id: existing.txId,
                  balance_credits: balance,
                  plan_tier: planTier,
                  monthly_allowance: monthlyAllowance,
                  total_consumed: totalConsumed,
                },
              ],
              error: null,
            };
          }
          return {
            data: [
              {
                outcome: 'IDEMPOTENCY_CONFLICT',
                grant_transaction_id: existing.txId,
                balance_credits: balance,
                plan_tier: planTier,
                monthly_allowance: monthlyAllowance,
                total_consumed: totalConsumed,
              },
            ],
            error: null,
          };
        }

        seq += 1;
        balance += amount;
        if (reqPlan === 'STARTER' || reqPlan === 'PRO' || reqPlan === 'AGENCY') {
          planTier = reqPlan;
          monthlyAllowance =
            planTier === 'AGENCY' ? 1200 : planTier === 'PRO' ? 300 : monthlyAllowance;
        }
        const txId = `tx_grant_${seq}`;
        grants.set(grantKey, { txId, requestHash: hash });
        return {
          data: [
            {
              outcome: 'GRANT_CREATED',
              grant_transaction_id: txId,
              balance_credits: balance,
              plan_tier: planTier,
              monthly_allowance: monthlyAllowance,
              total_consumed: totalConsumed,
            },
          ],
          error: null,
        };
      }

      return { data: null, error: { message: `Unknown RPC ${fn}` } };
    },
    from: (table: string) => {
      dbTablesTouched.push(table);
      return {
        select: () => ({
          eq: (_col: string, val: string) => ({
            maybeSingle: async () => {
              if (table === 'ai_credit_wallets') {
                return {
                  data: {
                    user_id: val,
                    plan_tier: planTier,
                    balance_credits: balance,
                    monthly_allowance: monthlyAllowance,
                    total_consumed: totalConsumed,
                  },
                  error: null,
                };
              }
              if (table === 'orders') {
                return { data: fixtures?.paidOrders?.[val] ?? null, error: null };
              }
              if (table === 'ledger_transactions') {
                const tx = fixtures?.ledgerTxs?.[val];
                return { data: tx ? { id: tx.id } : null, error: null };
              }
              return { data: null, error: null };
            },
            eq: (_col2: string, val2: string) => ({
              limit: () => ({
                maybeSingle: async () => {
                  if (table === 'ledger_entries' && val2 === 'DEBIT') {
                    const tx = fixtures?.ledgerTxs?.[val];
                    if (tx?.hasDebit) {
                      return {
                        data: {
                          id: `le_${val}`,
                          direction: 'DEBIT',
                          amount_minor: String(tx.amountMinor ?? 990000),
                        },
                        error: null,
                      };
                    }
                  }
                  return { data: null, error: null };
                },
              }),
            }),
          }),
        }),
        upsert: async (payload: { balance_credits?: number }) => {
          if (typeof payload.balance_credits === 'number') {
            balance = payload.balance_credits;
          }
          return { error: null };
        },
        insert: async () => ({ error: null }),
      };
    },
  } as unknown as SupabaseClient;

  return {
    client,
    getBalance: () => balance,
    getTablesTouched: () => [...dbTablesTouched],
  };
}

describe('AiCreditsService — Subfase M2-C (Correcções M2-AUD-01 a M2-AUD-04)', () => {
  // =========================================================================
  // M2-AUD-02 — getWallet()
  // =========================================================================
  describe('M2-AUD-02 — getWallet() sem saldos fictícios', () => {
    it('lê carteira existente, saldo zero real (0 !== 30) e cria carteira apenas quando realmente inexistente com confirmação', async () => {
      // Carteira existente com saldo zero real
      const zeroWalletDb = {
        from: () => ({
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  user_id: 'user-zero',
                  plan_tier: 'STARTER',
                  balance_credits: 0,
                  monthly_allowance: 30,
                  total_consumed: 30,
                },
                error: null,
              }),
            }),
          }),
        }),
      } as unknown as SupabaseClient;
      const wZero = await AiCreditsService.getWallet(zeroWalletDb, 'user-zero', ['CREATOR']);
      expect(wZero.balanceCredits).toBe(0);
      expect(wZero.totalConsumed).toBe(30);

      // Carteira inexistente com criação confirmada
      let upsertCalled = false;
      const newWalletDb = {
        from: () => ({
          select: () => ({
            eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }),
          }),
          upsert: async () => {
            upsertCalled = true;
            return { error: null };
          },
        }),
      } as unknown as SupabaseClient;
      const wNew = await AiCreditsService.getWallet(newWalletDb, 'user-new', ['CREATOR']);
      expect(upsertCalled).toBe(true);
      expect(wNew.balanceCredits).toBe(30);
      expect(wNew.planTier).toBe('STARTER');
    });

    it('rejeita explicitamente (nunca devolve saldo fictício 30/999999) em falha SELECT, timeout, excepção, falha UPSERT e resposta inválida', async () => {
      // Falha SELECT (mesmo para ADMIN!)
      const selectErrDb = {
        from: () => ({
          select: () => ({
            eq: () => ({ maybeSingle: async () => ({ data: null, error: { message: 'db down' } }) }),
          }),
        }),
      } as unknown as SupabaseClient;
      await expect(AiCreditsService.getWallet(selectErrDb, 'admin-1', ['ADMIN'])).rejects.toMatchObject({
        code: 'WALLET_READ_ERROR',
      });

      // Timeout / Excepção
      const timeoutDb = {
        from: () => ({
          select: () => ({
            eq: () => ({
              maybeSingle: async () => {
                throw new Error('ETIMEDOUT');
              },
            }),
          }),
        }),
      } as unknown as SupabaseClient;
      await expect(AiCreditsService.getWallet(timeoutDb, 'user-1', ['CREATOR'])).rejects.toMatchObject({
        code: 'WALLET_READ_ERROR',
      });

      // Falha UPSERT ao criar carteira inexistente
      const upsertErrDb = {
        from: () => ({
          select: () => ({
            eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }),
          }),
          upsert: async () => ({ error: { message: 'insert rejected' } }),
        }),
      } as unknown as SupabaseClient;
      await expect(AiCreditsService.getWallet(upsertErrDb, 'user-new', ['CREATOR'])).rejects.toMatchObject({
        code: 'WALLET_CREATE_ERROR',
      });

      // Resposta inválida / corrompida
      const invalidRespDb = {
        from: () => ({
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  user_id: 'user-corrupt',
                  plan_tier: 'UNKNOWN_TIER',
                  balance_credits: 'NaN',
                  monthly_allowance: 30,
                  total_consumed: 0,
                },
                error: null,
              }),
            }),
          }),
        }),
      } as unknown as SupabaseClient;
      await expect(AiCreditsService.getWallet(invalidRespDb, 'user-corrupt', ['CREATOR'])).rejects.toMatchObject({
        code: 'WALLET_INVALID_RESPONSE',
      });
    });
  });

  // =========================================================================
  // M2-D — grantCredits() ATÓMICO, VERIFICÁVEL E OBRIGATORIAMENTE IDEMPOTENTE
  // =========================================================================
  describe('M2-D — grantCredits() atómico, prova comercial verificável e idempotência obrigatória', () => {
    it('executa ADMIN_BONUS atomicamente, devolve ALREADY_GRANTED em replay idêntico, rejeita IDEMPOTENCY_CONFLICT e não toca no Ledger', async () => {
      const { client, getBalance, getTablesTouched } = createAtomicMockSupabase(10);
      const adminActor = createTrustedAuthIdentity({
        userId: 'admin-real-1',
        roles: ['ADMIN'],
        authSource: 'SUPABASE_AUTH',
      });

      const granted = await AiCreditsService.grantCredits({
        supabase: client,
        userId: 'creator-target-1',
        amount: 50,
        reason: 'Campanha lançamento Angola',
        grantType: 'ADMIN_BONUS',
        actorIdentity: adminActor,
        idempotencyKey: 'bonus-2026-01',
      });
      expect(granted.outcome).toBe('GRANT_CREATED');
      expect(granted.balanceCredits).toBe(60);
      expect(granted.grantTransactionId).toBeTruthy();
      expect(getBalance()).toBe(60);

      // Replay idêntico (mesma chave + mesmo hash) -> ALREADY_GRANTED sem crédito duplicado
      const replay = await AiCreditsService.grantCredits({
        supabase: client,
        userId: 'creator-target-1',
        amount: 50,
        reason: 'Campanha lançamento Angola',
        grantType: 'ADMIN_BONUS',
        actorIdentity: adminActor,
        idempotencyKey: 'bonus-2026-01',
      });
      expect(replay.outcome).toBe('ALREADY_GRANTED');
      expect(replay.grantTransactionId).toBe(granted.grantTransactionId);
      expect(replay.balanceCredits).toBe(60);
      expect(getBalance()).toBe(60);

      // Mesma chave com montante distinto -> IDEMPOTENCY_CONFLICT
      await expect(
        AiCreditsService.grantCredits({
          supabase: client,
          userId: 'creator-target-1',
          amount: 75,
          reason: 'Campanha lançamento Angola',
          grantType: 'ADMIN_BONUS',
          actorIdentity: adminActor,
          idempotencyKey: 'bonus-2026-01',
        })
      ).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' });

      expect(getTablesTouched().filter((t) => /ledger/i.test(t))).toHaveLength(0);
    });

    it('valida prova comercial verificável (M2-D-02) para BILLING_SUBSCRIPTION e ORDER_FULFILLMENT e rejeita identidade de utilizador ou prova falsa', async () => {
      const { client, getBalance } = createAtomicMockSupabase(10, {
        paidOrders: {
          'ord-paid-1': { id: 'ord-paid-1', buyer_id: 'creator-a', status: 'PAID' },
          'ord-pending-1': { id: 'ord-pending-1', buyer_id: 'creator-a', status: 'PENDING_PAYMENT' },
          'ord-other-buyer': { id: 'ord-other-buyer', buyer_id: 'creator-b', status: 'PAID' },
        },
        ledgerTxs: {
          'ltx-valid-1': { id: 'ltx-valid-1', hasDebit: true, amountMinor: 990000 },
          'ltx-nodebit-1': { id: 'ltx-nodebit-1', hasDebit: false },
        },
      });

      const creatorActor = createTrustedAuthIdentity({
        userId: 'creator-a',
        roles: ['CREATOR'],
        authSource: 'SUPABASE_AUTH',
      });
      const serverFinanceActor = createTrustedAuthIdentity({
        userId: 'system:billing-activate',
        roles: ['FINANCE'],
        authSource: 'SERVER_VERIFIED',
      });

      // M2-D-02: Identidade SUPABASE_AUTH do próprio utilizador NUNCA pode conceder BILLING_TOPUP
      await expect(
        AiCreditsService.grantCredits({
          supabase: client,
          userId: 'creator-a',
          amount: 50,
          reason: 'Topup 50',
          grantType: 'BILLING_TOPUP',
          actorIdentity: creatorActor,
          idempotencyKey: 'topup-self-1',
          billingProof: { kind: 'LEDGER_TX', referenceId: 'ltx-valid-1' },
        })
      ).rejects.toMatchObject({ code: 'UNAUTHORIZED_GRANT' });

      // SERVER_VERIFIED sem billingProof -> MISSING_BILLING_PROOF
      await expect(
        AiCreditsService.grantCredits({
          supabase: client,
          userId: 'creator-a',
          amount: 300,
          reason: 'BILLING_PRO',
          planTier: 'PRO',
          grantType: 'BILLING_SUBSCRIPTION',
          actorIdentity: serverFinanceActor,
          idempotencyKey: 'sub-noproof-1',
        })
      ).rejects.toMatchObject({ code: 'MISSING_BILLING_PROOF' });

      // Ledger tx sem débito confirmado -> UNVERIFIED_BILLING_PROOF
      await expect(
        AiCreditsService.grantCredits({
          supabase: client,
          userId: 'creator-a',
          amount: 300,
          reason: 'BILLING_PRO',
          planTier: 'PRO',
          grantType: 'BILLING_SUBSCRIPTION',
          actorIdentity: serverFinanceActor,
          idempotencyKey: 'sub-nodebit-1',
          billingProof: { kind: 'LEDGER_TX', referenceId: 'ltx-nodebit-1' },
        })
      ).rejects.toMatchObject({ code: 'UNVERIFIED_BILLING_PROOF' });

      // Order PENDING_PAYMENT ou de outro comprador -> UNVERIFIED_BILLING_PROOF
      await expect(
        AiCreditsService.grantCredits({
          supabase: client,
          userId: 'creator-a',
          amount: 300,
          reason: 'ORDER_AI_PRO',
          grantType: 'ORDER_FULFILLMENT',
          actorIdentity: serverFinanceActor,
          idempotencyKey: 'ord-pending-key',
          billingProof: { kind: 'ORDER', referenceId: 'ord-pending-1' },
        })
      ).rejects.toMatchObject({ code: 'UNVERIFIED_BILLING_PROOF' });

      await expect(
        AiCreditsService.grantCredits({
          supabase: client,
          userId: 'creator-a',
          amount: 300,
          reason: 'ORDER_AI_PRO',
          grantType: 'ORDER_FULFILLMENT',
          actorIdentity: serverFinanceActor,
          idempotencyKey: 'ord-other-key',
          billingProof: { kind: 'ORDER', referenceId: 'ord-other-buyer' },
        })
      ).rejects.toMatchObject({ code: 'UNVERIFIED_BILLING_PROOF' });

      // BILLING_SUBSCRIPTION válido com LEDGER_TX confirmado -> GRANT_CREATED + upgrade PRO
      const subRes = await AiCreditsService.grantCredits({
        supabase: client,
        userId: 'creator-a',
        amount: 300,
        reason: 'BILLING_PRO',
        planTier: 'PRO',
        grantType: 'BILLING_SUBSCRIPTION',
        actorIdentity: serverFinanceActor,
        idempotencyKey: 'ledger_tx:ltx-valid-1',
        billingProof: { kind: 'LEDGER_TX', referenceId: 'ltx-valid-1' },
      });
      expect(subRes.outcome).toBe('GRANT_CREATED');
      expect(subRes.planTier).toBe('PRO');
      expect(subRes.monthlyAllowance).toBe(300);
      expect(subRes.balanceCredits).toBe(310);

      // ORDER_FULFILLMENT válido com ORDER PAID -> GRANT_CREATED + replay ALREADY_GRANTED
      const ordRes = await AiCreditsService.grantCredits({
        supabase: client,
        userId: 'creator-a',
        amount: 100,
        reason: 'ORDER_ord-paid-1_RECHARGE',
        grantType: 'ORDER_FULFILLMENT',
        actorIdentity: serverFinanceActor,
        idempotencyKey: 'order:ord-paid-1:prod-1',
        billingProof: { kind: 'ORDER', referenceId: 'ord-paid-1' },
      });
      expect(ordRes.outcome).toBe('GRANT_CREATED');
      expect(ordRes.balanceCredits).toBe(410);
      expect(getBalance()).toBe(410);

      const ordReplay = await AiCreditsService.grantCredits({
        supabase: client,
        userId: 'creator-a',
        amount: 100,
        reason: 'ORDER_ord-paid-1_RECHARGE',
        grantType: 'ORDER_FULFILLMENT',
        actorIdentity: serverFinanceActor,
        idempotencyKey: 'order:ord-paid-1:prod-1',
        billingProof: { kind: 'ORDER', referenceId: 'ord-paid-1' },
      });
      expect(ordReplay.outcome).toBe('ALREADY_GRANTED');
      expect(ordReplay.balanceCredits).toBe(410);
    });

    it('rejeita idempotencyKey ausente/vazio/ephemeral, identidade inválida, papel sem privilégio, bypass de compensação e falha RPC (fail-closed)', async () => {
      const { client } = createAtomicMockSupabase(10);
      const creatorActor = createTrustedAuthIdentity({
        userId: 'creator-a',
        roles: ['CREATOR'],
        authSource: 'SUPABASE_AUTH',
      });
      const adminActor = createTrustedAuthIdentity({
        userId: 'admin-real-1',
        roles: ['ADMIN'],
        authSource: 'SUPABASE_AUTH',
      });

      // M2-D-03: idempotencyKey ausente, vazio ou ephemeral -> MISSING_IDEMPOTENCY_KEY
      await expect(
        AiCreditsService.grantCredits({
          supabase: client,
          userId: 'creator-a',
          amount: 10,
          reason: 'Bonus',
          grantType: 'ADMIN_BONUS',
          actorIdentity: adminActor,
        })
      ).rejects.toMatchObject({ code: 'MISSING_IDEMPOTENCY_KEY' });

      await expect(
        AiCreditsService.grantCredits({
          supabase: client,
          userId: 'creator-a',
          amount: 10,
          reason: 'Bonus',
          grantType: 'ADMIN_BONUS',
          actorIdentity: adminActor,
          idempotencyKey: '   ',
        })
      ).rejects.toMatchObject({ code: 'MISSING_IDEMPOTENCY_KEY' });

      await expect(
        AiCreditsService.grantCredits({
          supabase: client,
          userId: 'creator-a',
          amount: 10,
          reason: 'Bonus',
          grantType: 'ADMIN_BONUS',
          actorIdentity: adminActor,
          idempotencyKey: 'ephemeral:random-123',
        })
      ).rejects.toMatchObject({ code: 'MISSING_IDEMPOTENCY_KEY' });

      // Identidade ausente
      await expect(
        AiCreditsService.grantCredits({
          supabase: client,
          userId: 'creator-a',
          amount: 10,
          reason: 'Bonus',
          grantType: 'ADMIN_BONUS',
          idempotencyKey: 'k-1',
        })
      ).rejects.toMatchObject({ code: 'UNAUTHORIZED_GRANT' });

      // Objecto plano forjado
      await expect(
        AiCreditsService.grantCredits({
          supabase: client,
          userId: 'creator-a',
          amount: 10,
          reason: 'Bonus',
          grantType: 'ADMIN_BONUS',
          idempotencyKey: 'k-2',
          actorIdentity: { userId: 'admin-fake', roles: ['ADMIN'], authSource: 'SUPABASE_AUTH' } as unknown as TrustedAuthIdentity,
        })
      ).rejects.toMatchObject({ code: 'UNAUTHORIZED_GRANT' });

      // Papel sem privilégio para ADMIN_BONUS
      await expect(
        AiCreditsService.grantCredits({
          supabase: client,
          userId: 'creator-a',
          amount: 10,
          reason: 'Bonus',
          grantType: 'ADMIN_BONUS',
          idempotencyKey: 'k-3',
          actorIdentity: creatorActor,
        })
      ).rejects.toMatchObject({ code: 'UNAUTHORIZED_GRANT' });

      // Tentativa de compensação com reason neutro mas metadata contendo debitTransactionId
      await expect(
        AiCreditsService.grantCredits({
          supabase: client,
          userId: 'creator-a',
          amount: 2,
          reason: 'Ajuste manual suporte',
          grantType: 'ADMIN_BONUS',
          idempotencyKey: 'k-4',
          actorIdentity: adminActor,
          metadata: { debitTransactionId: 'tx_debit_1' },
        })
      ).rejects.toMatchObject({ code: 'COMPENSATION_BYPASS_BLOCKED' });

      // Falha na RPC atómica -> fail-closed (GRANT_PERSISTENCE_ERROR)
      const failingRpcDb = {
        rpc: async () => ({ data: null, error: { message: 'connection reset' } }),
      } as unknown as SupabaseClient;

      await expect(
        AiCreditsService.grantCredits({
          supabase: failingRpcDb,
          userId: 'creator-a',
          amount: 10,
          reason: 'Bonus',
          grantType: 'ADMIN_BONUS',
          idempotencyKey: 'k-5',
          actorIdentity: adminActor,
        })
      ).rejects.toMatchObject({ code: 'GRANT_PERSISTENCE_ERROR' });
    });
  });

  // =========================================================================
  // M2-AUD-03 & M2-AUD-04 — IDEMPOTÊNCIA E TODOS OS 7 ESTADOS DE ALREADY_EXISTS
  // =========================================================================
  describe('M2-AUD-03 & M2-AUD-04 — Idempotência e bloqueio estrito de ALREADY_EXISTS em todos os 7 estados', () => {
    it('sinaliza idempotencyGuaranteed=false quando chave ausente e valida todos os 7 estados de ALREADY_EXISTS sem autorizar nova execução paga', async () => {
      expect(AI_OPERATION_COSTS.REVIEW_OR_EXPAND).toBe(2);
      expect(AI_PLANS.length).toBe(5);

      const { client } = createAtomicMockSupabase(100);

      // Chave ausente -> idempotencyGuaranteed=false com prefixo ephemeral:
      const noKeyRes = await AiCreditsService.consumeCredits({
        supabase: client,
        userId: 'creator-1',
        roles: ['CREATOR'],
        operation: 'REVIEW_OR_EXPAND',
      });
      expect(noKeyRes.allowed).toBe(true);
      expect(noKeyRes.executionAction).toBe('EXECUTE_NEW');
      expect(noKeyRes.idempotencyGuaranteed).toBe(false);
      expect(noKeyRes.idempotencyKey).toMatch(/^ephemeral:/);

      // Helper para criar operação num estado exacto e repetir com mesma chave + mesmo hash
      const testExistingState = async (
        key: string,
        setupTransitions: Array<{ status: AiCreditOperationStatus; compensate?: boolean; payload?: Record<string, unknown> }>,
        expectedAction: string,
        expectCached = false
      ) => {
        const first = await AiCreditsService.consumeCredits({
          supabase: client,
          userId: 'creator-1',
          roles: ['CREATOR'],
          operation: 'REVIEW_OR_EXPAND',
          idempotencyKey: key,
          requestHash: `hash-${key}`,
        });
        expect(first.allowed).toBe(true);
        expect(first.idempotencyGuaranteed).toBe(true);

        for (const step of setupTransitions) {
          if (step.compensate) {
            await AiCreditsService.compensateCredits({
              supabase: client,
              userId: 'creator-1',
              operation: 'REVIEW_OR_EXPAND',
              idempotencyKey: key,
              reason: 'CONFIRMED_FAIL',
            });
          } else {
            await AiCreditsService.transitionOperationState({
              supabase: client,
              operationId: first.operationId!,
              userId: 'creator-1',
              nextStatus: step.status,
              resultPayload: step.payload ?? null,
            });
          }
        }

        // Retry com mesma chave + mesmo hash -> NUNCA autoriza nova execução paga (allowed === false)!
        const retry = await AiCreditsService.consumeCredits({
          supabase: client,
          userId: 'creator-1',
          roles: ['CREATOR'],
          operation: 'REVIEW_OR_EXPAND',
          idempotencyKey: key,
          requestHash: `hash-${key}`,
        });
        expect(retry.outcome).toBe('ALREADY_EXISTS');
        expect(retry.allowed).toBe(false);
        expect(retry.cost).toBe(0);
        expect(retry.executionAction).toBe(expectedAction);
        if (expectCached) {
          expect(retry.canReturnCachedResult).toBe(true);
          expect(retry.resultPayload).toEqual({ cached: true });
        }
      };

      // 1. DEBITED
      await testExistingState('st-debited', [], 'BLOCKED_DEBITED');
      // 2. PROCESSING
      await testExistingState('st-processing', [{ status: 'PROCESSING' }], 'IN_PROGRESS_WAIT');
      // 3. SUCCEEDED
      await testExistingState(
        'st-succeeded',
        [{ status: 'PROCESSING' }, { status: 'SUCCEEDED', payload: { cached: true } }],
        'RETURN_CACHED_RESULT',
        true
      );
      // 4. UNKNOWN (retry após timeout)
      await testExistingState('st-unknown', [{ status: 'PROCESSING' }, { status: 'UNKNOWN' }], 'REQUIRE_RECONCILIATION');
      // 5. RECONCILIATION_REQUIRED
      await testExistingState(
        'st-reconcile',
        [{ status: 'PROCESSING' }, { status: 'UNKNOWN' }, { status: 'RECONCILIATION_REQUIRED' }],
        'REQUIRE_RECONCILIATION'
      );
      // 6. FAILED
      await testExistingState('st-failed', [{ status: 'PROCESSING' }, { status: 'FAILED' }], 'BLOCKED_FAILED');
      // 7. COMPENSATED
      await testExistingState(
        'st-compensated',
        [{ status: 'PROCESSING' }, { status: 'FAILED' }, { status: 'COMPENSATED', compensate: true }],
        'REJECTED_COMPENSATED'
      );

      // Hash diferente na mesma chave -> IDEMPOTENCY_CONFLICT
      const conflict = await AiCreditsService.consumeCredits({
        supabase: client,
        userId: 'creator-1',
        roles: ['CREATOR'],
        operation: 'REVIEW_OR_EXPAND',
        idempotencyKey: 'st-succeeded',
        requestHash: 'hash-OUTRO',
      });
      expect(conflict.allowed).toBe(false);
      expect(conflict.outcome).toBe('IDEMPOTENCY_CONFLICT');
      expect(conflict.executionAction).toBe('REJECTED');
    });
  });
});
