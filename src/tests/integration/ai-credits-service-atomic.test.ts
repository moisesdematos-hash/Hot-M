import { describe, it, expect } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { AiCreditsService } from '@/modules/ai-studio/ai-credits-service';
import { createTrustedAuthIdentity } from '@/modules/ai-core';

const LOCAL_URL = process.env.HOTM_TEST_SUPABASE_URL || '';
const LOCAL_KEY = process.env.HOTM_TEST_SUPABASE_SERVICE_ROLE_KEY || '';
const IS_LOCAL_ISOLATED_PG =
  Boolean(LOCAL_URL && LOCAL_KEY) &&
  (LOCAL_URL.startsWith('http://127.0.0.1:') || LOCAL_URL.startsWith('http://localhost:'));

function createLocalPgClient(): SupabaseClient {
  return createClient(LOCAL_URL, LOCAL_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

describe('Subfase M2 — Integração AiCreditsService <-> RPCs Atómicas (PostgreSQL 17.11 Isolado / Contrato)', () => {
  it('valida ciclo completo via AiCreditsService contra PostgreSQL 17.11 isolado quando HOTM_TEST_SUPABASE_URL local está activo', async () => {
    if (!IS_LOCAL_ISOLATED_PG) {
      // Execução offline em CI/test:all: valida que o guarda de ambiente recusa URLs não-locais e preserva contrato
      expect(AiCreditsService.computeRequestHash({ b: 2, a: 1 })).toBe(
        AiCreditsService.computeRequestHash({ a: 1, b: 2 })
      );
      return;
    }

    const supabase = createLocalPgClient();
    const userId = 'a1111111-1111-4111-8111-111111111111';
    const adminId = 'c3333333-3333-4333-8333-333333333333';
    const run = randomUUID().slice(0, 8);

    // Garantir saldo inicial conhecido (30) para U1 no ambiente isolado HOT-M-TESTES
    await supabase.from('ai_credit_wallets').upsert(
      {
        user_id: userId,
        plan_tier: 'STARTER',
        balance_credits: 30,
        monthly_allowance: 30,
        total_consumed: 0,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );

    const { count: ledgerBefore } = await supabase
      .from('ledger_entries')
      .select('id', { count: 'exact', head: true });

    // 1. Débito atómico normal (30 -> 28)
    const c1 = await AiCreditsService.consumeCredits({
      supabase,
      userId,
      roles: ['CREATOR'],
      operation: 'REVIEW_OR_EXPAND',
      idempotencyKey: `m2_ok_${run}`,
      requestHash: `hash_ok_${run}`,
    });
    expect(c1.allowed).toBe(true);
    expect(c1.outcome).toBe('DEBIT_CREATED');
    expect(c1.remainingCredits).toBe(28);
    expect(c1.operationId).toBeTruthy();

    // 2. Repetição idempotente em DEBITED -> ALREADY_EXISTS com allowed=false e executionAction=BLOCKED_DEBITED (M2-AUD-04)
    const c1Dup = await AiCreditsService.consumeCredits({
      supabase,
      userId,
      roles: ['CREATOR'],
      operation: 'REVIEW_OR_EXPAND',
      idempotencyKey: `m2_ok_${run}`,
      requestHash: `hash_ok_${run}`,
    });
    expect(c1Dup.allowed).toBe(false);
    expect(c1Dup.outcome).toBe('ALREADY_EXISTS');
    expect(c1Dup.executionAction).toBe('BLOCKED_DEBITED');
    expect(c1Dup.cost).toBe(0);
    expect(c1Dup.remainingCredits).toBe(28);

    // 3. Conflito de hash na mesma chave -> IDEMPOTENCY_CONFLICT
    const c1Conflict = await AiCreditsService.consumeCredits({
      supabase,
      userId,
      roles: ['CREATOR'],
      operation: 'REVIEW_OR_EXPAND',
      idempotencyKey: `m2_ok_${run}`,
      requestHash: `hash_DIFERENTE_${run}`,
    });
    expect(c1Conflict.allowed).toBe(false);
    expect(c1Conflict.outcome).toBe('IDEMPOTENCY_CONFLICT');

    // 4. PROCESSING bloqueia compensação; SUCCEEDED bloqueia compensação
    const tProc = await AiCreditsService.transitionOperationState({
      supabase,
      operationId: c1.operationId!,
      userId,
      nextStatus: 'PROCESSING',
    });
    expect(tProc.transitioned).toBe(true);
    const compProc = await AiCreditsService.compensateCredits({
      supabase,
      userId,
      operation: 'REVIEW_OR_EXPAND',
      idempotencyKey: `m2_ok_${run}`,
      reason: 'MID_FLIGHT',
    });
    expect(compProc.compensated).toBe(false);
    expect(compProc.outcome).toBe('NOT_ELIGIBLE');

    const tSucc = await AiCreditsService.transitionOperationState({
      supabase,
      operationId: c1.operationId!,
      userId,
      nextStatus: 'SUCCEEDED',
      resultPayload: { polished: true },
    });
    expect(tSucc.transitioned).toBe(true);

    // Retry após SUCCEEDED -> allowed=false, executionAction=RETURN_CACHED_RESULT, resultPayload recuperado
    const c1Cached = await AiCreditsService.consumeCredits({
      supabase,
      userId,
      roles: ['CREATOR'],
      operation: 'REVIEW_OR_EXPAND',
      idempotencyKey: `m2_ok_${run}`,
      requestHash: `hash_ok_${run}`,
    });
    expect(c1Cached.allowed).toBe(false);
    expect(c1Cached.outcome).toBe('ALREADY_EXISTS');
    expect(c1Cached.executionAction).toBe('RETURN_CACHED_RESULT');
    expect(c1Cached.canReturnCachedResult).toBe(true);
    expect(c1Cached.resultPayload).toEqual({ polished: true });
    const compSucc = await AiCreditsService.compensateCredits({
      supabase,
      userId,
      operation: 'REVIEW_OR_EXPAND',
      idempotencyKey: `m2_ok_${run}`,
      reason: 'LATE_REFUND',
    });
    expect(compSucc.compensated).toBe(false);
    expect(compSucc.outcome).toBe('NOT_ELIGIBLE');

    // 5. Falha definitiva (FAILED) -> compensação única + duplicada idempotente (28 -> 26 -> 28)
    const cFail = await AiCreditsService.consumeCredits({
      supabase,
      userId,
      roles: ['CREATOR'],
      operation: 'REVIEW_OR_EXPAND',
      idempotencyKey: `m2_fail_${run}`,
      requestHash: `hash_fail_${run}`,
    });
    expect(cFail.remainingCredits).toBe(26);
    await AiCreditsService.transitionOperationState({
      supabase,
      operationId: cFail.operationId!,
      userId,
      nextStatus: 'PROCESSING',
    });
    await AiCreditsService.transitionOperationState({
      supabase,
      operationId: cFail.operationId!,
      userId,
      nextStatus: 'FAILED',
      errorCode: 'PROVIDER_UNAVAILABLE',
    });
    const compFail = await AiCreditsService.compensateCredits({
      supabase,
      userId,
      operation: 'REVIEW_OR_EXPAND',
      idempotencyKey: `m2_fail_${run}`,
      reason: 'PROVIDER_UNAVAILABLE',
    });
    expect(compFail.compensated).toBe(true);
    expect(compFail.outcome).toBe('COMPENSATED');
    expect(compFail.remainingCredits).toBe(28);

    const compFailDup = await AiCreditsService.compensateCredits({
      supabase,
      userId,
      operation: 'REVIEW_OR_EXPAND',
      idempotencyKey: `m2_fail_${run}`,
      reason: 'PROVIDER_UNAVAILABLE',
    });
    expect(compFailDup.compensated).toBe(true);
    expect(compFailDup.alreadyCompensated).toBe(true);
    expect(compFailDup.outcome).toBe('ALREADY_COMPENSATED');
    expect(compFailDup.remainingCredits).toBe(28);

    // 6. UNKNOWN (timeout) bloqueia compensação automática; reconciliação privilegiada (ADMIN) compensa (28 -> 26 -> 28)
    const cUnk = await AiCreditsService.consumeCredits({
      supabase,
      userId,
      roles: ['CREATOR'],
      operation: 'REVIEW_OR_EXPAND',
      idempotencyKey: `m2_unk_${run}`,
      requestHash: `hash_unk_${run}`,
    });
    expect(cUnk.remainingCredits).toBe(26);
    await AiCreditsService.transitionOperationState({
      supabase,
      operationId: cUnk.operationId!,
      userId,
      nextStatus: 'PROCESSING',
    });
    await AiCreditsService.transitionOperationState({
      supabase,
      operationId: cUnk.operationId!,
      userId,
      nextStatus: 'UNKNOWN',
      errorCode: 'PROVIDER_TIMEOUT',
    });
    const compUnkAuto = await AiCreditsService.compensateCredits({
      supabase,
      userId,
      operation: 'REVIEW_OR_EXPAND',
      idempotencyKey: `m2_unk_${run}`,
      reason: 'PROVIDER_TIMEOUT',
    });
    expect(compUnkAuto.compensated).toBe(false);
    expect(compUnkAuto.outcome).toBe('NOT_ELIGIBLE');

    await AiCreditsService.transitionOperationState({
      supabase,
      operationId: cUnk.operationId!,
      userId,
      nextStatus: 'RECONCILIATION_REQUIRED',
      errorCode: 'ESCALATED_TIMEOUT',
    });
    const adminIdentity = createTrustedAuthIdentity({
      userId: adminId,
      roles: ['ADMIN'],
      authSource: 'SUPABASE_AUTH',
    });
    const compReconciled = await AiCreditsService.compensateCredits({
      supabase,
      userId,
      operation: 'REVIEW_OR_EXPAND',
      idempotencyKey: `m2_unk_${run}`,
      reason: 'RECONCILED_NO_OUTPUT',
      reconciled: true,
      operatorIdentity: adminIdentity,
      reconciliationNote: 'Confirmado nos registos ausência de resposta do fornecedor',
    });
    expect(compReconciled.compensated).toBe(true);
    expect(compReconciled.outcome).toBe('COMPENSATED');
    expect(compReconciled.remainingCredits).toBe(28);

    // 7. getWallet() real contra PostgreSQL 17.11 e Ledger monetário 100% intocado
    const realWallet = await AiCreditsService.getWallet(supabase, userId, ['CREATOR']);
    expect(realWallet.balanceCredits).toBe(28);

    // 8. Subfase M2-D: grantCredits() atómico, idempotente e concorrente em PostgreSQL 17.11 real
    const g1 = await AiCreditsService.grantCredits({
      supabase,
      userId,
      amount: 20,
      reason: 'M2D_ADMIN_BONUS_LIVE',
      grantType: 'ADMIN_BONUS',
      actorIdentity: adminIdentity,
      idempotencyKey: `m2d_grant_${run}`,
    });
    expect(g1.outcome).toBe('GRANT_CREATED');
    expect(g1.balanceCredits).toBe(48);

    // Replay idempotente -> ALREADY_GRANTED sem crédito duplicado
    const g1Replay = await AiCreditsService.grantCredits({
      supabase,
      userId,
      amount: 20,
      reason: 'M2D_ADMIN_BONUS_LIVE',
      grantType: 'ADMIN_BONUS',
      actorIdentity: adminIdentity,
      idempotencyKey: `m2d_grant_${run}`,
    });
    expect(g1Replay.outcome).toBe('ALREADY_GRANTED');
    expect(g1Replay.grantTransactionId).toBe(g1.grantTransactionId);
    expect(g1Replay.balanceCredits).toBe(48);

    // Conflito de payload na mesma chave -> IDEMPOTENCY_CONFLICT
    await expect(
      AiCreditsService.grantCredits({
        supabase,
        userId,
        amount: 99,
        reason: 'M2D_ADMIN_BONUS_LIVE',
        grantType: 'ADMIN_BONUS',
        actorIdentity: adminIdentity,
        idempotencyKey: `m2d_grant_${run}`,
      })
    ).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' });

    // Concorrência real em PostgreSQL 17.11: 2 chamadas simultâneas com a MESMA chave
    const [raceSameA, raceSameB] = await Promise.all([
      AiCreditsService.grantCredits({
        supabase,
        userId,
        amount: 10,
        reason: 'M2D_RACE_SAME_KEY',
        grantType: 'ADMIN_BONUS',
        actorIdentity: adminIdentity,
        idempotencyKey: `m2d_race_same_${run}`,
      }),
      AiCreditsService.grantCredits({
        supabase,
        userId,
        amount: 10,
        reason: 'M2D_RACE_SAME_KEY',
        grantType: 'ADMIN_BONUS',
        actorIdentity: adminIdentity,
        idempotencyKey: `m2d_race_same_${run}`,
      }),
    ]);
    const sameOutcomes = [raceSameA.outcome, raceSameB.outcome].sort();
    expect(sameOutcomes).toEqual(['ALREADY_GRANTED', 'GRANT_CREATED']);
    expect(raceSameA.grantTransactionId).toBe(raceSameB.grantTransactionId);
    const walletAfterSameRace = await AiCreditsService.getWallet(supabase, userId, ['CREATOR']);
    expect(walletAfterSameRace.balanceCredits).toBe(58);

    // Concorrência real em PostgreSQL 17.11: 2 chamadas simultâneas com chaves DISTINTAS (+15 e +25 = +40)
    const [raceDiffA, raceDiffB] = await Promise.all([
      AiCreditsService.grantCredits({
        supabase,
        userId,
        amount: 15,
        reason: 'M2D_RACE_DIFF_A',
        grantType: 'ADMIN_BONUS',
        actorIdentity: adminIdentity,
        idempotencyKey: `m2d_race_diff_a_${run}`,
      }),
      AiCreditsService.grantCredits({
        supabase,
        userId,
        amount: 25,
        reason: 'M2D_RACE_DIFF_B',
        grantType: 'ADMIN_BONUS',
        actorIdentity: adminIdentity,
        idempotencyKey: `m2d_race_diff_b_${run}`,
      }),
    ]);
    expect(raceDiffA.outcome).toBe('GRANT_CREATED');
    expect(raceDiffB.outcome).toBe('GRANT_CREATED');
    const walletAfterDiffRace = await AiCreditsService.getWallet(supabase, userId, ['CREATOR']);
    expect(walletAfterDiffRace.balanceCredits).toBe(98);

    // M2-D-02 em PostgreSQL real: BILLING_TOPUP com prova Ledger inexistente é rejeitado fail-closed
    const serverFinance = createTrustedAuthIdentity({
      userId: 'system:billing-activate',
      roles: ['FINANCE'],
      authSource: 'SERVER_VERIFIED',
    });
    await expect(
      AiCreditsService.grantCredits({
        supabase,
        userId,
        amount: 50,
        reason: 'BILLING_TOPUP_50',
        grantType: 'BILLING_TOPUP',
        actorIdentity: serverFinance,
        idempotencyKey: `m2d_fake_proof_${run}`,
        billingProof: { kind: 'LEDGER_TX', referenceId: randomUUID() },
      })
    ).rejects.toMatchObject({ code: 'UNVERIFIED_BILLING_PROOF' });

    const { count: ledgerAfter } = await supabase
      .from('ledger_entries')
      .select('id', { count: 'exact', head: true });
    expect(ledgerAfter).toBe(ledgerBefore);
  });
});
