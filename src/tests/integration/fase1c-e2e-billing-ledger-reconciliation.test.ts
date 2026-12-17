import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  assertVerifiedLocalHotmTestEnv,
  createIsolatedTestUser,
  ensureLedgerAccount,
  seedLedgerCredit,
  signInIsolatedUserClient,
  type VerifiedLocalPgEnv,
} from './helpers/billing-pg-test-helper';

let env: VerifiedLocalPgEnv;
let activeServerClient: SupabaseClient;
let activeSession: { id: string; email: string; roles: string[] } | null = null;

vi.mock('@/core/database/supabase-server', () => ({
  createServerSupabaseClient: vi.fn(async () => activeServerClient),
}));

vi.mock('@/core/database/supabase-admin', () => ({
  createAdminSupabaseClient: vi.fn(() => env.supabase),
  getAdminOrFallbackClient: vi.fn(() => env.supabase),
}));

vi.mock('@/modules/auth/auth-service', () => ({
  AuthService: vi.fn().mockImplementation(() => ({
    getCurrentSession: vi.fn(async () => activeSession),
  })),
}));

import { POST as billingActivatePOST } from '@/app/api/v1/billing/activate/route';
import { POST as ebookReviewPOST } from '@/app/api/v1/ai-studio/ebook/review/route';
import { AiCoreError, AiCoreGateway } from '@/modules/ai-core';
import {
  prepareBillingIntent,
  listPendingBillingIntents,
  settleBillingIntent,
  isValidatedActivationSuccess,
} from '@/app/dashboard/billing/billing-idempotency-store';

class MemoryStorage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  getItem(key: string) {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  key(index: number) {
    return Array.from(this.map.keys())[index] ?? null;
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
  setItem(key: string, value: string) {
    this.map.set(key, String(value));
  }
}

const matureDate = () => new Date(Date.now() - 15 * 24 * 60 * 60 * 1000).toISOString();

const VALID_REVIEW_BODY = {
  bookTitle: 'Guia E2E Fase 1C HOT-M',
  chapterTitle: 'Capítulo 1 — Ciclo Financeiro Unificado',
  content:
    'Este capítulo valida de ponta a ponta o ciclo completo: saldo no Ledger, activação atómica do plano PRO, consumo e compensação de créditos IA e levantamento concorrente.',
  language: 'pt-AO',
  marketPreset: 'ANGOLA_AOA',
};

const VALID_AI_TEXT =
  '## Ciclo Financeiro Unificado\n\nTexto editorial completo e polido gerado via AI Core Gateway para validar o fluxo end-to-end da Fase 1C com mais de duzentos caracteres, confirmando a consistência entre Ledger AOA e carteira de créditos IA.';

function makeBillingReq(planId: string, idempotencyKey: string): Request {
  return new Request('http://127.0.0.1:2009/api/v1/billing/activate', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-idempotency-key': idempotencyKey,
    },
    body: JSON.stringify({ planId }),
  });
}

function makeReviewReq(body: Record<string, unknown>, idempotencyKey: string): Request {
  return new Request('http://127.0.0.1:2009/api/v1/ai-studio/ebook/review', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-idempotency-key': idempotencyKey,
    },
    body: JSON.stringify(body),
  });
}

