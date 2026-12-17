import { describe, it, expect, beforeAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  assertVerifiedLocalHotmTestEnv,
  createIsolatedTestUser,
  ensureLedgerAccount,
  seedLedgerCredit,
  unwrapActivateRpcRow,
  EXPECTED_LOCAL_CONTAINER,
  type VerifiedLocalPgEnv,
} from './helpers/billing-pg-test-helper';

let env: VerifiedLocalPgEnv;
const matureDate = () => new Date(Date.now() - 15 * 24 * 60 * 60 * 1000).toISOString();

async function createIsolatedProduct(supabase: SupabaseClient, creatorId: string, label: string): Promise<string> {
  const slug = `p0-${label}-${randomUUID().slice(0, 8)}`;
  const { data, error } = await supabase
    .from('products')
    .insert({
      creator_id: creatorId,
      title: `Produto P0 ${label}`,
      slug,
      description: 'Produto isolado para testes de concorrência P0',
      product_type: 'COURSE',
      status: 'PUBLISHED',
    })
    .select('id')
    .single();
  if (error || !data?.id) {
    throw new Error(`createIsolatedProduct falhou: ${error?.message || 'sem id'}`);
  }
  return String(data.id);
}

async function seedLedgerDebit(
  _supabase: SupabaseClient,
  accountId: string,
  amountMinor: number,
  transactionType: string,
  createdAtIso: string
): Promise<string> {
  const refId = randomUUID();
  const safeTxType = transactionType.replace(/'/g, "''");
  const safeDesc = `Seed DEBIT ${safeTxType} ${amountMinor}`;
  const sql = `
    BEGIN;
    WITH plat AS (
      SELECT id FROM public.ledger_accounts
       WHERE owner_id IS NULL AND account_type = 'PAYMENT_CLEARING' AND currency = 'AOA' LIMIT 1
    ),
    ins_tx AS (
      INSERT INTO public.ledger_transactions (reference_id, transaction_type, description, currency, created_at)
      VALUES ('${refId}'::uuid, '${safeTxType}', '${safeDesc}', 'AOA', '${createdAtIso}'::timestamptz)
      RETURNING id
    ),
    ins_entries AS (
      INSERT INTO public.ledger_entries (transaction_id, account_id, direction, amount_minor, created_at)
      SELECT ins_tx.id, '${accountId}'::uuid, 'DEBIT', ${amountMinor}, '${createdAtIso}'::timestamptz FROM ins_tx
      UNION ALL
      SELECT ins_tx.id, plat.id, 'CREDIT', ${amountMinor}, '${createdAtIso}'::timestamptz FROM ins_tx, plat
    )
    SELECT id FROM ins_tx;
    COMMIT;
  `;
  const out = execFileSync(
    'docker',
    ['exec', '-i', EXPECTED_LOCAL_CONTAINER, 'psql', '-U', 'postgres', '-d', 'postgres', '-t', '-A', '-v', 'ON_ERROR_STOP=1'],
    { input: sql, encoding: 'utf8', timeout: 10000 }
  );
  const txId = out
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => /^[0-9a-f-]{36}$/i.test(l));
  if (!txId) throw new Error(`seedLedgerDebit falhou: ${out}`);
  return txId;
}

