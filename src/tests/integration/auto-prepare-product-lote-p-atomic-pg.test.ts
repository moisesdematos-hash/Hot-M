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
let activeSession: { id: string; email: string; roles: string[]; fullName: string } | null = null;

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

import { POST } from '@/app/api/v1/ai-studio/auto-prepare-product/route';
import { AiCoreError, AiCoreGateway } from '@/modules/ai-core';
import { SalesPageService } from '@/modules/sales-pages/sales-page-service';
import { CommercialReadinessService } from '@/modules/products/commercial-readiness';

const VALID_SALES_COPY_JSON = JSON.stringify({
  headline: 'Domine Finanças PME em Angola',
  subheadline: 'Template completo com controlo em Kwanza',
  ctaText: 'Comprar Agora',
  benefits: ['B1', 'B2', 'B3', 'B4', 'B5'],
  faq: [{ question: 'Como recebo?', answer: 'Acesso imediato.' }],
});

const VALID_TEMPLATE_JSON = JSON.stringify({
  summary: 'Template comercial pronto para PMEs em Luanda.',
  rawContent: '# Template PME Angola\n\nConteúdo completo e estruturado com mais de quarenta caracteres para validação.',
  sections: [{ name: 'Caixa', purpose: 'Controlo em AOA' }],
  buyerSetupSteps: ['Duplicar'],
});

function makeReq(body: Record<string, unknown>, idempotencyKey: string): Request {
  return new Request('http://127.0.0.1:2009/api/v1/ai-studio/auto-prepare-product', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-idempotency-key': idempotencyKey,
    },
    body: JSON.stringify(body),
  });
}

