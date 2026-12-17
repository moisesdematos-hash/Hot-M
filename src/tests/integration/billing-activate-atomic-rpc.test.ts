import { describe, it, expect, beforeAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import {
  assertVerifiedLocalHotmTestEnv,
  createIsolatedTestUser,
  ensureLedgerAccount,
  seedLedgerCredit,
  signInIsolatedUserClient,
  unwrapActivateRpcRow,
  EXPECTED_LOCAL_CONTAINER,
  type VerifiedLocalPgEnv,
} from './helpers/billing-pg-test-helper';

let env: VerifiedLocalPgEnv;
const matureDate = () => new Date(Date.now() - 15 * 24 * 60 * 60 * 1000).toISOString();
const recentDate = () => new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();

describe('Fase 1B-TEST — Integração Real da RPC public.activate_ai_plan_atomic() (PostgreSQL 17.11 HOT-M-TESTES)', () => {
  beforeAll(async () => {
    // Falha explicitamente se o ambiente local isolado PG 17.11 não puder ser comprovado (zero falso PASS)
    env = await assertVerifiedLocalHotmTestEnv();
  }, 20000);

  // =========================================================================
  // 1. CENÁRIOS FUNCIONAIS
  // =========================================================================
  it('1. Activação PRO válida: débito 990000 AOA em CREATOR_BALANCE, crédito em PLATFORM_REVENUE, +300 créditos e registo completo', async () => {
    const { supabase } = env;
    const { userId } = await createIsolatedTestUser(supabase, 'rpc_pro');
    const accId = await ensureLedgerAccount(supabase, userId, 'CREATOR_BALANCE');
    await seedLedgerCredit(supabase, accId, 5000000, 'SALE', matureDate());

    const key = `rpc_pro_${randomUUID()}`;
    const hash = `hash_pro_${randomUUID()}`;

    const { data, error } = await supabase.rpc('activate_ai_plan_atomic', {
      p_user_id: userId,
      p_plan_id: 'PRO',
      p_idempotency_key: key,
      p_request_hash: hash,
      p_metadata: { source: 'fase1b-test' },
    });
    expect(error).toBeNull();

    const row = unwrapActivateRpcRow(data);
    expect(row.outcome).toBe('ACTIVATED');
    expect(row.amount_minor).toBe(990000);
    expect(row.currency).toBe('AOA');
    expect(row.credits_granted).toBe(300);
    expect(row.available_before_minor).toBe(5000000);
    expect(row.available_after_minor).toBe(4010000);
    expect(row.balance_credits).toBe(330);
    expect(row.plan_tier).toBe('PRO');
    expect(row.monthly_allowance).toBe(300);

    // Verificar 5 tabelas (sempre validando error antes dos dados)
    const { data: ltx, error: ltxErr } = await supabase
      .from('ledger_transactions')
      .select('id, reference_id, transaction_type, currency')
      .eq('id', row.ledger_transaction_id!)
      .single();
    expect(ltxErr).toBeNull();
    expect(ltx?.reference_id).toBe(row.activation_id);
    expect(ltx?.transaction_type).toBe('PLATFORM_SUBSCRIPTION');
    expect(ltx?.currency).toBe('AOA');

    const { data: entries, error: entErr } = await supabase
      .from('ledger_entries')
      .select('account_id, direction, amount_minor')
      .eq('transaction_id', row.ledger_transaction_id!);
    expect(entErr).toBeNull();
    expect(entries).toHaveLength(2);
    const debit = entries?.find((e) => e.direction === 'DEBIT');
    const credit = entries?.find((e) => e.direction === 'CREDIT');
    expect(debit?.account_id).toBe(accId);
    expect(Number(debit?.amount_minor)).toBe(990000);
    expect(Number(credit?.amount_minor)).toBe(990000);

    const { data: creditTx, error: ctxErr } = await supabase
      .from('ai_credit_transactions')
      .select('id, delta_credits, operation, idempotency_key')
      .eq('id', row.credit_transaction_id!)
      .single();
    expect(ctxErr).toBeNull();
    expect(creditTx?.delta_credits).toBe(300);
    expect(creditTx?.operation).toBe('GRANT_BILLING_SUBSCRIPTION');

    const { data: wallet, error: walErr } = await supabase
      .from('ai_credit_wallets')
      .select('balance_credits, plan_tier, monthly_allowance')
      .eq('user_id', userId)
      .single();
    expect(walErr).toBeNull();
    expect(wallet).toEqual({ balance_credits: 330, plan_tier: 'PRO', monthly_allowance: 300 });

    const { data: act, error: actErr } = await supabase
      .from('ai_billing_activations')
      .select('id, plan_id, amount_minor, credits_granted, plan_tier_applied')
      .eq('id', row.activation_id!)
      .single();
    expect(actErr).toBeNull();
    expect(act?.plan_id).toBe('PRO');
    expect(Number(act?.amount_minor)).toBe(990000);
    expect(act?.credits_granted).toBe(300);
    expect(act?.plan_tier_applied).toBe('PRO');
  });

  it('2. Activação STUDIO válida: débito 2490000 AOA, +1200 créditos, tier AGENCY e monthly_allowance 1200', async () => {
    const { supabase } = env;
    const { userId } = await createIsolatedTestUser(supabase, 'rpc_studio');
    const accId = await ensureLedgerAccount(supabase, userId, 'CREATOR_BALANCE');
    await seedLedgerCredit(supabase, accId, 5000000, 'SALE', matureDate());

    const { data, error } = await supabase.rpc('activate_ai_plan_atomic', {
      p_user_id: userId,
      p_plan_id: 'STUDIO',
      p_idempotency_key: `rpc_studio_${randomUUID()}`,
      p_request_hash: `hash_studio_${randomUUID()}`,
    });
    expect(error).toBeNull();

    const row = unwrapActivateRpcRow(data);
    expect(row.outcome).toBe('ACTIVATED');
    expect(row.amount_minor).toBe(2490000);
    expect(row.credits_granted).toBe(1200);
    expect(row.balance_credits).toBe(1230);
    expect(row.plan_tier).toBe('AGENCY');
    expect(row.monthly_allowance).toBe(1200);
  });

  it('3. Recargas TOPUP_50 e TOPUP_200 em carteira AGENCY: adicionam +50 e +200 créditos sem alterar tier nem monthly_allowance', async () => {
    const { supabase } = env;
    const { userId } = await createIsolatedTestUser(supabase, 'rpc_topups');
    const accId = await ensureLedgerAccount(supabase, userId, 'CREATOR_BALANCE');
    await seedLedgerCredit(supabase, accId, 6000000, 'SALE', matureDate());

    // Primeiro promove para AGENCY (STUDIO)
    const studioRes = await supabase.rpc('activate_ai_plan_atomic', {
      p_user_id: userId,
      p_plan_id: 'STUDIO',
      p_idempotency_key: `st_${randomUUID()}`,
      p_request_hash: `hst_${randomUUID()}`,
    });
    expect(studioRes.error).toBeNull();
    expect(unwrapActivateRpcRow(studioRes.data).plan_tier).toBe('AGENCY');

    const top50 = await supabase.rpc('activate_ai_plan_atomic', {
      p_user_id: userId,
      p_plan_id: 'TOPUP_50',
      p_idempotency_key: `t50_${randomUUID()}`,
      p_request_hash: `ht50_${randomUUID()}`,
    });
    expect(top50.error).toBeNull();
    const r50 = unwrapActivateRpcRow(top50.data);
    expect(r50.outcome).toBe('ACTIVATED');
    expect(r50.amount_minor).toBe(250000);
    expect(r50.credits_granted).toBe(50);
    expect(r50.plan_tier).toBe('AGENCY');
    expect(r50.monthly_allowance).toBe(1200);
    expect(r50.balance_credits).toBe(1280);

    const top200 = await supabase.rpc('activate_ai_plan_atomic', {
      p_user_id: userId,
      p_plan_id: 'TOPUP_200',
      p_idempotency_key: `t200_${randomUUID()}`,
      p_request_hash: `ht200_${randomUUID()}`,
    });
    expect(top200.error).toBeNull();
    const r200 = unwrapActivateRpcRow(top200.data);
    expect(r200.outcome).toBe('ACTIVATED');
    expect(r200.amount_minor).toBe(800000);
    expect(r200.credits_granted).toBe(200);
    expect(r200.plan_tier).toBe('AGENCY');
    expect(r200.monthly_allowance).toBe(1200);
    expect(r200.balance_credits).toBe(1480);
  });

  it('4. Replay idempotente (mesma chave + mesmo hash) devolve ALREADY_ACTIVATED e conflito (hash diferente) devolve IDEMPOTENCY_CONFLICT', async () => {
    const { supabase } = env;
    const { userId } = await createIsolatedTestUser(supabase, 'rpc_idemp');
    const accId = await ensureLedgerAccount(supabase, userId, 'CREATOR_BALANCE');
    await seedLedgerCredit(supabase, accId, 5000000, 'SALE', matureDate());

    const key = `idemp_${randomUUID()}`;
    const hashA = `hashA_${randomUUID()}`;
    const hashB = `hashB_${randomUUID()}`;

    const first = await supabase.rpc('activate_ai_plan_atomic', {
      p_user_id: userId,
      p_plan_id: 'PRO',
      p_idempotency_key: key,
      p_request_hash: hashA,
    });
    expect(first.error).toBeNull();
    const rFirst = unwrapActivateRpcRow(first.data);
    expect(rFirst.outcome).toBe('ACTIVATED');

    const replay = await supabase.rpc('activate_ai_plan_atomic', {
      p_user_id: userId,
      p_plan_id: 'PRO',
      p_idempotency_key: key,
      p_request_hash: hashA,
    });
    expect(replay.error).toBeNull();
    const rReplay = unwrapActivateRpcRow(replay.data);
    expect(rReplay.outcome).toBe('ALREADY_ACTIVATED');
    expect(rReplay.activation_id).toBe(rFirst.activation_id);
    expect(rReplay.ledger_transaction_id).toBe(rFirst.ledger_transaction_id);
    expect(rReplay.credit_transaction_id).toBe(rFirst.credit_transaction_id);
    expect(rReplay.amount_minor).toBe(990000);
    expect(rReplay.credits_granted).toBe(300);
    expect(rReplay.available_before_minor).toBeNull();
    expect(rReplay.available_after_minor).toBeNull();
    expect(rReplay.balance_credits).toBe(330);

    const conflict = await supabase.rpc('activate_ai_plan_atomic', {
      p_user_id: userId,
      p_plan_id: 'STUDIO',
      p_idempotency_key: key,
      p_request_hash: hashB,
    });
    expect(conflict.error).toBeNull();
    const rConflict = unwrapActivateRpcRow(conflict.data);
    expect(rConflict.outcome).toBe('IDEMPOTENCY_CONFLICT');
    expect(rConflict.credits_granted).toBe(0);
    expect(rConflict.balance_credits).toBe(330);

    const { data: debits, error: debErr } = await supabase
      .from('ledger_entries')
      .select('id')
      .eq('account_id', accId)
      .eq('direction', 'DEBIT');
    expect(debErr).toBeNull();
    expect(debits).toHaveLength(1);
  });

  it('5. Plano inexistente e parâmetros inválidos (chave vazia, ephemeral:, hash vazio, user null) devolvem INVALID_REQUEST', async () => {
    const { supabase } = env;
    const { userId } = await createIsolatedTestUser(supabase, 'rpc_invalid');

    const invalidCases = [
      { p_user_id: userId, p_plan_id: 'STARTER', p_idempotency_key: 'k1', p_request_hash: 'h1' },
      { p_user_id: userId, p_plan_id: 'PLANO_FAKE', p_idempotency_key: 'k2', p_request_hash: 'h2' },
      { p_user_id: userId, p_plan_id: 'PRO', p_idempotency_key: '   ', p_request_hash: 'h3' },
      { p_user_id: userId, p_plan_id: 'PRO', p_idempotency_key: 'ephemeral:123', p_request_hash: 'h4' },
      { p_user_id: userId, p_plan_id: 'PRO', p_idempotency_key: 'k5', p_request_hash: '' },
      { p_user_id: null, p_plan_id: 'PRO', p_idempotency_key: 'k6', p_request_hash: 'h6' },
    ];

    for (const args of invalidCases) {
      const { data, error } = await supabase.rpc('activate_ai_plan_atomic', args);
      expect(error).toBeNull();
      expect(unwrapActivateRpcRow(data).outcome).toBe('INVALID_REQUEST');
    }
  });

  it('6. Ausência de CREATOR_BALANCE e existência exclusiva de SELLER_RECEIVABLE devolvem CREATOR_ACCOUNT_NOT_FOUND', async () => {
    const { supabase } = env;
    const uNoAcc = await createIsolatedTestUser(supabase, 'rpc_noacc');
    const r1 = await supabase.rpc('activate_ai_plan_atomic', {
      p_user_id: uNoAcc.userId,
      p_plan_id: 'PRO',
      p_idempotency_key: `noacc_${randomUUID()}`,
      p_request_hash: `h_${randomUUID()}`,
    });
    expect(r1.error).toBeNull();
    expect(unwrapActivateRpcRow(r1.data).outcome).toBe('CREATOR_ACCOUNT_NOT_FOUND');

    const uSeller = await createIsolatedTestUser(supabase, 'rpc_seller');
    const sellerAcc = await ensureLedgerAccount(supabase, uSeller.userId, 'SELLER_RECEIVABLE');
    await seedLedgerCredit(supabase, sellerAcc, 5000000, 'SALE', matureDate());

    const r2 = await supabase.rpc('activate_ai_plan_atomic', {
      p_user_id: uSeller.userId,
      p_plan_id: 'PRO',
      p_idempotency_key: `seller_${randomUUID()}`,
      p_request_hash: `h_${randomUUID()}`,
    });
    expect(r2.error).toBeNull();
    expect(unwrapActivateRpcRow(r2.data).outcome).toBe('CREATOR_ACCOUNT_NOT_FOUND');
  });

  it('7. Holding de SALE < 7 dias é rejeitado (INSUFFICIENT_BALANCE) e SALE > 7 dias permite activação', async () => {
    const { supabase } = env;
    const { userId } = await createIsolatedTestUser(supabase, 'rpc_hold');
    const accId = await ensureLedgerAccount(supabase, userId, 'CREATOR_BALANCE');
    await seedLedgerCredit(supabase, accId, 2000000, 'SALE', recentDate()); // 20.000 Kz < 7 dias

    const rHold = await supabase.rpc('activate_ai_plan_atomic', {
      p_user_id: userId,
      p_plan_id: 'PRO',
      p_idempotency_key: `hold_${randomUUID()}`,
      p_request_hash: `h_${randomUUID()}`,
    });
    expect(rHold.error).toBeNull();
    const rowHold = unwrapActivateRpcRow(rHold.data);
    expect(rowHold.outcome).toBe('INSUFFICIENT_BALANCE');
    expect(rowHold.available_before_minor).toBe(0);

    // Saldo maduro insuficiente (5.000 Kz < 9.900 Kz)
    await seedLedgerCredit(supabase, accId, 500000, 'SALE', matureDate());
    const rLow = await supabase.rpc('activate_ai_plan_atomic', {
      p_user_id: userId,
      p_plan_id: 'PRO',
      p_idempotency_key: `low_${randomUUID()}`,
      p_request_hash: `h_${randomUUID()}`,
    });
    expect(rLow.error).toBeNull();
    const rowLow = unwrapActivateRpcRow(rLow.data);
    expect(rowLow.outcome).toBe('INSUFFICIENT_BALANCE');
    expect(rowLow.available_before_minor).toBe(500000);

    // Completar saldo maduro (> 7 dias) -> agora activa com sucesso
    await seedLedgerCredit(supabase, accId, 1000000, 'SALE', matureDate());
    const rOk = await supabase.rpc('activate_ai_plan_atomic', {
      p_user_id: userId,
      p_plan_id: 'PRO',
      p_idempotency_key: `ok_${randomUUID()}`,
      p_request_hash: `h_${randomUUID()}`,
    });
    expect(rOk.error).toBeNull();
    const rowOk = unwrapActivateRpcRow(rOk.data);
    expect(rowOk.outcome).toBe('ACTIVATED');
    expect(rowOk.available_before_minor).toBe(1500000);
    expect(rowOk.available_after_minor).toBe(510000);
  });

  it('8. Downgrade AGENCY -> PRO devolve PLAN_DOWNGRADE_NOT_ALLOWED sem débito, sem créditos e sem alteração da carteira', async () => {
    const { supabase } = env;
    const { userId } = await createIsolatedTestUser(supabase, 'rpc_down');
    const accId = await ensureLedgerAccount(supabase, userId, 'CREATOR_BALANCE');
    await seedLedgerCredit(supabase, accId, 5000000, 'SALE', matureDate());

    const st = await supabase.rpc('activate_ai_plan_atomic', {
      p_user_id: userId,
      p_plan_id: 'STUDIO',
      p_idempotency_key: `st_${randomUUID()}`,
      p_request_hash: `hst_${randomUUID()}`,
    });
    expect(st.error).toBeNull();

    const down = await supabase.rpc('activate_ai_plan_atomic', {
      p_user_id: userId,
      p_plan_id: 'PRO',
      p_idempotency_key: `down_${randomUUID()}`,
      p_request_hash: `hdown_${randomUUID()}`,
    });
    expect(down.error).toBeNull();
    const rowDown = unwrapActivateRpcRow(down.data);
    expect(rowDown.outcome).toBe('PLAN_DOWNGRADE_NOT_ALLOWED');
    expect(rowDown.credits_granted).toBe(0);
    expect(rowDown.plan_tier).toBe('AGENCY');
    expect(rowDown.monthly_allowance).toBe(1200);
    expect(rowDown.balance_credits).toBe(1230);

    const { data: debits, error: debErr } = await supabase
      .from('ledger_entries')
      .select('amount_minor')
      .eq('account_id', accId)
      .eq('direction', 'DEBIT');
    expect(debErr).toBeNull();
    expect(debits).toHaveLength(1);
    expect(Number(debits?.[0]?.amount_minor)).toBe(2490000);
  });

  // =========================================================================
  // 2. ATOMICIDADE E ROLLBACK INTEGRAL (FALHA INJECTADA)
  // =========================================================================
  it('9. Falha injectada após movimentos Ledger força ROLLBACK integral em todas as 5 tabelas', async () => {
    const { supabase } = env;
    const { userId } = await createIsolatedTestUser(supabase, 'rpc_rollback');
    const accId = await ensureLedgerAccount(supabase, userId, 'CREATOR_BALANCE');
    await seedLedgerCredit(supabase, accId, 2000000, 'SALE', matureDate());

    const conflictKey = `inject_rb_${randomUUID()}`;
    const { error: preErr } = await supabase.from('ai_credit_transactions').insert({
      user_id: userId,
      delta_credits: 1,
      operation: 'INJECTED_COLLISION_MARKER',
      idempotency_key: `billing_activation:${userId}:${conflictKey}`,
      metadata: { test: 'fase1b_rollback' },
    });
    expect(preErr).toBeNull();

    const { count: ltxBefore, error: c1Err } = await supabase
      .from('ledger_transactions')
      .select('id', { count: 'exact', head: true });
    expect(c1Err).toBeNull();

    const { error: rpcErr } = await supabase.rpc('activate_ai_plan_atomic', {
      p_user_id: userId,
      p_plan_id: 'PRO',
      p_idempotency_key: conflictKey,
      p_request_hash: `hrb_${randomUUID()}`,
    });
    expect(rpcErr).not.toBeNull();
    expect(rpcErr?.code).toBe('23505');

    const { count: ltxAfter, error: c2Err } = await supabase
      .from('ledger_transactions')
      .select('id', { count: 'exact', head: true });
    expect(c2Err).toBeNull();
    expect(ltxAfter).toBe(ltxBefore);

    const { data: debits, error: debErr } = await supabase
      .from('ledger_entries')
      .select('id')
      .eq('account_id', accId)
      .eq('direction', 'DEBIT');
    expect(debErr).toBeNull();
    expect(debits).toHaveLength(0);

    const { data: acts, error: actErr } = await supabase
      .from('ai_billing_activations')
      .select('id')
      .eq('user_id', userId);
    expect(actErr).toBeNull();
    expect(acts).toHaveLength(0);

    const { data: wallet, error: walErr } = await supabase
      .from('ai_credit_wallets')
      .select('user_id')
      .eq('user_id', userId)
      .maybeSingle();
    expect(walErr).toBeNull();
    expect(wallet).toBeNull();
  });

  // =========================================================================
  // 3. CONCORRÊNCIA REAL (3 CENÁRIOS SIMULTÂNEOS)
  // =========================================================================
  it('10. Concorrência (mesma chave + mesmo hash): 1 ACTIVATED + 1 ALREADY_ACTIVATED, 1 débito, 1 crédito, 1 activação', async () => {
    const { supabase } = env;
    const { userId } = await createIsolatedTestUser(supabase, 'rpc_c1');
    const accId = await ensureLedgerAccount(supabase, userId, 'CREATOR_BALANCE');
    await seedLedgerCredit(supabase, accId, 3000000, 'SALE', matureDate());

    const key = `c1_${randomUUID()}`;
    const hash = `hc1_${randomUUID()}`;

    const [a, b] = await Promise.all([
      supabase.rpc('activate_ai_plan_atomic', {
        p_user_id: userId,
        p_plan_id: 'PRO',
        p_idempotency_key: key,
        p_request_hash: hash,
      }),
      supabase.rpc('activate_ai_plan_atomic', {
        p_user_id: userId,
        p_plan_id: 'PRO',
        p_idempotency_key: key,
        p_request_hash: hash,
      }),
    ]);
    expect(a.error).toBeNull();
    expect(b.error).toBeNull();
    const rA = unwrapActivateRpcRow(a.data);
    const rB = unwrapActivateRpcRow(b.data);
    expect([rA.outcome, rB.outcome].sort()).toEqual(['ACTIVATED', 'ALREADY_ACTIVATED']);
    expect(rA.activation_id).toBe(rB.activation_id);

    const { data: debits, error: dErr } = await supabase
      .from('ledger_entries')
      .select('id')
      .eq('account_id', accId)
      .eq('direction', 'DEBIT');
    expect(dErr).toBeNull();
    expect(debits).toHaveLength(1);

    const { data: acts, error: aErr } = await supabase
      .from('ai_billing_activations')
      .select('id')
      .eq('user_id', userId);
    expect(aErr).toBeNull();
    expect(acts).toHaveLength(1);
  }, 20000);

  it('11. Concorrência (mesma chave + hashes diferentes): 1 ACTIVATED + 1 IDEMPOTENCY_CONFLICT, 1 débito, 1 activação', async () => {
    const { supabase } = env;
    const { userId } = await createIsolatedTestUser(supabase, 'rpc_c2');
    const accId = await ensureLedgerAccount(supabase, userId, 'CREATOR_BALANCE');
    await seedLedgerCredit(supabase, accId, 4000000, 'SALE', matureDate());

    const key = `c2_${randomUUID()}`;
    const [a, b] = await Promise.all([
      supabase.rpc('activate_ai_plan_atomic', {
        p_user_id: userId,
        p_plan_id: 'PRO',
        p_idempotency_key: key,
        p_request_hash: `hash_pro_${randomUUID()}`,
      }),
      supabase.rpc('activate_ai_plan_atomic', {
        p_user_id: userId,
        p_plan_id: 'STUDIO',
        p_idempotency_key: key,
        p_request_hash: `hash_studio_${randomUUID()}`,
      }),
    ]);
    expect(a.error).toBeNull();
    expect(b.error).toBeNull();
    const rA = unwrapActivateRpcRow(a.data);
    const rB = unwrapActivateRpcRow(b.data);
    expect([rA.outcome, rB.outcome].sort()).toEqual(['ACTIVATED', 'IDEMPOTENCY_CONFLICT']);

    const { data: debits, error: dErr } = await supabase
      .from('ledger_entries')
      .select('id')
      .eq('account_id', accId)
      .eq('direction', 'DEBIT');
    expect(dErr).toBeNull();
    expect(debits).toHaveLength(1);

    const { data: acts, error: aErr } = await supabase
      .from('ai_billing_activations')
      .select('id')
      .eq('user_id', userId);
    expect(aErr).toBeNull();
    expect(acts).toHaveLength(1);
  }, 20000);

  it('12. Concorrência (chaves diferentes + saldo para apenas 1 compra): 1 ACTIVATED + 1 INSUFFICIENT_BALANCE, zero saldo negativo', async () => {
    const { supabase } = env;
    const { userId } = await createIsolatedTestUser(supabase, 'rpc_c3');
    const accId = await ensureLedgerAccount(supabase, userId, 'CREATOR_BALANCE');
    await seedLedgerCredit(supabase, accId, 1000000, 'SALE', matureDate()); // 10.000 Kz vs 2x 9.900 Kz

    const [a, b] = await Promise.all([
      supabase.rpc('activate_ai_plan_atomic', {
        p_user_id: userId,
        p_plan_id: 'PRO',
        p_idempotency_key: `c3_a_${randomUUID()}`,
        p_request_hash: `hc3_a_${randomUUID()}`,
      }),
      supabase.rpc('activate_ai_plan_atomic', {
        p_user_id: userId,
        p_plan_id: 'PRO',
        p_idempotency_key: `c3_b_${randomUUID()}`,
        p_request_hash: `hc3_b_${randomUUID()}`,
      }),
    ]);
    expect(a.error).toBeNull();
    expect(b.error).toBeNull();
    const rA = unwrapActivateRpcRow(a.data);
    const rB = unwrapActivateRpcRow(b.data);
    expect([rA.outcome, rB.outcome].sort()).toEqual(['ACTIVATED', 'INSUFFICIENT_BALANCE']);

    const { data: debits, error: dErr } = await supabase
      .from('ledger_entries')
      .select('amount_minor')
      .eq('account_id', accId)
      .eq('direction', 'DEBIT');
    expect(dErr).toBeNull();
    expect(debits).toHaveLength(1);
    expect(Number(debits?.[0]?.amount_minor)).toBe(990000);
  }, 20000);

  // =========================================================================
  // 4. SEGURANÇA, PRIVILÉGIOS E RLS (SEM ALTERAR POLÍTICAS)
  // =========================================================================
  it('13. Segurança PostgreSQL: SECURITY DEFINER, search_path fixo, EXECUTE negado a anon/authenticated e RLS isolado', async () => {
    const { supabase, anonClient, url, anonKey } = env;

    // 13.1 Verificar pg_proc directamente em PostgreSQL 17.11
    const procOut = execFileSync(
      'docker',
      [
        'exec',
        '-i',
        EXPECTED_LOCAL_CONTAINER,
        'psql',
        '-U',
        'postgres',
        '-d',
        'postgres',
        '-t',
        '-A',
        '-c',
        "SELECT p.prosecdef || '|' || array_to_string(p.proconfig, ',') || '|' || has_function_privilege('public', p.oid, 'EXECUTE') || '|' || has_function_privilege('anon', p.oid, 'EXECUTE') || '|' || has_function_privilege('authenticated', p.oid, 'EXECUTE') || '|' || has_function_privilege('service_role', p.oid, 'EXECUTE') FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.proname = 'activate_ai_plan_atomic';",
      ],
      { encoding: 'utf8', timeout: 10000 }
    ).trim();
    expect(procOut).toBe('true|search_path=public, pg_temp|false|false|false|true');

    // 13.2 anon não pode executar a RPC (42501)
    const anonRpc = await anonClient.rpc('activate_ai_plan_atomic', {
      p_user_id: randomUUID(),
      p_plan_id: 'PRO',
      p_idempotency_key: 'anon_try',
      p_request_hash: 'anon_hash',
    });
    expect(anonRpc.error).not.toBeNull();
    expect(anonRpc.error?.code).toBe('42501');

    // 13.3 Criar 2 utilizadores autenticados reais (User A e User B)
    const userA = await createIsolatedTestUser(supabase, 'rls_a');
    const userB = await createIsolatedTestUser(supabase, 'rls_b');
    const accA = await ensureLedgerAccount(supabase, userA.userId, 'CREATOR_BALANCE');
    await seedLedgerCredit(supabase, accA, 2000000, 'SALE', matureDate());

    const actA = await supabase.rpc('activate_ai_plan_atomic', {
      p_user_id: userA.userId,
      p_plan_id: 'PRO',
      p_idempotency_key: `rls_a_${randomUUID()}`,
      p_request_hash: `hrls_${randomUUID()}`,
    });
    expect(actA.error).toBeNull();
    const actARow = unwrapActivateRpcRow(actA.data);

    const clientA = await signInIsolatedUserClient(url, anonKey, userA.email, userA.password);
    const clientB = await signInIsolatedUserClient(url, anonKey, userB.email, userB.password);

    // authenticated não pode executar a RPC (42501)
    const authRpc = await clientA.rpc('activate_ai_plan_atomic', {
      p_user_id: userA.userId,
      p_plan_id: 'PRO',
      p_idempotency_key: 'auth_try',
      p_request_hash: 'auth_hash',
    });
    expect(authRpc.error).not.toBeNull();
    expect(authRpc.error?.code).toBe('42501');

    // RLS de ai_billing_activations: User A lê o seu registo; User B vê 0 registos
    const readA = await clientA
      .from('ai_billing_activations')
      .select('id, user_id')
      .eq('id', actARow.activation_id!);
    expect(readA.error).toBeNull();
    expect(readA.data).toHaveLength(1);
    expect(readA.data?.[0]?.user_id).toBe(userA.userId);

    const readB = await clientB
      .from('ai_billing_activations')
      .select('id, user_id')
      .eq('id', actARow.activation_id!);
    expect(readB.error).toBeNull();
    expect(readB.data).toHaveLength(0);

    // Catálogo: authenticated pode ler os 4 planos activos, mas NÃO pode escrever
    const readCat = await clientA.from('ai_billing_plan_catalog').select('plan_id');
    expect(readCat.error).toBeNull();
    expect(readCat.data?.length).toBeGreaterThanOrEqual(4);

    const writeCat = await clientA.from('ai_billing_plan_catalog').insert({
      plan_id: 'PRO',
      plan_kind: 'SUBSCRIPTION',
      display_name: 'Forged',
      currency: 'AOA',
      price_minor: 1,
      credits_amount: 99999,
      target_plan_tier: 'AGENCY',
      target_monthly_allowance: 99999,
    });
    expect(writeCat.error).not.toBeNull();
    expect(writeCat.error?.code).toBe('42501');

    const writeAct = await clientA.from('ai_billing_activations').insert({
      user_id: userA.userId,
      idempotency_key: 'forged',
      request_hash: 'forged',
      plan_id: 'PRO',
      plan_kind: 'SUBSCRIPTION',
      amount_minor: 1,
      currency: 'AOA',
      credits_granted: 999,
      plan_tier_applied: 'PRO',
      ledger_transaction_id: randomUUID(),
      credit_transaction_id: randomUUID(),
      balance_credits_after: 999,
      monthly_allowance_after: 300,
    });
    expect(writeAct.error).not.toBeNull();
    expect(writeAct.error?.code).toBe('42501');
  }, 20000);
});