describe('Bloco 1 (P0) — Atomic Ledger Gateway: Concorrência Real Billing AI × Patrocínios + B1 + Segurança (PG 17.11 HOT-M-TESTES)', () => {
  beforeAll(async () => {
    env = await assertVerifiedLocalHotmTestEnv();
  }, 20000);

  it('ALG-01: Concorrência Billing AI (8.000 Kz) × Patrocínio (5.000 Kz) com saldo 10.000 Kz → exacto 1 aprovado + 1 INSUFFICIENT_BALANCE, zero double-spend', async () => {
    const { supabase } = env;
    const { userId } = await createIsolatedTestUser(supabase, 'alg01');
    const accId = await ensureLedgerAccount(supabase, userId, 'CREATOR_BALANCE');
    await seedLedgerCredit(supabase, accId, 1000000, 'SALE', matureDate()); // 10.000 Kz
    const productId = await createIsolatedProduct(supabase, userId, 'alg01');

    const [billingRes, sponRes] = await Promise.all([
      supabase.rpc('activate_ai_plan_atomic', {
        p_user_id: userId,
        p_plan_id: 'TOPUP_200', // 800.000 minor (8.000 Kz)
        p_idempotency_key: `alg01_bill_${randomUUID()}`,
        p_request_hash: `h_bill_${randomUUID()}`,
      }),
      supabase.rpc('create_sponsorship_atomic', {
        p_creator_id: userId,
        p_product_id: productId,
        p_plan_type: '7_DAYS', // 500.000 minor (5.000 Kz)
        p_idempotency_key: `alg01_spon_${randomUUID()}`,
        p_request_hash: `h_spon_${randomUUID()}`,
      }),
    ]);

    expect(billingRes.error).toBeNull();
    expect(sponRes.error).toBeNull();

    const billRow = unwrapActivateRpcRow(billingRes.data);
    const sponRow = (Array.isArray(sponRes.data) ? sponRes.data[0] : sponRes.data) as { outcome: string };

    const outcomes = [billRow.outcome, sponRow.outcome];
    const approvedCount = outcomes.filter((o) => o === 'ACTIVATED' || o === 'CREATED').length;
    const rejectedCount = outcomes.filter((o) => o === 'INSUFFICIENT_BALANCE').length;
    expect(approvedCount).toBe(1);
    expect(rejectedCount).toBe(1);

    const { data: debits, error: dErr } = await supabase
      .from('ledger_entries')
      .select('amount_minor')
      .eq('account_id', accId)
      .eq('direction', 'DEBIT');
    expect(dErr).toBeNull();
    expect(debits).toHaveLength(1);
    expect(Number(debits?.[0]?.amount_minor)).toBeLessThanOrEqual(1000000);
  }, 20000);

  it('ALG-02: 2× Patrocínio concorrente (5.000 Kz cada) com saldo 7.000 Kz → 1 CREATED + 1 INSUFFICIENT_BALANCE', async () => {
    const { supabase } = env;
    const { userId } = await createIsolatedTestUser(supabase, 'alg02');
    const accId = await ensureLedgerAccount(supabase, userId, 'CREATOR_BALANCE');
    await seedLedgerCredit(supabase, accId, 700000, 'SALE', matureDate());
    const productId = await createIsolatedProduct(supabase, userId, 'alg02');

    const [a, b] = await Promise.all([
      supabase.rpc('create_sponsorship_atomic', {
        p_creator_id: userId,
        p_product_id: productId,
        p_plan_type: '7_DAYS',
        p_idempotency_key: `alg02_a_${randomUUID()}`,
        p_request_hash: `h_a_${randomUUID()}`,
      }),
      supabase.rpc('create_sponsorship_atomic', {
        p_creator_id: userId,
        p_product_id: productId,
        p_plan_type: '7_DAYS',
        p_idempotency_key: `alg02_b_${randomUUID()}`,
        p_request_hash: `h_b_${randomUUID()}`,
      }),
    ]);

    expect(a.error).toBeNull();
    expect(b.error).toBeNull();
    const oA = (Array.isArray(a.data) ? a.data[0] : a.data).outcome;
    const oB = (Array.isArray(b.data) ? b.data[0] : b.data).outcome;
    expect([oA, oB].sort()).toEqual(['CREATED', 'INSUFFICIENT_BALANCE']);

    const { data: spons } = await supabase
      .from('product_sponsorships')
      .select('id')
      .eq('creator_id', userId);
    expect(spons).toHaveLength(1);
  }, 20000);

  it('ALG-04: Idempotência concorrente e IDEMPOTENCY_CONFLICT em create_sponsorship_atomic', async () => {
    const { supabase } = env;
    const { userId } = await createIsolatedTestUser(supabase, 'alg04');
    const accId = await ensureLedgerAccount(supabase, userId, 'CREATOR_BALANCE');
    await seedLedgerCredit(supabase, accId, 2000000, 'SALE', matureDate());
    const productId = await createIsolatedProduct(supabase, userId, 'alg04');

    const key = `alg04_key_${randomUUID()}`;
    const hash = `alg04_hash_${randomUUID()}`;

    const [a, b] = await Promise.all([
      supabase.rpc('create_sponsorship_atomic', {
        p_creator_id: userId,
        p_product_id: productId,
        p_plan_type: '7_DAYS',
        p_idempotency_key: key,
        p_request_hash: hash,
      }),
      supabase.rpc('create_sponsorship_atomic', {
        p_creator_id: userId,
        p_product_id: productId,
        p_plan_type: '7_DAYS',
        p_idempotency_key: key,
        p_request_hash: hash,
      }),
    ]);
    expect(a.error).toBeNull();
    expect(b.error).toBeNull();
    const rA = Array.isArray(a.data) ? a.data[0] : a.data;
    const rB = Array.isArray(b.data) ? b.data[0] : b.data;
    expect([rA.outcome, rB.outcome].sort()).toEqual(['ALREADY_CREATED', 'CREATED']);
    expect(rA.sponsorship_id).toBe(rB.sponsorship_id);

    const conflict = await supabase.rpc('create_sponsorship_atomic', {
      p_creator_id: userId,
      p_product_id: productId,
      p_plan_type: '30_DAYS',
      p_idempotency_key: key,
      p_request_hash: `other_hash_${randomUUID()}`,
    });
    expect(conflict.error).toBeNull();
    expect((Array.isArray(conflict.data) ? conflict.data[0] : conflict.data).outcome).toBe('IDEMPOTENCY_CONFLICT');

    const { data: debits } = await supabase
      .from('ledger_entries')
      .select('id')
      .eq('account_id', accId)
      .eq('direction', 'DEBIT');
    expect(debits).toHaveLength(1);
  }, 20000);

  it('ALG-05: Patrocínio sem conta CREATOR_BALANCE devolve CREATOR_ACCOUNT_NOT_FOUND (zero patrocínio grátis)', async () => {
    const { supabase } = env;
    const { userId } = await createIsolatedTestUser(supabase, 'alg05');
    const productId = await createIsolatedProduct(supabase, userId, 'alg05');

    const res = await supabase.rpc('create_sponsorship_atomic', {
      p_creator_id: userId,
      p_product_id: productId,
      p_plan_type: '7_DAYS',
      p_idempotency_key: `alg05_${randomUUID()}`,
      p_request_hash: `h05_${randomUUID()}`,
    });
    expect(res.error).toBeNull();
    expect((Array.isArray(res.data) ? res.data[0] : res.data).outcome).toBe('CREATOR_ACCOUNT_NOT_FOUND');

    const { data: spons } = await supabase.from('product_sponsorships').select('id').eq('creator_id', userId);
    expect(spons).toHaveLength(0);
  });

  it('ALG-16 / ALG-25 / ALG-26A (Fórmula B1 — D1 Opção A): crédito legado positivo isolado, passivo legado negativo deduzido e dívida compensada', async () => {
    const { supabase } = env;

    // 1. ALG-25: CREATOR_BALANCE = +10.000 Kz, SELLER_RECEIVABLE = +40.000 Kz -> crédito legado positivo NÃO financia STUDIO (24.900 Kz)
    const uPos = await createIsolatedTestUser(supabase, 'alg25');
    const cPos = await ensureLedgerAccount(supabase, uPos.userId, 'CREATOR_BALANCE');
    const sPos = await ensureLedgerAccount(supabase, uPos.userId, 'SELLER_RECEIVABLE');
    await seedLedgerCredit(supabase, cPos, 1000000, 'SALE', matureDate());
    await seedLedgerCredit(supabase, sPos, 4000000, 'SALE', matureDate());

    const rPos = await supabase.rpc('activate_ai_plan_atomic', {
      p_user_id: uPos.userId,
      p_plan_id: 'STUDIO',
      p_idempotency_key: `alg25_${randomUUID()}`,
      p_request_hash: `h25_${randomUUID()}`,
    });
    expect(rPos.error).toBeNull();
    const rowPos = unwrapActivateRpcRow(rPos.data);
    expect(rowPos.outcome).toBe('INSUFFICIENT_BALANCE');
    expect(rowPos.available_before_minor).toBe(1000000);

    // 2. ALG-26A: CREATOR_BALANCE = +50.000 Kz, SELLER_RECEIVABLE = -20.000 Kz -> disponível = 30.000 Kz
    const uNeg = await createIsolatedTestUser(supabase, 'alg26a');
    const cNeg = await ensureLedgerAccount(supabase, uNeg.userId, 'CREATOR_BALANCE');
    const sNeg = await ensureLedgerAccount(supabase, uNeg.userId, 'SELLER_RECEIVABLE');
    await seedLedgerCredit(supabase, cNeg, 5000000, 'SALE', matureDate());
    await seedLedgerDebit(supabase, sNeg, 2000000, 'WITHDRAWAL_HOLD', matureDate());
    const prodNeg = await createIsolatedProduct(supabase, uNeg.userId, 'alg26a');

    // STUDIO (24.900 Kz) + 30_DAYS (15.000 Kz) = 39.900 Kz > 30.000 Kz -> apenas 1 pode passar!
    const [bNeg, spNeg] = await Promise.all([
      supabase.rpc('activate_ai_plan_atomic', {
        p_user_id: uNeg.userId,
        p_plan_id: 'STUDIO',
        p_idempotency_key: `alg26_b_${randomUUID()}`,
        p_request_hash: `h26_b_${randomUUID()}`,
      }),
      supabase.rpc('create_sponsorship_atomic', {
        p_creator_id: uNeg.userId,
        p_product_id: prodNeg,
        p_plan_type: '30_DAYS',
        p_idempotency_key: `alg26_s_${randomUUID()}`,
        p_request_hash: `h26_s_${randomUUID()}`,
      }),
    ]);
    expect(bNeg.error).toBeNull();
    expect(spNeg.error).toBeNull();
    const oB = unwrapActivateRpcRow(bNeg.data).outcome;
    const oS = (Array.isArray(spNeg.data) ? spNeg.data[0] : spNeg.data).outcome;
    expect([oB, oS].filter((o) => o === 'ACTIVATED' || o === 'CREATED')).toHaveLength(1);
    expect([oB, oS].filter((o) => o === 'INSUFFICIENT_BALANCE')).toHaveLength(1);

    // 3. ALG-16: Saldo contabilístico negativo (-5.000 Kz) bloqueia compra até venda madura (+8.000 Kz) abater dívida
    const uDebt = await createIsolatedTestUser(supabase, 'alg16');
    const cDebt = await ensureLedgerAccount(supabase, uDebt.userId, 'CREATOR_BALANCE');
    await seedLedgerCredit(supabase, cDebt, 1000000, 'SALE', matureDate());
    await seedLedgerDebit(supabase, cDebt, 1500000, 'REFUND', matureDate()); // net = -500000

    const rBlocked = await supabase.rpc('activate_ai_plan_atomic', {
      p_user_id: uDebt.userId,
      p_plan_id: 'TOPUP_50',
      p_idempotency_key: `alg16_1_${randomUUID()}`,
      p_request_hash: `h16_1_${randomUUID()}`,
    });
    expect(rBlocked.error).toBeNull();
    expect(unwrapActivateRpcRow(rBlocked.data).outcome).toBe('INSUFFICIENT_BALANCE');
    expect(unwrapActivateRpcRow(rBlocked.data).available_before_minor).toBe(0);

    // Nova venda madura +8.000 Kz -> net = +3.000 Kz -> agora TOPUP_50 (2.500 Kz) passa com saldo final 500 Kz!
    await seedLedgerCredit(supabase, cDebt, 800000, 'SALE', matureDate());
    const rOk = await supabase.rpc('activate_ai_plan_atomic', {
      p_user_id: uDebt.userId,
      p_plan_id: 'TOPUP_50',
      p_idempotency_key: `alg16_2_${randomUUID()}`,
      p_request_hash: `h16_2_${randomUUID()}`,
    });
    expect(rOk.error).toBeNull();
    const rowOk = unwrapActivateRpcRow(rOk.data);
    expect(rowOk.outcome).toBe('ACTIVATED');
    expect(rowOk.available_before_minor).toBe(300000);
    expect(rowOk.available_after_minor).toBe(50000);
  }, 20000);

  it('ALG-10 / ALG-15 / ALG-18: Imutabilidade, coerência de moeda e privilégios mínimos em PG 17.11', async () => {
    const { supabase, anonClient } = env;

    // 1. Privilégios de create_sponsorship_atomic + schema ledger_internal + public CREATE revogado
    const secOut = execFileSync(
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
        "SELECT has_function_privilege('public', 'public.create_sponsorship_atomic(uuid,uuid,text,text,text)', 'EXECUTE') || '|' || has_function_privilege('anon', 'public.create_sponsorship_atomic(uuid,uuid,text,text,text)', 'EXECUTE') || '|' || has_function_privilege('authenticated', 'public.create_sponsorship_atomic(uuid,uuid,text,text,text)', 'EXECUTE') || '|' || has_function_privilege('service_role', 'public.create_sponsorship_atomic(uuid,uuid,text,text,text)', 'EXECUTE') || '|' || has_schema_privilege('service_role', 'ledger_internal', 'USAGE') || '|' || has_schema_privilege('anon', 'public', 'CREATE') || '|' || has_schema_privilege('authenticated', 'public', 'CREATE');",
      ],
      { encoding: 'utf8', timeout: 10000 }
    ).trim();
    expect(secOut).toBe('false|false|false|true|false|false|false');

    // 2. anon rejeitado com 42501 em create_sponsorship_atomic
    const anonCall = await anonClient.rpc('create_sponsorship_atomic', {
      p_creator_id: randomUUID(),
      p_product_id: randomUUID(),
      p_plan_type: '7_DAYS',
      p_idempotency_key: 'anon_spon_try',
      p_request_hash: 'anon_hash',
    });
    expect(anonCall.error).not.toBeNull();
    expect(anonCall.error?.code).toBe('42501');

    // 3. Imutabilidade: UPDATE e DELETE em ledger_transactions bloqueados (42501 / LEDGER_IMMUTABLE)
    const { userId } = await createIsolatedTestUser(supabase, 'alg10');
    const accId = await ensureLedgerAccount(supabase, userId, 'CREATOR_BALANCE');
    const txId = await seedLedgerCredit(supabase, accId, 500000, 'SALE', matureDate());

    const updRes = await supabase.from('ledger_transactions').update({ description: 'tampered' }).eq('id', txId);
    expect(updRes.error).not.toBeNull();
    expect(updRes.error?.code).toBe('42501');

    const delRes = await supabase.from('ledger_transactions').delete().eq('id', txId);
    expect(delRes.error).not.toBeNull();
    expect(delRes.error?.code).toBe('42501');

    // 4. Coerência de moeda: testada directamente em transacção PG (conta USD numa tx AOA -> LEDGER_CURRENCY_MISMATCH)
    const { data: usdAcc, error: usdErr } = await supabase
      .from('ledger_accounts')
      .insert({ owner_id: userId, account_type: 'CREATOR_BALANCE', currency: 'USD' })
      .select('id')
      .single();
    expect(usdErr).toBeNull();

    let mismatchErr = '';
    try {
      execFileSync(
        'docker',
        ['exec', '-i', EXPECTED_LOCAL_CONTAINER, 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1'],
        {
          input: `BEGIN; WITH t AS (INSERT INTO public.ledger_transactions(reference_id,transaction_type,description,currency) VALUES ('${randomUUID()}'::uuid,'TEST','mismatch','AOA') RETURNING id) INSERT INTO public.ledger_entries(transaction_id,account_id,direction,amount_minor) SELECT id,'${usdAcc!.id}'::uuid,'CREDIT',100 FROM t; COMMIT;`,
          encoding: 'utf8',
          stdio: ['pipe', 'pipe', 'pipe'],
        }
      );
    } catch (e: unknown) {
      mismatchErr = e instanceof Error ? (e as { stderr?: string }).stderr || e.message : String(e);
    }
    expect(mismatchErr).toContain('LEDGER_CURRENCY_MISMATCH');
  }, 20000);
});