describe('Lote P — Integração Real PG 17.11 da Rota POST /api/v1/ai-studio/auto-prepare-product (sem mock das RPCs M1)', () => {
  let gwSpy: ReturnType<typeof vi.spyOn> | null = null;
  let spSpy: ReturnType<typeof vi.spyOn> | null = null;
  let readySpy: ReturnType<typeof vi.spyOn> | null = null;

  beforeAll(async () => {
    env = await assertVerifiedLocalHotmTestEnv();
    activeServerClient = env.anonClient;
  }, 20000);

  afterEach(() => {
    gwSpy?.mockRestore();
    gwSpy = null;
    spSpy?.mockRestore();
    spSpy = null;
    readySpy?.mockRestore();
    readySpy = null;
  });

  async function setupCreatorWithTemplateProduct(label: string) {
    spSpy = vi.spyOn(SalesPageService.prototype, 'upsertSalesPage').mockResolvedValue({
      id: randomUUID(),
      productId: randomUUID(),
      headline: 'H',
      subheadline: 'S',
      vslVideoUrl: '',
      ctaText: 'Comprar',
      accentColor: '#ea580c',
      guaranteeDays: 7,
      benefits: [],
      faq: [],
      isPublished: true,
    });
    readySpy = vi.spyOn(CommercialReadinessService.prototype, 'evaluate').mockResolvedValue({
      status: 'PRONTO',
      checks: [],
    } as never);
    const user = await createIsolatedTestUser(env.supabase, label);
    const slug = `template-${label}-${randomUUID().slice(0, 8)}`;
    const { data: product, error: prodErr } = await env.supabase
      .from('products')
      .insert({
        creator_id: user.userId,
        title: `[Template] Gestão PME ${label}`,
        slug,
        description: 'Workspace operacional para empresas em Angola',
        product_type: 'TEMPLATE',
        status: 'DRAFT',
      })
      .select('id, slug')
      .single();
    expect(prodErr).toBeNull();
    activeServerClient = await signInIsolatedUserClient(env.url, env.anonKey, user.email, user.password);
    activeSession = { id: user.userId, email: user.email, roles: ['CREATOR'], fullName: `Creator ${label}` };
    return { user, productId: product!.id as string };
  }

  it('1. Sucesso real IA -> debita 15 créditos, marca SUCCEEDED, replay devolve cache e conflito devolve 409', async () => {
    const { user, productId } = await setupCreatorWithTemplateProduct('lp_ok');
    const key = `lp_ok_${randomUUID()}`;

    gwSpy = vi
      .spyOn(AiCoreGateway, 'execute')
      .mockResolvedValueOnce({ content: VALID_SALES_COPY_JSON, provider: 'GROQ', model: 'openai/gpt-oss-120b' } as never)
      .mockResolvedValueOnce({ content: VALID_TEMPLATE_JSON, provider: 'GROQ', model: 'openai/gpt-oss-120b' } as never);

    const res1 = await POST(makeReq({ productId, force: true }, key));
    const j1 = await res1.json();
    expect(res1.status, JSON.stringify(j1)).toBe(200);
    expect(j1.success).toBe(true);
    expect(j1.deliverableKind).toBe('TEMPLATE');
    expect(j1.remainingCredits).toBe(15);

    // Replay idempotente -> cache sem nova cobrança nem nova chamada ao Gateway
    const res2 = await POST(makeReq({ productId, force: true }, key));
    expect(res2.status).toBe(200);
    const j2 = await res2.json();
    expect(j2.cachedReplay).toBe(true);
    expect(j2.remainingCredits).toBe(15);
    expect(gwSpy).toHaveBeenCalledTimes(2);

    // Conflito com mesma chave + payload diferente -> 409
    const resConflict = await POST(makeReq({ productId, force: true, enableAffiliate: true }, key));
    expect(resConflict.status).toBe(409);

    const { data: wallet } = await env.supabase
      .from('ai_credit_wallets')
      .select('balance_credits')
      .eq('user_id', user.userId)
      .single();
    expect(wallet?.balance_credits).toBe(15);
  }, 25000);

  it('2. PROVIDER_UNAVAILABLE em todas as etapas -> marca FAILED e compensa atomicamente os 15 créditos no PostgreSQL 17.11', async () => {
    const { user, productId } = await setupCreatorWithTemplateProduct('lp_comp');
    const key = `lp_comp_${randomUUID()}`;

    gwSpy = vi
      .spyOn(AiCoreGateway, 'execute')
      .mockRejectedValueOnce(new AiCoreError({ code: 'PROVIDER_UNAVAILABLE', internalDiagnostics: '503' }))
      .mockRejectedValueOnce(new AiCoreError({ code: 'PROVIDER_UNAVAILABLE', internalDiagnostics: '503' }));

    const res = await POST(makeReq({ productId, force: true }, key));
    expect(res.status).toBe(200);
    const json = await res.json();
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
  }, 25000);

  it('3. PROVIDER_TIMEOUT sem entrega IA -> marca UNKNOWN e NUNCA compensa automaticamente os 15 créditos', async () => {
    const { user, productId } = await setupCreatorWithTemplateProduct('lp_to');
    const key = `lp_to_${randomUUID()}`;

    gwSpy = vi
      .spyOn(AiCoreGateway, 'execute')
      .mockRejectedValueOnce(new AiCoreError({ code: 'PROVIDER_TIMEOUT', internalDiagnostics: 'timeout' }))
      .mockRejectedValueOnce(new AiCoreError({ code: 'PROVIDER_TIMEOUT', internalDiagnostics: 'timeout' }));

    const res = await POST(makeReq({ productId, force: true }, key));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.creditsCompensated).toBe(false);
    expect(json.remainingCredits).toBe(15);

    const { data: wallet } = await env.supabase
      .from('ai_credit_wallets')
      .select('balance_credits')
      .eq('user_id', user.userId)
      .single();
    expect(wallet?.balance_credits).toBe(15);

    const { data: op } = await env.supabase
      .from('ai_credit_operations')
      .select('status')
      .eq('user_id', user.userId)
      .eq('idempotency_key', key)
      .single();
    expect(op?.status).toBe('UNKNOWN');
  }, 25000);
});
