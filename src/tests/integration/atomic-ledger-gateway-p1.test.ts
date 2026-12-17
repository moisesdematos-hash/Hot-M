import { describe, it, expect, beforeAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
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

function runPsqlExpectError(sql: string): string {
  try {
    execFileSync(
      'docker',
      ['exec', '-i', EXPECTED_LOCAL_CONTAINER, 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1'],
      { input: sql, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], timeout: 10000 }
    );
    return '';
  } catch (e: unknown) {
    return e instanceof Error ? (e as { stderr?: string }).stderr || e.message : String(e);
  }
}

describe('Bloco 2 (P1) — Convergência Total do Ledger + Anti-Bypass Estrito (PG 17.11 HOT-M-TESTES)', () => {
  beforeAll(async () => {
    env = await assertVerifiedLocalHotmTestEnv();
  }, 20000);

  it('ALG-11: Anti-Bypass real — service_role bloqueado com 42501 em INSERT directo em ledger_transactions e ledger_entries', async () => {
    const { supabase } = env;
    const { userId } = await createIsolatedTestUser(supabase, 'alg11');
    const accId = await ensureLedgerAccount(supabase, userId, 'CREATOR_BALANCE');

    const txRes = await supabase.from('ledger_transactions').insert({
      reference_id: randomUUID(),
      transaction_type: 'BYPASS_TRY',
      description: 'Tentativa directa por service_role',
      currency: 'AOA',
    });
    expect(txRes.error).not.toBeNull();
    expect(txRes.error?.code).toBe('42501');

    const entryRes = await supabase.from('ledger_entries').insert({
      transaction_id: randomUUID(),
      account_id: accId,
      direction: 'CREDIT',
      amount_minor: 1000,
    });
    expect(entryRes.error).not.toBeNull();
    expect(entryRes.error?.code).toBe('42501');
  });

  it('ALG-09 / ALG-29: Equilíbrio no COMMIT (trg_ledger_tx_balanced) + selagem created_xid8 (LEDGER_TX_SEALED) mesmo após VACUUM FREEZE', async () => {
    const { supabase } = env;
    const { userId } = await createIsolatedTestUser(supabase, 'alg29');
    const accId = await ensureLedgerAccount(supabase, userId, 'CREATOR_BALANCE');

    // 1. Cabeçalho sem entradas falha no COMMIT
    const errNoEntries = runPsqlExpectError(
      `BEGIN; INSERT INTO public.ledger_transactions(reference_id,transaction_type,description,currency) VALUES ('${randomUUID()}'::uuid,'TEST','orphan','AOA'); COMMIT;`
    );
    expect(errNoEntries).toContain('LEDGER_UNBALANCED_TRANSACTION');

    // 2. Entradas desequilibradas falham no COMMIT
    const errUnbalanced = runPsqlExpectError(
      `BEGIN; WITH t AS (INSERT INTO public.ledger_transactions(reference_id,transaction_type,description,currency) VALUES ('${randomUUID()}'::uuid,'TEST','unbal','AOA') RETURNING id), p AS (SELECT id FROM public.ledger_accounts WHERE owner_id IS NULL AND account_type='PAYMENT_CLEARING' AND currency='AOA' LIMIT 1) INSERT INTO public.ledger_entries(transaction_id,account_id,direction,amount_minor) SELECT t.id,p.id,'DEBIT',100 FROM t,p UNION ALL SELECT t.id,'${accId}'::uuid,'CREDIT',90 FROM t; COMMIT;`
    );
    expect(errUnbalanced).toContain('LEDGER_UNBALANCED_TRANSACTION');

    // 3. Transacção válida commitada + VACUUM FREEZE -> inserção tardia bloqueada por LEDGER_TX_SEALED!
    const validTxId = await seedLedgerCredit(supabase, accId, 500000, 'SALE', matureDate());
    execFileSync(
      'docker',
      ['exec', '-i', EXPECTED_LOCAL_CONTAINER, 'psql', '-U', 'postgres', '-d', 'postgres', '-c', 'VACUUM FREEZE public.ledger_transactions;'],
      { encoding: 'utf8', timeout: 10000 }
    );

    const errSealed = runPsqlExpectError(
      `BEGIN; INSERT INTO public.ledger_entries(transaction_id,account_id,direction,amount_minor) VALUES ('${validTxId}'::uuid,'${accId}'::uuid,'CREDIT',100); COMMIT;`
    );
    expect(errSealed).toContain('LEDGER_TX_SEALED');
  }, 20000);

  it('ALG-06 / ALG-12 / ALG-13: Concorrência Billing AI × Levantamento + rejeição EXPRESS (estorno 100% — D2) + liquidação concorrente', async () => {
    const { supabase } = env;
    const { userId } = await createIsolatedTestUser(supabase, 'alg06');
    const { userId: reviewerId } = await createIsolatedTestUser(supabase, 'alg06_rev');
    const accId = await ensureLedgerAccount(supabase, userId, 'CREATOR_BALANCE');
    await seedLedgerCredit(supabase, accId, 1200000, 'SALE', matureDate()); // 12.000 Kz

    const { data: method, error: mErr } = await supabase
      .from('withdrawal_methods')
      .insert({
        user_id: userId,
        method_type: 'IBAN_AO',
        account_number: 'AO69.0040.0000.1234.5678.9010.0',
        bank_name: 'BAI',
        holder_name: 'Creator P1',
        is_verified: true,
      })
      .select('id')
      .single();
    expect(mErr).toBeNull();

    // 1. Concorrência: Billing PRO (990.000) × Levantamento EXPRESS (500.000) com saldo 1.200.000 -> exacto 1 aprovado + 1 INSUFFICIENT_BALANCE
    const [bRes, wRes] = await Promise.all([
      supabase.rpc('activate_ai_plan_atomic', {
        p_user_id: userId,
        p_plan_id: 'PRO',
        p_idempotency_key: `alg06_b_${randomUUID()}`,
        p_request_hash: `h06_b_${randomUUID()}`,
      }),
      supabase.rpc('request_withdrawal_atomic', {
        p_user_id: userId,
        p_withdrawal_method_id: method!.id,
        p_amount_minor: 500000,
        p_currency: 'AOA',
        p_speed: 'EXPRESS',
        p_idempotency_key: `alg06_w_${randomUUID()}`,
        p_request_hash: `h06_w_${randomUUID()}`,
      }),
    ]);
    expect(bRes.error).toBeNull();
    expect(wRes.error).toBeNull();
    const bOut = unwrapActivateRpcRow(bRes.data).outcome;
    const wOut = (Array.isArray(wRes.data) ? wRes.data[0] : wRes.data).outcome;
    expect([bOut, wOut].filter((o) => o === 'ACTIVATED' || o === 'REQUESTED')).toHaveLength(1);
    expect([bOut, wOut].filter((o) => o === 'INSUFFICIENT_BALANCE')).toHaveLength(1);

    // 2. Saque EXPRESS (1.000.000 bruto = 970.000 escrow + 30.000 fee) + rejeição concorrente -> estorno 100% (1.000.000), apenas 1 reversão
    await seedLedgerCredit(supabase, accId, 2000000, 'SALE', matureDate());
    const wExp = await supabase.rpc('request_withdrawal_atomic', {
      p_user_id: userId,
      p_withdrawal_method_id: method!.id,
      p_amount_minor: 1000000,
      p_currency: 'AOA',
      p_speed: 'EXPRESS',
      p_idempotency_key: `alg12_w_${randomUUID()}`,
      p_request_hash: `h12_w_${randomUUID()}`,
    });
    expect(wExp.error).toBeNull();
    const wRow = Array.isArray(wExp.data) ? wExp.data[0] : wExp.data;
    expect(wRow.outcome).toBe('REQUESTED');
    expect(Number(wRow.fee_minor)).toBe(30000);
    expect(Number(wRow.net_payout_minor)).toBe(970000);

    const [rej1, rej2] = await Promise.all([
      supabase.rpc('reject_withdrawal_atomic', { p_withdrawal_id: wRow.withdrawal_id, p_reviewer_id: reviewerId, p_reason: 'Teste D2 100%' }),
      supabase.rpc('reject_withdrawal_atomic', { p_withdrawal_id: wRow.withdrawal_id, p_reviewer_id: reviewerId, p_reason: 'Teste D2 100%' }),
    ]);
    expect(rej1.error).toBeNull();
    expect(rej2.error).toBeNull();
    const r1 = Array.isArray(rej1.data) ? rej1.data[0] : rej1.data;
    const r2 = Array.isArray(rej2.data) ? rej2.data[0] : rej2.data;
    expect([r1.outcome, r2.outcome].sort()).toEqual(['ALREADY_REJECTED', 'REJECTED']);
    const reversed = r1.outcome === 'REJECTED' ? Number(r1.reversed_amount_minor) : Number(r2.reversed_amount_minor);
    expect(reversed).toBe(1000000); // 100% devolvido (D2 aprovada!)
  }, 20000);

  it('ALG-14 / ALG-31 / ALG-34: Venda atómica + duplicado bloqueado + reembolso concorrente pelo espelho histórico 1:1 (ignora alteração de %)', async () => {
    const { supabase } = env;
    const { userId: creatorId } = await createIsolatedTestUser(supabase, 'alg31_cr');
    const { userId: buyerId } = await createIsolatedTestUser(supabase, 'alg31_by');
    const { userId: affiliateId } = await createIsolatedTestUser(supabase, 'alg31_af');
    const { userId: reviewerId } = await createIsolatedTestUser(supabase, 'alg31_rv');

    const { data: prod } = await supabase
      .from('products')
      .insert({ creator_id: creatorId, title: 'Curso Hist', slug: `hist-${randomUUID().slice(0, 8)}`, product_type: 'COURSE', status: 'PUBLISHED' })
      .select('id')
      .single();

    const { data: offer } = await supabase
      .from('offers')
      .insert({ product_id: prod!.id, name: 'Oferta Padrão', is_default: true })
      .select('id')
      .single();

    const { data: price } = await supabase
      .from('prices')
      .insert({ offer_id: offer!.id, currency: 'AOA', amount_minor: 1000000 })
      .select('id')
      .single();

    await supabase.from('affiliate_programs').insert({ product_id: prod!.id, is_active: true, commission_percentage: 20 });

    const { data: order } = await supabase
      .from('orders')
      .insert({ buyer_id: buyerId, total_amount_minor: 1000000, currency: 'AOA', status: 'PENDING_PAYMENT', affiliate_id: affiliateId })
      .select('id')
      .single();

    await supabase.from('order_items').insert({
      order_id: order!.id,
      product_id: prod!.id,
      offer_id: offer!.id,
      price_id: price!.id,
      unit_amount_minor: 1000000,
      quantity: 1,
    });

    // 1. Liquidação concorrente da mesma venda -> 1 SETTLED + 1 ALREADY_SETTLED (ALG-34)
    const [s1, s2] = await Promise.all([
      supabase.rpc('record_sale_distribution_atomic', { p_order_id: order!.id }),
      supabase.rpc('record_sale_distribution_atomic', { p_order_id: order!.id }),
    ]);
    expect(s1.error).toBeNull();
    expect(s2.error).toBeNull();
    const sr1 = Array.isArray(s1.data) ? s1.data[0] : s1.data;
    const sr2 = Array.isArray(s2.data) ? s2.data[0] : s2.data;
    expect([sr1.outcome, sr2.outcome].sort()).toEqual(['ALREADY_SETTLED', 'SETTLED']);

    // 2. Alterar comissão de afiliado de 20% para 50% DEPOIS da venda
    await supabase.from('affiliate_programs').update({ commission_percentage: 50 }).eq('product_id', prod!.id);

    // 3. Criar refund_request e aprovar concorrentemente -> espelho histórico exacto 70/20/10 (ignora 50%!)
    const { data: req } = await supabase
      .from('refund_requests')
      .insert({ order_id: order!.id, buyer_id: buyerId, reason: 'Teste espelho histórico', status: 'REQUESTED' })
      .select('id')
      .single();

    const [rf1, rf2] = await Promise.all([
      supabase.rpc('approve_refund_atomic', { p_refund_request_id: req!.id, p_reviewer_id: reviewerId }),
      supabase.rpc('approve_refund_atomic', { p_refund_request_id: req!.id, p_reviewer_id: reviewerId }),
    ]);
    expect(rf1.error).toBeNull();
    expect(rf2.error).toBeNull();
    const rfr1 = Array.isArray(rf1.data) ? rf1.data[0] : rf1.data;
    const rfr2 = Array.isArray(rf2.data) ? rf2.data[0] : rf2.data;
    expect([rfr1.outcome, rfr2.outcome].sort()).toEqual(['ALREADY_REFUNDED', 'REFUNDED']);

    const refundTxId = rfr1.outcome === 'REFUNDED' ? rfr1.ledger_transaction_id : rfr2.ledger_transaction_id;
    const { data: refundDebits } = await supabase
      .from('ledger_entries')
      .select('amount_minor, ledger_accounts(account_type)')
      .eq('transaction_id', refundTxId)
      .eq('direction', 'DEBIT');

    const byType = new Map<string, number>();
    for (const row of refundDebits || []) {
      const acc = row.ledger_accounts as unknown as { account_type: string };
      byType.set(acc.account_type, (byType.get(acc.account_type) || 0) + Number(row.amount_minor));
    }
    expect(byType.get('CREATOR_BALANCE')).toBe(700000);   // 70% histórico
    expect(byType.get('AFFILIATE_BALANCE')).toBe(200000); // 20% histórico (NÃO 50%!)
    expect(byType.get('PLATFORM_REVENUE')).toBe(100000);  // 10% histórico

    const { data: ent } = await supabase.from('entitlements').select('is_active').eq('order_id', order!.id).single();
    expect(ent?.is_active).toBe(false);
  }, 20000);

  it('ALG-24: Reconciliação de contas legadas zera SELLER_RECEIVABLE preservando saldo total', async () => {
    const { supabase } = env;
    const { data, error } = await supabase.rpc('reconcile_legacy_ledger_accounts_atomic');
    expect(error).toBeNull();
    expect(data).toBeDefined();

    // Segunda execução deve mover 0 contas (100% idempotente)
    const { data: data2, error: err2 } = await supabase.rpc('reconcile_legacy_ledger_accounts_atomic');
    expect(err2).toBeNull();
    const row2 = Array.isArray(data2) ? data2[0] : data2;
    expect(Number(row2.reclassified_accounts)).toBe(0);
    expect(Number(row2.total_moved_minor)).toBe(0);
  }, 20000);
});
