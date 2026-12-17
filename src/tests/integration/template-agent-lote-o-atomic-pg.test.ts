import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  assertVerifiedLocalHotmTestEnv,
  createIsolatedTestUser,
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
  getAdminOrFallbackClient: vi.fn(() => env.supabase),
}));

vi.mock('@/modules/auth/auth-service', () => ({
  AuthService: vi.fn().mockImplementation(() => ({
    getCurrentSession: vi.fn(async () => activeSession),
  })),
}));

import { POST } from '@/app/api/v1/ai-studio/template-agent/route';
import { AiCoreError, AiCoreGateway } from '@/modules/ai-core';

const TEMPLATE_BODY = {
  kind: 'TEMPLATE' as const,
  title: 'Sistema Gestão Comercial AOA',
  niche: 'PMEs Luanda',
  format: 'NOTION_WORKSPACE' as const,
  language: 'pt-AO' as const,
};

const VALID_TEMPLATE_JSON = JSON.stringify({
  summary: 'Sistema operacional pronto para vendas em AOA.',
  rawContent:
    '# Sistema Gestão Comercial AOA\n\n## Metas Mensais\n- [ ] Revisar caixa em Kz\n- [ ] Acompanhar leads no WhatsApp Business diariamente.',
  sections: [{ name: 'Comercial', purpose: 'Pipeline de vendas em AOA' }],
  buyerSetupSteps: ['Duplicar template', 'Preencher metas'],
});

function makeReq(body: Record<string, unknown>, idempotencyKey: string): Request {
  return new Request('http://127.0.0.1:2009/api/v1/ai-studio/template-agent', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-idempotency-key': idempotencyKey,
    },
    body: JSON.stringify(body),
  });
}

describe('Lote O — Integração Real PG 17.11 da Rota POST /api/v1/ai-studio/template-agent (sem mock das RPCs M1)', () => {
  let gwSpy: ReturnType<typeof vi.spyOn> | null = null;

  beforeAll(async () => {
    env = await assertVerifiedLocalHotmTestEnv();
    activeServerClient = env.anonClient;
  }, 20000);

  afterEach(() => {
    gwSpy?.mockRestore();
    gwSpy = null;
  });

  async function setupCreator(label: string) {
    const user = await createIsolatedTestUser(env.supabase, label);
    activeServerClient = await signInIsolatedUserClient(env.url, env.anonKey, user.email, user.password);
    activeSession = { id: user.userId, email: user.email, roles: ['CREATOR'] };
    return user;
  }

  it('1. Sucesso real IA -> debita 5 créditos, marca SUCCEEDED, replay devolve cache e conflito devolve 409', async () => {
    const user = await setupCreator('lo_ok');
    const key = `lo_ok_${randomUUID()}`;

    gwSpy = vi.spyOn(AiCoreGateway, 'execute').mockResolvedValueOnce({
      content: VALID_TEMPLATE_JSON,
      provider: 'GROQ',
      model: 'openai/gpt-oss-120b',
      latencyMs: 110,
      tokensIn: 80,
      tokensOut: 220,
    } as never);

    const res1 = await POST(makeReq(TEMPLATE_BODY, key));
    expect(res1.status).toBe(200);
    const j1 = await res1.json();
    expect(j1.success).toBe(true);
    expect(j1.asset.generatedBy).toBe('GROQ_AI');
    expect(j1.remainingCredits).toBe(25);

    const res2 = await POST(makeReq(TEMPLATE_BODY, key));
    expect(res2.status).toBe(200);
    const j2 = await res2.json();
    expect(j2.cachedReplay).toBe(true);
    expect(j2.remainingCredits).toBe(25);
    expect(gwSpy).toHaveBeenCalledTimes(1);

    const resConflict = await POST(makeReq({ ...TEMPLATE_BODY, title: 'Outro Título' }, key));
    expect(resConflict.status).toBe(409);

    const { data: wallet } = await env.supabase
      .from('ai_credit_wallets')
      .select('balance_credits')
      .eq('user_id', user.userId)
      .single();
    expect(wallet?.balance_credits).toBe(25);
  }, 20000);

  it('2. PROVIDER_UNAVAILABLE -> marca FAILED e compensa atomicamente os 5 créditos no PostgreSQL 17.11', async () => {
    const user = await setupCreator('lo_comp');
    const key = `lo_comp_${randomUUID()}`;

    gwSpy = vi.spyOn(AiCoreGateway, 'execute').mockRejectedValueOnce(
      new AiCoreError({ code: 'PROVIDER_UNAVAILABLE', internalDiagnostics: '503 upstream' })
    );

    const res = await POST(makeReq(TEMPLATE_BODY, key));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.asset.generatedBy).toBe('HOTM_BUILDER_ENGINE');
    expect(json.creditsCompensated).toBe(true);
    expect(json.remainingCredits).toBe(30);

    const { data: wallet } = await env.supabase
      .from('ai_credit_wallets')
      .select('balance_credits')
      .eq('user_id', user.userId)
      .single();
    expect(wallet?.balance_credits).toBe(30);

    const { data: op } = await env.supabase
      .from('ai_credit_operations')
      .select('status')
      .eq('user_id', user.userId)
      .eq('idempotency_key', key)
      .single();
    expect(op?.status).toBe('COMPENSATED');
  }, 20000);

  it('3. PROVIDER_TIMEOUT -> marca UNKNOWN e NUNCA compensa automaticamente os créditos', async () => {
    const user = await setupCreator('lo_to');
    const key = `lo_to_${randomUUID()}`;

    gwSpy = vi.spyOn(AiCoreGateway, 'execute').mockRejectedValueOnce(
      new AiCoreError({ code: 'PROVIDER_TIMEOUT', internalDiagnostics: '55s timeout' })
    );

    const res = await POST(makeReq(TEMPLATE_BODY, key));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.creditsCompensated).toBe(false);
    expect(json.remainingCredits).toBe(25);

    const { data: wallet } = await env.supabase
      .from('ai_credit_wallets')
      .select('balance_credits')
      .eq('user_id', user.userId)
      .single();
    expect(wallet?.balance_credits).toBe(25);

    const { data: op } = await env.supabase
      .from('ai_credit_operations')
      .select('status')
      .eq('user_id', user.userId)
      .eq('idempotency_key', key)
      .single();
    expect(op?.status).toBe('UNKNOWN');
  }, 20000);
});
