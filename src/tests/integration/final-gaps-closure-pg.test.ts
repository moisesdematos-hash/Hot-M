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

import { POST as lmsAutoPopulatePOST } from '@/app/api/v1/lms/courses/[productId]/auto-populate/route';
import {
  GET as reconcileCreditsGET,
  POST as reconcileCreditsPOST,
} from '@/app/api/v1/admin/reconcile-credits/route';
import { POST as reconcileLedgerPOST } from '@/app/api/v1/admin/reconcile-ledger/route';
import { AiCoreGateway } from '@/modules/ai-core';
import { AiCreditsService } from '@/modules/ai-studio/ai-credits-service';

const matureDate = () => new Date(Date.now() - 15 * 24 * 60 * 60 * 1000).toISOString();

describe('Fecho Final das Lacunas — LMS Auto-Populate + Admin Reconciliação Créditos & Ledger (PG 17.11 Real)', () => {
  let gwSpy: ReturnType<typeof vi.spyOn> | null = null;

  beforeAll(async () => {
    env = await assertVerifiedLocalHotmTestEnv();
    activeServerClient = env.anonClient;
  }, 20000);

  afterEach(() => {
    gwSpy?.mockRestore();
    gwSpy = null;
  });

  async function signInAs(label: string, roles: string[]) {
    const user = await createIsolatedTestUser(env.supabase, label);
    activeServerClient = await signInIsolatedUserClient(env.url, env.anonKey, user.email, user.password);
    activeSession = { id: user.userId, email: user.email, roles };
    return user;
  }

  it('1. LMS auto-populate rejeita BUYER (403) e executa via AiCoreGateway (COURSE_GENERATION) para CREATOR', async () => {
    const creator = await signInAs('lms_cr', ['CREATOR']);
    const { data: prod, error: pErr } = await env.supabase
      .from('products')
      .insert({
        creator_id: creator.userId,
        title: 'Curso Intensivo Kwanza Digital',
        slug: `curso-kwanza-${randomUUID().slice(0, 8)}`,
        description: 'Formação prática em pagamentos e vendas digitais em Angola',
        product_type: 'COURSE',
        status: 'DRAFT',
      })
      .select('id')
      .single();
    expect(pErr).toBeNull();
    const productId = prod!.id as string;

    // BUYER -> 403 antes de chamar Gateway
    activeSession = { id: creator.userId, email: creator.email, roles: ['BUYER'] };
    const resBuyer = await lmsAutoPopulatePOST(
      new Request(`http://127.0.0.1:2009/api/v1/lms/courses/${productId}/auto-populate`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ modulesCount: 2, lessonsPerModule: 2 }),
      }),
      { params: Promise.resolve({ productId }) }
    );
    expect(resBuyer.status).toBe(403);

    // CREATOR -> executa via AiCoreGateway (COURSE_GENERATION)
    activeSession = { id: creator.userId, email: creator.email, roles: ['CREATOR'] };
    gwSpy = vi.spyOn(AiCoreGateway, 'execute').mockResolvedValueOnce({
      content: JSON.stringify({
        courseTitle: 'Curso Intensivo Kwanza Digital',
        courseDescription: 'Descrição completa',
        modules: [
          {
            title: 'Módulo 1',
            lessons: [
              { title: 'Aula 1.1', avatarScript: 'Conteúdo detalhado da aula 1.1', keyTakeaways: ['Ponto 1'] },
              { title: 'Aula 1.2', avatarScript: 'Conteúdo detalhado da aula 1.2', keyTakeaways: ['Ponto 2'] },
            ],
          },
          {
            title: 'Módulo 2',
            lessons: [
              { title: 'Aula 2.1', avatarScript: 'Conteúdo detalhado da aula 2.1', keyTakeaways: ['Ponto 3'] },
              { title: 'Aula 2.2', avatarScript: 'Conteúdo detalhado da aula 2.2', keyTakeaways: ['Ponto 4'] },
            ],
          },
        ],
      }),
      provider: 'GROQ',
      modelUsed: 'openai/gpt-oss-120b',
    } as never);

    const resOk = await lmsAutoPopulatePOST(
      new Request(`http://127.0.0.1:2009/api/v1/lms/courses/${productId}/auto-populate`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ modulesCount: 2, lessonsPerModule: 2 }),
      }),
      { params: Promise.resolve({ productId }) }
    );
    expect(resOk.status).toBe(200);
    const json = await resOk.json();
    expect(json.success).toBe(true);
    expect(json.modulesCreated).toBe(2);
    expect(json.lessonsCreated).toBe(4);
    expect(gwSpy).toHaveBeenCalledTimes(1);
    expect((gwSpy.mock.calls[0][0] as { operation: string }).operation).toBe('COURSE_GENERATION');
  }, 20000);

  it('2. Admin /api/v1/admin/reconcile-credits: rejeita CREATOR (403) e permite ADMIN reconciliar UNKNOWN -> COMPENSATED com saldo restaurado no PG 17.11', async () => {
    const creator = await signInAs('rec_cr', ['CREATOR']);
    const key = `rec_unknown_${randomUUID()}`;

    // Simular operação em UNKNOWN após timeout (saldo 30 -> 28)
    const debit = await AiCreditsService.consumeCredits({
      supabase: env.supabase,
      userId: creator.userId,
      roles: ['CREATOR'],
      operation: 'REVIEW_OR_EXPAND',
      idempotencyKey: key,
      requestHash: AiCreditsService.computeRequestHash({ key }),
    });
    expect(debit.allowed).toBe(true);
    expect(debit.operationId).toBeTruthy();

    await AiCreditsService.transitionOperationState({
      supabase: env.supabase,
      operationId: debit.operationId!,
      userId: creator.userId,
      nextStatus: 'PROCESSING',
    });
    await AiCreditsService.transitionOperationState({
      supabase: env.supabase,
      operationId: debit.operationId!,
      userId: creator.userId,
      nextStatus: 'UNKNOWN',
      errorCode: 'PROVIDER_TIMEOUT',
    });

    // CREATOR tenta aceder -> 403
    expect((await reconcileCreditsGET()).status).toBe(403);
    expect(
      (
        await reconcileCreditsPOST(
          new Request('http://127.0.0.1:2009/api/v1/admin/reconcile-credits', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              operationId: debit.operationId,
              decision: 'COMPENSATE',
              reason: 'Tentativa indevida de criador',
            }),
          })
        )
      ).status
    ).toBe(403);

    // ADMIN lista e reconcilia -> FAILED -> COMPENSATED com reconciled_by = admin.userId
    const adminUser = await signInAs('rec_adm', ['ADMIN']);
    const resList = await reconcileCreditsGET();
    expect(resList.status).toBe(200);
    const listJson = await resList.json();
    expect(listJson.operations.some((o: { id: string }) => o.id === debit.operationId)).toBe(true);

    const resComp = await reconcileCreditsPOST(
      new Request('http://127.0.0.1:2009/api/v1/admin/reconcile-credits', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          operationId: debit.operationId,
          decision: 'COMPENSATE',
          reason: 'Confirmado nos logs Groq que o pedido expirou sem entrega.',
        }),
      })
    );
    expect(resComp.status).toBe(200);
    const compJson = await resComp.json();
    expect(compJson.status).toBe('COMPENSATED');
    expect(compJson.remainingCredits).toBe(30);
    expect(compJson.reconciledBy).toBe(adminUser.userId);

    // Confirmar no PostgreSQL 17.11 real (status COMPENSATED + movimento imutável com reconciledBy do Admin)
    const { data: op } = await env.supabase
      .from('ai_credit_operations')
      .select('status, compensation_transaction_id')
      .eq('id', debit.operationId!)
      .single();
    expect(op?.status).toBe('COMPENSATED');
    expect(op?.compensation_transaction_id).toBeTruthy();

    const { data: compTx } = await env.supabase
      .from('ai_credit_transactions')
      .select('delta_credits, metadata')
      .eq('id', op!.compensation_transaction_id)
      .single();
    expect(compTx?.delta_credits).toBe(2);
    expect((compTx?.metadata as Record<string, unknown>)?.reconciledBy).toBe(adminUser.userId);

    const { data: wallet } = await env.supabase
      .from('ai_credit_wallets')
      .select('balance_credits')
      .eq('user_id', creator.userId)
      .single();
    expect(wallet?.balance_credits).toBe(30);
  }, 20000);

  it('3. Admin /api/v1/admin/reconcile-ledger: rejeita CREATOR (403) e migra saldo legado SELLER_RECEIVABLE -> CREATOR_BALANCE para ADMIN', async () => {
    const creator = await signInAs('leg_cr', ['CREATOR']);
    const legacyAccId = await ensureLedgerAccount(env.supabase, creator.userId, 'SELLER_RECEIVABLE');
    await seedLedgerCredit(env.supabase, legacyAccId, 500000, 'SALE', matureDate());

    // CREATOR -> 403
    expect((await reconcileLedgerPOST()).status).toBe(403);

    // ADMIN -> executa reconcile_legacy_ledger_accounts_atomic
    await signInAs('leg_adm', ['ADMIN']);
    const res = await reconcileLedgerPOST();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.reclassifiedAccounts).toBeGreaterThanOrEqual(1);
    expect(json.totalMovedMinor).toBeGreaterThanOrEqual(500000);

    // Confirmar saldo líquido em SELLER_RECEIVABLE == 0
    const { data: entries } = await env.supabase
      .from('ledger_entries')
      .select('direction, amount_minor')
      .eq('account_id', legacyAccId);
    const netLegacy = (entries || []).reduce(
      (s, e) => s + (e.direction === 'CREDIT' ? Number(e.amount_minor) : -Number(e.amount_minor)),
      0
    );
    expect(netLegacy).toBe(0);
  }, 20000);
});