describe('Fase 1C — E2E Billing + Ledger + Créditos IA + Reconciliação (PostgreSQL 17.11 Real)', () => {
  let gwSpy: ReturnType<typeof vi.spyOn> | null = null;

  beforeAll(async () => {
    env = await assertVerifiedLocalHotmTestEnv();
    activeServerClient = env.anonClient;
  }, 20000);

  afterEach(() => {
    gwSpy?.mockRestore();
    gwSpy = null;
  });

  async function setupCreator(label: string, initialMatureBalanceMinor: number) {
    const user = await createIsolatedTestUser(env.supabase, label);
    const accId = await ensureLedgerAccount(env.supabase, user.userId, 'CREATOR_BALANCE');
    if (initialMatureBalanceMinor > 0) {
      await seedLedgerCredit(env.supabase, accId, initialMatureBalanceMinor, 'SALE', matureDate());
    }
    const { data: method, error: mErr } = await env.supabase
      .from('withdrawal_methods')
      .insert({
        user_id: user.userId,
        method_type: 'IBAN_AO',
        account_number: 'AO69.0040.0000.1234.5678.9010.0',
        bank_name: 'BAI',
        holder_name: `Creator ${label}`,
        is_verified: true,
      })
      .select('id')
      .single();
    expect(mErr).toBeNull();
    activeServerClient = await signInIsolatedUserClient(env.url, env.anonKey, user.email, user.password);
    activeSession = { id: user.userId, email: user.email, roles: ['CREATOR'] };
    return { user, accId, withdrawalMethodId: method!.id as string };
  }

  it('1. Cadeia E2E completa: Saldo CREATOR_BALANCE -> Billing PRO -> eBook Review (OK + Compensação + Timeout) -> Levantamento -> Reconciliação 100%', async () => {
    // 20.000 Kz = 2.000.000 minor disponíveis
    const { user, accId, withdrawalMethodId } = await setupCreator('f1c_chain', 2000000);

    // Passo A: Activar plano PRO (9.900 Kz = 990.000 minor -> +300 créditos; saldo carteira 30 -> 330)
    const billingKey = `f1c_pro_${randomUUID()}`;
    const resBill = await billingActivatePOST(makeBillingReq('PRO', billingKey));
    expect(resBill.status).toBe(200);
    const billJson = await resBill.json();
    expect(billJson.outcome).toBe('ACTIVATED');
    expect(billJson.availableAfterMinor).toBe(1010000);
    expect(billJson.wallet.balanceCredits).toBe(330);

    // Passo B: Revisão eBook com sucesso IA (-2 créditos -> 328)
    gwSpy = vi.spyOn(AiCoreGateway, 'execute').mockResolvedValueOnce({
      content: VALID_AI_TEXT,
      provider: 'GROQ',
      model: 'openai/gpt-oss-120b',
      latencyMs: 95,
      tokensIn: 90,
      tokensOut: 140,
    } as never);
    const revOkKey = `f1c_rev_ok_${randomUUID()}`;
    const resRevOk = await ebookReviewPOST(makeReviewReq(VALID_REVIEW_BODY, revOkKey));
    expect(resRevOk.status).toBe(200);
    const revOkJson = await resRevOk.json();
    expect(revOkJson.generatedBy).toBe('GROQ_AI');
    expect(revOkJson.remainingCredits).toBe(328);

    // Passo C: Revisão eBook com PROVIDER_UNAVAILABLE -> FAILED + COMPENSATED (328 -> 326 -> 328)
    gwSpy.mockRestore();
    gwSpy = vi.spyOn(AiCoreGateway, 'execute').mockRejectedValueOnce(
      new AiCoreError({ code: 'PROVIDER_UNAVAILABLE', internalDiagnostics: '503 upstream' })
    );
    const revCompKey = `f1c_rev_comp_${randomUUID()}`;
    const resRevComp = await ebookReviewPOST(makeReviewReq(VALID_REVIEW_BODY, revCompKey));
    expect(resRevComp.status).toBe(200);
    const revCompJson = await resRevComp.json();
    expect(revCompJson.creditsCompensated).toBe(true);
    expect(revCompJson.remainingCredits).toBe(328);

    // Passo D: Revisão eBook com PROVIDER_TIMEOUT -> UNKNOWN sem compensação (328 -> 326)
    gwSpy.mockRestore();
    gwSpy = vi.spyOn(AiCoreGateway, 'execute').mockRejectedValueOnce(
      new AiCoreError({ code: 'PROVIDER_TIMEOUT', internalDiagnostics: '45s timeout' })
    );
    const revToKey = `f1c_rev_to_${randomUUID()}`;
    const resRevTo = await ebookReviewPOST(makeReviewReq(VALID_REVIEW_BODY, revToKey));
    expect(resRevTo.status).toBe(200);
    const revToJson = await resRevTo.json();
    expect(revToJson.creditsCompensated).toBe(false);
    expect(revToJson.remainingCredits).toBe(326);

    // Passo E: Levantamento do saldo remanescente (500.000 minor = 5.000 Kz, STANDARD 0 taxa)
    const { data: wdRows, error: wdErr } = await env.supabase.rpc('request_withdrawal_atomic', {
      p_user_id: user.userId,
      p_withdrawal_method_id: withdrawalMethodId,
      p_amount_minor: 500000,
      p_currency: 'AOA',
      p_speed: 'STANDARD',
      p_idempotency_key: `f1c_wd_${randomUUID()}`,
      p_request_hash: `hf1c_wd_${randomUUID()}`,
    });
    expect(wdErr).toBeNull();
    const wdRow = Array.isArray(wdRows) ? wdRows[0] : wdRows;
    expect(wdRow?.outcome).toBe('REQUESTED');

    // Passo F: Reconciliação contabilística completa no PostgreSQL 17.11
    // 1. Saldo líquido na conta CREATOR_BALANCE: 2.000.000 - 990.000 (PRO) - 500.000 (WD) = 510.000
    const { data: entries } = await env.supabase
      .from('ledger_entries')
      .select('transaction_id, direction, amount_minor')
      .eq('account_id', accId);
    const netCreator = (entries || []).reduce(
      (sum, e) => sum + (e.direction === 'CREDIT' ? Number(e.amount_minor) : -Number(e.amount_minor)),
      0
    );
    expect(netCreator).toBe(510000);

    // 2. Cada transacção do Ledger tocada está estritamente balanceada (SUM(CREDIT) == SUM(DEBIT))
    const txIds = Array.from(new Set((entries || []).map((e) => e.transaction_id)));
    expect(txIds.length).toBe(3); // SALE + BILLING_ACTIVATION + WITHDRAWAL
    for (const txId of txIds) {
      const { data: txEntries } = await env.supabase
        .from('ledger_entries')
        .select('direction, amount_minor')
        .eq('transaction_id', txId);
      const credits = (txEntries || [])
        .filter((e) => e.direction === 'CREDIT')
        .reduce((s, e) => s + Number(e.amount_minor), 0);
      const debits = (txEntries || [])
        .filter((e) => e.direction === 'DEBIT')
        .reduce((s, e) => s + Number(e.amount_minor), 0);
      expect(credits).toBe(debits);
      expect(credits).toBeGreaterThan(0);
    }

    // 3. Reconciliação da carteira de créditos IA vs movimentos históricos
    const { data: wallet } = await env.supabase
      .from('ai_credit_wallets')
      .select('plan_tier, balance_credits, monthly_allowance')
      .eq('user_id', user.userId)
      .single();
    expect(wallet).toEqual({
      plan_tier: 'PRO',
      balance_credits: 326,
      monthly_allowance: 300,
    });

    const { data: creditTxs, error: ctxErr } = await env.supabase
      .from('ai_credit_transactions')
      .select('delta_credits')
      .eq('user_id', user.userId);
    expect(ctxErr).toBeNull();
    const sumCreditTxs = (creditTxs || []).reduce((s, t) => s + Number(t.delta_credits), 0);
    // 30 starter iniciais + sumCreditTxs (+300 PRO -2 -2 +2 -2 = +296) = 326
    expect(30 + sumCreditTxs).toBe(326);
  }, 30000);

  it('2. Concorrência cruzada real: Billing PRO (990.000) vs Levantamento (500.000) com saldo 1.000.000 -> exactamente 1 vence, saldo nunca fica negativo', async () => {
    const { user, accId, withdrawalMethodId } = await setupCreator('f1c_race', 1000000);

    const [billRes, wdRes] = await Promise.all([
      billingActivatePOST(makeBillingReq('PRO', `f1c_race_pro_${randomUUID()}`)),
      env.supabase.rpc('request_withdrawal_atomic', {
        p_user_id: user.userId,
        p_withdrawal_method_id: withdrawalMethodId,
        p_amount_minor: 500000,
        p_currency: 'AOA',
        p_speed: 'STANDARD',
        p_idempotency_key: `f1c_race_wd_${randomUUID()}`,
        p_request_hash: `hf1c_race_wd_${randomUUID()}`,
      }),
    ]);

    expect(wdRes.error).toBeNull();
    const billWon = billRes.status === 200;
    const wdRow = Array.isArray(wdRes.data) ? wdRes.data[0] : wdRes.data;
    const wdWon = wdRow?.outcome === 'REQUESTED';

    // Exactamente 1 operação pode ter sucesso; nunca ambas!
    expect(Number(billWon) + Number(wdWon)).toBe(1);

    if (billWon) {
      expect(wdRow?.outcome).toBe('INSUFFICIENT_BALANCE');
    } else {
      expect(billRes.status).toBe(422);
    }

    // Saldo líquido em CREATOR_BALANCE tem de permanecer >= 0 (10.000 se PRO venceu, 500.000 se WD venceu)
    const { data: entries } = await env.supabase
      .from('ledger_entries')
      .select('direction, amount_minor')
      .eq('account_id', accId);
    const netCreator = (entries || []).reduce(
      (sum, e) => sum + (e.direction === 'CREDIT' ? Number(e.amount_minor) : -Number(e.amount_minor)),
      0
    );
    expect(netCreator).toBe(billWon ? 10000 : 500000);
    expect(netCreator).toBeGreaterThanOrEqual(0);
  }, 20000);

  it('3. Fluxo real de recuperação pós-refresh (F5) do frontend billing-idempotency-store contra PostgreSQL 17.11', async () => {
    const { user, accId } = await setupCreator('f1c_f5', 3000000);
    const storage = new MemoryStorage();

    // 1. Frontend prepara intenção e persiste em sessionStorage ANTES do POST
    const prepared = prepareBillingIntent({
      userId: user.userId,
      planId: 'PRO',
      storage,
    });
    expect(prepared.kind).toBe('CREATED');
    if (prepared.kind !== 'CREATED') return;
    const key = prepared.intent.key;

    // 2. Primeiro POST chega ao servidor e conclui no PostgreSQL 17.11, mas simulamos perda de resposta / F5
    const resLost = await billingActivatePOST(makeBillingReq('PRO', key));
    expect(resLost.status).toBe(200);
    const lostJson = (await resLost.json()) as Record<string, unknown>;
    expect(lostJson.outcome).toBe('ACTIVATED');

    // Simular erro de rede / refresh antes de o browser ler a resposta
    const settledLost = settleBillingIntent({
      userId: user.userId,
      planId: 'PRO',
      httpStatus: null,
      idempotencyKey: key,
      storage,
    });
    expect(settledLost).toBe('KEPT_FOR_RETRY');

    // 3. Após F5, frontend lista intenções pendentes e recupera a MESMA chave
    const pendingAfterF5 = listPendingBillingIntents(user.userId, Date.now(), storage);
    expect(pendingAfterF5).toHaveLength(1);
    expect(pendingAfterF5[0].key).toBe(key);

    // 4. Retry com a chave recuperada -> PostgreSQL 17.11 devolve ALREADY_ACTIVATED
    const resRecovered = await billingActivatePOST(makeBillingReq('PRO', pendingAfterF5[0].key));
    expect(resRecovered.status).toBe(200);
    const recJson = (await resRecovered.json()) as Record<string, unknown>;
    expect(recJson.outcome).toBe('ALREADY_ACTIVATED');
    expect(recJson.activationId).toBe(lostJson.activationId);
    expect(isValidatedActivationSuccess(resRecovered.status, true, recJson)).toBe(true);

    // 5. Frontend limpa a intenção após confirmação definitiva
    const settledOk = settleBillingIntent({
      userId: user.userId,
      planId: 'PRO',
      httpStatus: resRecovered.status,
      isValidJson: true,
      responseBody: recJson,
      idempotencyKey: key,
      storage,
    });
    expect(settledOk).toBe('CLEARED');
    expect(listPendingBillingIntents(user.userId, Date.now(), storage)).toHaveLength(0);

    // 6. Confirmar no PostgreSQL exactamente 1 débito de 990.000 minor e 330 créditos
    const { data: debits } = await env.supabase
      .from('ledger_entries')
      .select('amount_minor')
      .eq('account_id', accId)
      .eq('direction', 'DEBIT');
    expect(debits).toHaveLength(1);
    expect(Number(debits?.[0]?.amount_minor)).toBe(990000);

    const { data: wallet } = await env.supabase
      .from('ai_credit_wallets')
      .select('plan_tier, balance_credits')
      .eq('user_id', user.userId)
      .single();
    expect(wallet).toEqual({ plan_tier: 'PRO', balance_credits: 330 });
  }, 20000);
});
