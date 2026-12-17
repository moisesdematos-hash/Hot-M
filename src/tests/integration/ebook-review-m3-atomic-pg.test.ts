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

import { POST } from '@/app/api/v1/ai-studio/ebook/review/route';
import { AiCoreError, AiCoreGateway } from '@/modules/ai-core';

const VALID_BODY = {
  bookTitle: 'Guia M3 Atómico HOT-M',
  chapterTitle: 'Capítulo 1 — Integridade Financeira',
  content:
    'Este capítulo demonstra o fluxo completo de revisão editorial com débito atómico de créditos IA, máquina de estados e compensação segura.',
  language: 'pt-AO',
  marketPreset: 'ANGOLA_AOA',
};

const VALID_AI_TEXT =
  '## Integridade Financeira na Prática\n\nTexto editorial completo e polido gerado pelo AI Core Gateway com mais de duzentos caracteres para validar o caminho de sucesso real sem activar o fallback editorial local da plataforma HOT-M em Angola.';

function makeReq(body: Record<string, unknown>, idempotencyKey: string): Request {
  return new Request('http://127.0.0.1:2009/api/v1/ai-studio/ebook/review', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-idempotency-key': idempotencyKey,
    },
    body: JSON.stringify(body),
  });
}

describe('Subfase M3 — Integração Real PG 17.11 da Rota POST /api/v1/ai-studio/ebook/review (sem mock das RPCs M1)', () => {
  beforeAll(async () => {
    env = await assertVerifiedLocalHotmTestEnv();
    activeServerClient = env.anonClient;
  }, 20000);

  let gwSpy: ReturnType<typeof vi.spyOn> | null = null;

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

  it('1. Sucesso real IA -> debita 2 créditos, marca SUCCEEDED e replay devolve cache sem nova cobrança', async () => {
    const user = await setupCreator('m3_ok');
    const key = `m3_ok_${randomUUID()}`;

    gwSpy = vi.spyOn(AiCoreGateway, 'execute').mockResolvedValueOnce({
      content: VALID_AI_TEXT,
      provider: 'GROQ',
      model: 'openai/gpt-oss-120b',
      latencyMs: 120,
      tokensIn: 100,
      tokensOut: 150,
    } as never);

    const res1 = await POST(makeReq(VALID_BODY, key));
    expect(res1.status).toBe(200);
    const j1 = await res1.json();
    expect(j1.success).toBe(true);
    expect(j1.generatedBy).toBe('GROQ_AI');
    expect(j1.remainingCredits).toBe(28);
    expect(j1.creditsCompensated).toBe(false);

    // Replay idempotente -> devolve cache sem chamar AiCoreGateway e sem debitar novamente
    const res2 = await POST(makeReq(VALID_BODY, key));
    expect(res2.status).toBe(200);
    const j2 = await res2.json();
    expect(j2.cachedReplay).toBe(true);
    expect(j2.remainingCredits).toBe(28);
    expect(gwSpy).toHaveBeenCalledTimes(1);

    // Conflito com mesma chave + payload diferente -> 409
    const resConflict = await POST(makeReq({ ...VALID_BODY, bookTitle: 'Outro Título' }, key));
    expect(resConflict.status).toBe(409);

    const { data: wallet } = await env.supabase
      .from('ai_credit_wallets')
      .select('balance_credits')
      .eq('user_id', user.userId)
      .single();
    expect(wallet?.balance_credits).toBe(28);
  }, 20000);

  it('2. PROVIDER_UNAVAILABLE -> marca FAILED e compensa atomicamente os 2 créditos no PostgreSQL 17.11', async () => {
    const user = await setupCreator('m3_comp');
    const key = `m3_comp_${randomUUID()}`;

    gwSpy = vi.spyOn(AiCoreGateway, 'execute').mockRejectedValueOnce(
      new AiCoreError({ code: 'PROVIDER_UNAVAILABLE', internalDiagnostics: 'upstream 503' })
    );

    const res = await POST(makeReq(VALID_BODY, key));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.generatedBy).toBe('EDITORIAL_TEMPLATE_ENGINE');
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
    const user = await setupCreator('m3_to');
    const key = `m3_to_${randomUUID()}`;

    gwSpy = vi.spyOn(AiCoreGateway, 'execute').mockRejectedValueOnce(
      new AiCoreError({ code: 'PROVIDER_TIMEOUT', internalDiagnostics: 'timeout 45s' })
    );

    const res = await POST(makeReq(VALID_BODY, key));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.creditsCompensated).toBe(false);
    expect(json.remainingCredits).toBe(28);

    const { data: wallet } = await env.supabase
      .from('ai_credit_wallets')
      .select('balance_credits')
      .eq('user_id', user.userId)
      .single();
    expect(wallet?.balance_credits).toBe(28);

    const { data: op } = await env.supabase
      .from('ai_credit_operations')
      .select('status')
      .eq('user_id', user.userId)
      .eq('idempotency_key', key)
      .single();
    expect(op?.status).toBe('UNKNOWN');
  }, 20000);
});
