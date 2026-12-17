import { describe, it, expect, vi, beforeAll } from 'vitest';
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
}));

vi.mock('@/modules/auth/auth-service', () => ({
  AuthService: vi.fn().mockImplementation(() => ({
    getCurrentSession: vi.fn(async () => activeSession),
  })),
}));

import { POST } from '@/app/api/v1/billing/activate/route';
import { isValidatedActivationSuccess } from '@/app/dashboard/billing/billing-idempotency-store';

const matureDate = () => new Date(Date.now() - 15 * 24 * 60 * 60 * 1000).toISOString();

function makePostRequest(planId: string, idempotencyKey?: string): Request {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (idempotencyKey !== undefined) {
    headers['x-idempotency-key'] = idempotencyKey;
  }
  return new Request('http://127.0.0.1:2009/api/v1/billing/activate', {
    method: 'POST',
    headers,
    body: JSON.stringify({ planId }),
  });
}

describe('Fase 1B-TEST — Integração Real da Rota POST /api/v1/billing/activate (PostgreSQL 17.11 HOT-M-TESTES, sem mock de RPC)', () => {
  beforeAll(async () => {
    env = await assertVerifiedLocalHotmTestEnv();
    activeServerClient = env.anonClient;
  }, 20000);

  async function setupAuthenticatedUser(label: string, matureBalanceMinor: number) {
    const user = await createIsolatedTestUser(env.supabase, label);
    const accId = await ensureLedgerAccount(env.supabase, user.userId, 'CREATOR_BALANCE');
    if (matureBalanceMinor > 0) {
      await seedLedgerCredit(env.supabase, accId, matureBalanceMinor, 'SALE', matureDate());
    }
    activeServerClient = await signInIsolatedUserClient(env.url, env.anonKey, user.email, user.password);
    activeSession = { id: user.userId, email: user.email, roles: ['CREATOR'] };
    return { user, accId };
  }

  it('1. Sem autenticação devolve 401', async () => {
    activeServerClient = env.anonClient;
    activeSession = null;
    const res = await POST(makePostRequest('PRO', `unauth_${randomUUID()}`));
    expect(res.status).toBe(401);
  });

  it('2. Plano inválido devolve 400', async () => {
    await setupAuthenticatedUser('rt_inv', 2000000);
    const res = await POST(makePostRequest('PLANO_INVALIDO', `inv_${randomUUID()}`));
    expect(res.status).toBe(400);
  });

  it('3. PRO com saldo suficiente activa atomicamente via activate_ai_plan_atomic e regista em ai_billing_activations', async () => {
    const { user, accId } = await setupAuthenticatedUser('rt_pro', 5000000);
    const key = `rt_pro_${randomUUID()}`;
    const res = await POST(makePostRequest('PRO', key));
    expect(res.status).toBe(200);

    const { data: acts, error: actErr } = await env.supabase
      .from('ai_billing_activations')
      .select('id, plan_id, amount_minor, credits_granted')
      .eq('user_id', user.userId)
      .eq('idempotency_key', key);
    expect(actErr).toBeNull();
    expect(acts).toHaveLength(1);
    expect(acts?.[0]?.plan_id).toBe('PRO');
    expect(Number(acts?.[0]?.amount_minor)).toBe(990000);

    const { data: debits, error: debErr } = await env.supabase
      .from('ledger_entries')
      .select('amount_minor')
      .eq('account_id', accId)
      .eq('direction', 'DEBIT');
    expect(debErr).toBeNull();
    expect(debits).toHaveLength(1);
  });

  it('4. STUDIO com saldo suficiente promove para AGENCY (+1200 créditos) e TOPUP_50 / TOPUP_200 preservam AGENCY', async () => {
    const { user } = await setupAuthenticatedUser('rt_studio', 6000000);
    const resStudio = await POST(makePostRequest('STUDIO', `rt_st_${randomUUID()}`));
    expect(resStudio.status).toBe(200);

    const res50 = await POST(makePostRequest('TOPUP_50', `rt_50_${randomUUID()}`));
    expect(res50.status).toBe(200);

    const res200 = await POST(makePostRequest('TOPUP_200', `rt_200_${randomUUID()}`));
    expect(res200.status).toBe(200);

    const { data: wallet, error: wErr } = await env.supabase
      .from('ai_credit_wallets')
      .select('plan_tier, balance_credits, monthly_allowance')
      .eq('user_id', user.userId)
      .single();
    expect(wErr).toBeNull();
    expect(wallet).toEqual({ plan_tier: 'AGENCY', balance_credits: 1480, monthly_allowance: 1200 });
  });

  it('5. Saldo insuficiente devolve 422 sem criar movimentos', async () => {
    const { accId } = await setupAuthenticatedUser('rt_insuf', 500000); // 5.000 Kz < 9.900 Kz
    const res = await POST(makePostRequest('PRO', `rt_insuf_${randomUUID()}`));
    expect(res.status).toBe(422);

    const { data: debits, error: dErr } = await env.supabase
      .from('ledger_entries')
      .select('id')
      .eq('account_id', accId)
      .eq('direction', 'DEBIT');
    expect(dErr).toBeNull();
    expect(debits).toHaveLength(0);
  });

  it('6. Downgrade AGENCY -> PRO é rejeitado com 409 sem débito', async () => {
    const { user, accId } = await setupAuthenticatedUser('rt_down', 5000000);
    // Promover directamente via RPC da Fase 1A para preparar estado AGENCY
    const { error: prepErr } = await env.supabase.rpc('activate_ai_plan_atomic', {
      p_user_id: user.userId,
      p_plan_id: 'STUDIO',
      p_idempotency_key: `prep_${randomUUID()}`,
      p_request_hash: `hprep_${randomUUID()}`,
    });
    expect(prepErr).toBeNull();

    const resDown = await POST(makePostRequest('PRO', `rt_down_${randomUUID()}`));
    expect(resDown.status).toBe(409);

    const { data: debits, error: dErr } = await env.supabase
      .from('ledger_entries')
      .select('id')
      .eq('account_id', accId)
      .eq('direction', 'DEBIT');
    expect(dErr).toBeNull();
    expect(debits).toHaveLength(1);
  });

  it('7. Replay da mesma chave, concorrência com a mesma chave e conflito de idempotência', async () => {
    const { accId } = await setupAuthenticatedUser('rt_idemp', 5000000);
    const key = `rt_idemp_${randomUUID()}`;

    const [r1, r2] = await Promise.all([
      POST(makePostRequest('PRO', key)),
      POST(makePostRequest('PRO', key)),
    ]);
    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);

    const rConflict = await POST(makePostRequest('STUDIO', key));
    expect(rConflict.status).toBe(409);

    const { data: debits, error: dErr } = await env.supabase
      .from('ledger_entries')
      .select('id')
      .eq('account_id', accId)
      .eq('direction', 'DEBIT');
    expect(dErr).toBeNull();
    expect(debits).toHaveLength(1);
  }, 20000);

  it('8. Replay sequencial exacto contra RPC real: ALREADY_ACTIVATED devolve availableBeforeMinor/availableAfterMinor = null, mesmos IDs e zero novo débito', async () => {
    const { user, accId } = await setupAuthenticatedUser('rt_replay_exact', 5000000);
    const key = `rt_replay_exact_${randomUUID()}`;

    // 1. Primeira activação -> ACTIVATED com saldos numéricos
    const res1 = await POST(makePostRequest('PRO', key));
    expect(res1.status).toBe(200);
    expect(res1.headers.get('cache-control')).toMatch(/no-store/i);
    const body1 = (await res1.json()) as Record<string, unknown>;
    expect(body1.success).toBe(true);
    expect(body1.outcome).toBe('ACTIVATED');
    expect(body1.amountMinor).toBe(990000);
    expect(body1.creditsAdded).toBe(300);
    expect(body1.availableBeforeMinor).toBe(5000000);
    expect(body1.availableAfterMinor).toBe(4010000);
    expect(isValidatedActivationSuccess(res1.status, true, body1)).toBe(true);

    // 2. Repetição com a mesma chave -> ALREADY_ACTIVATED com shape exacto da RPC real (null nos saldos transitórios)
    const res2 = await POST(makePostRequest('PRO', key));
    expect(res2.status).toBe(200);
    expect(res2.headers.get('cache-control')).toMatch(/no-store/i);
    const body2 = (await res2.json()) as Record<string, unknown>;
    expect(body2.success).toBe(true);
    expect(body2.outcome).toBe('ALREADY_ACTIVATED');
    expect(body2.activationId).toBe(body1.activationId);
    expect(body2.ledgerTransactionId).toBe(body1.ledgerTransactionId);
    expect(body2.creditTransactionId).toBe(body1.creditTransactionId);
    expect(body2.amountMinor).toBe(990000);
    expect(body2.creditsAdded).toBe(300);
    expect(body2.availableBeforeMinor).toBeNull();
    expect(body2.availableAfterMinor).toBeNull();
    expect(body2.wallet).toEqual({
      userId: user.userId,
      planTier: 'PRO',
      balanceCredits: 330,
      monthlyAllowance: 300,
      totalConsumed: 0,
      isUnlimited: false,
    });
    expect(isValidatedActivationSuccess(res2.status, true, body2)).toBe(true);

    // 3. Confirmar exactamente 1 débito no Ledger
    const { data: debits, error: dErr } = await env.supabase
      .from('ledger_entries')
      .select('id, amount_minor')
      .eq('account_id', accId)
      .eq('direction', 'DEBIT');
    expect(dErr).toBeNull();
    expect(debits).toHaveLength(1);
    expect(Number(debits?.[0]?.amount_minor)).toBe(990000);
  }, 20000);
});
