import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { POST } from '@/app/api/v1/products/[id]/sales-page/route';
import { SalesPageService } from '@/modules/sales-pages/sales-page-service';
import { AiCoreError, AiCoreGateway } from '@/modules/ai-core';
import { resetAiTelemetry } from '@/core/ai/groq-client';
import { AI_PLANS, AI_OPERATION_COSTS } from '@/modules/ai-studio/ai-credits-service';

const PRODUCT_ID = '22222222-2222-4222-8222-222222222222';
const CREATOR_ID = '11111111-1111-4111-8111-111111111111';

const mockState = vi.hoisted(() => ({
  authUserId: '11111111-1111-4111-8111-111111111111' as string | null,
  session: {
    id: '11111111-1111-4111-8111-111111111111',
    roles: ['CREATOR'],
  } as { id: string; roles: string[] } | null,
  product: {
    id: '22222222-2222-4222-8222-222222222222',
    title: 'Curso Completo de Finanças BODIVA',
    description: 'Aprenda a investir em Títulos do Tesouro em Angola.',
    creator_id: '11111111-1111-4111-8111-111111111111',
  } as Record<string, unknown> | null,
  getUserCalls: 0,
  writes: [] as Array<{ table: string; op: string; payload: Record<string, unknown> }>,
  dbOps: [] as Array<{ target: string; op: 'insert' | 'update' | 'delete' | 'upsert' | 'rpc'; payload: unknown }>,
}));

function buildMockDb(): SupabaseClient {
  const rateCards = [
    {
      id: 'rc_groq_v2',
      provider: 'GROQ',
      model_id: 'openai/gpt-oss-120b',
      operation_type: 'CHAT_COMPLETION',
      tariff_version: '2026-12-official-v2',
      unit_type: 'TOKENS_1M',
      input_rate_micros: 150_000,
      output_rate_micros: 600_000,
      provider_currency: 'USD',
      effective_from: '2026-01-01T00:00:00Z',
      effective_to: null,
      is_active: true,
    },
    {
      id: 'rc_openai_v2',
      provider: 'OPENAI',
      model_id: 'gpt-5-mini',
      operation_type: 'CHAT_COMPLETION',
      tariff_version: '2026-12-official-v2',
      unit_type: 'TOKENS_1M',
      input_rate_micros: 250_000,
      output_rate_micros: 2_000_000,
      provider_currency: 'USD',
      effective_from: '2026-01-01T00:00:00Z',
      effective_to: null,
      is_active: true,
    },
  ];
  const exchangeRates = [
    { base_currency: 'USD', target_currency: 'AOA', rate: 900, created_at: '2026-01-01T00:00:00Z' },
  ];

  const client = {
    auth: {
      getUser: async () => {
        mockState.getUserCalls += 1;
        return {
          data: { user: mockState.authUserId ? { id: mockState.authUserId } : null },
          error: null,
        };
      },
    },
    rpc(fnName: string, args?: unknown) {
      mockState.dbOps.push({ target: fnName, op: 'rpc', payload: args ?? null });
      return Promise.resolve({ data: null, error: null });
    },
    from(table: string) {
      const filters: Array<(row: Record<string, unknown>) => boolean> = [];
      let pendingInsert: Record<string, unknown> | null = null;

      const execSelect = () => {
        const rows =
          table === 'products'
            ? mockState.product
              ? [mockState.product]
              : []
            : table === 'ai_provider_rate_cards'
            ? rateCards
            : table === 'exchange_rates'
            ? exchangeRates
            : [];
        return { data: rows.filter((r) => filters.every((f) => f(r))), error: null };
      };

      const builder: Record<string, unknown> = {
        select: () => builder,
        eq(col: string, val: unknown) {
          filters.push((r) => r[col] === val);
          return builder;
        },
        order: () => builder,
        insert(payload: Record<string, unknown>) {
          const inserted = {
            id: `${table}_${mockState.writes.length + 1}`,
            created_at: new Date().toISOString(),
            ...payload,
          };
          mockState.writes.push({ table, op: 'insert', payload: inserted });
          mockState.dbOps.push({ target: table, op: 'insert', payload: inserted });
          pendingInsert = inserted;
          return builder;
        },
        update(payload: Record<string, unknown>) {
          mockState.dbOps.push({ target: table, op: 'update', payload });
          return builder;
        },
        delete() {
          mockState.dbOps.push({ target: table, op: 'delete', payload: null });
          return builder;
        },
        upsert(payload: Record<string, unknown>) {
          mockState.dbOps.push({ target: table, op: 'upsert', payload });
          return builder;
        },
        maybeSingle() {
          const res = execSelect();
          return Promise.resolve({ data: res.data[0] ?? null, error: null });
        },
        single() {
          if (pendingInsert) return Promise.resolve({ data: pendingInsert, error: null });
          const res = execSelect();
          return Promise.resolve({ data: res.data[0] ?? null, error: null });
        },
        then(resolve: (val: unknown) => void) {
          resolve(pendingInsert ? { data: pendingInsert, error: null } : execSelect());
        },
      };
      return builder;
    },
  };

  return client as unknown as SupabaseClient;
}

vi.mock('@/core/database/supabase-server', () => ({
  createServerSupabaseClient: async () => buildMockDb(),
}));

vi.mock('@/core/database/supabase-admin', () => ({
  getAdminOrFallbackClient: () => buildMockDb(),
}));

vi.mock('@/modules/auth/auth-service', () => ({
  AuthService: class MockAuthService {
    async getCurrentSession() {
      return mockState.session;
    }
  },
}));

const VALID_COPY_JSON = JSON.stringify({
  headline: 'Domine a BODIVA e Multiplique o Seu Património em Kwanzas',
  subheadline: 'O método prático para investir em Títulos do Tesouro com segurança em Angola',
  ctaText: 'Garantir Meu Acesso Agora (Multicaixa)',
  benefits: ['Passo a passo BODIVA', 'Planilha de rentabilidade', 'Suporte direto'],
  faq: [{ question: 'Preciso de muito capital?', answer: 'Não, pode começar com valores acessíveis.' }],
});

function callPost(id: string = PRODUCT_ID) {
  return POST(new Request(`http://localhost/api/v1/products/${id}/sales-page`, { method: 'POST' }), {
    params: Promise.resolve({ id }),
  });
}

describe('Etapa 8.2 / Momento 3 (Lote J) — Nona Migração: Sales Page Copy -> AI Core Gateway', () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    mockState.authUserId = CREATOR_ID;
    mockState.session = { id: CREATOR_ID, roles: ['CREATOR'] };
    mockState.product = {
      id: PRODUCT_ID,
      title: 'Curso Completo de Finanças BODIVA',
      description: 'Aprenda a investir em Títulos do Tesouro em Angola.',
      creator_id: CREATOR_ID,
    };
    mockState.getUserCalls = 0;
    mockState.writes = [];
    mockState.dbOps = [];
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetAiTelemetry();
    process.env = { ...origEnv };
  });

  it('1. Gateway exclusivo (SALES_PAGE_COPY, GROQ_API_KEY vazia -> OpenAI, 1 chamada, sem modelo legado) + 1 evento ACTUAL com credits_consumed=0', async () => {
    delete process.env.GROQ_API_KEY;
    delete process.env.GROQ_MODEL;
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENROUTER_API_KEY;
    process.env.OPENAI_API_KEY = 'sk-openai-sales-copy';

    const gwSpy = vi.spyOn(AiCoreGateway, 'execute');
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: VALID_COPY_JSON } }],
          usage: { prompt_tokens: 400, completion_tokens: 300, total_tokens: 700 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const res = await callPost();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.copy.headline).toContain('BODIVA');
    expect(json.copy.benefits).toHaveLength(3);

    expect(gwSpy).toHaveBeenCalledTimes(1);
    const [gwReq, gwOpts] = gwSpy.mock.calls[0];
    const reqObj = gwReq as Record<string, unknown>;
    expect(reqObj.operation).toBe('SALES_PAGE_COPY');
    expect(reqObj.temperature).toBe(0.7);
    expect(reqObj.jsonMode).toBe(true);
    expect(reqObj.preferredModel).toBeUndefined();
    expect(reqObj.productId).toBe(PRODUCT_ID);
    expect(gwOpts.identity.authSource).toBe('SUPABASE_AUTH');
    expect(gwOpts.creditsConsumed).toBe(0);

    expect(mockState.writes).toHaveLength(1);
    expect(mockState.writes[0].table).toBe('ai_usage_cost_events');
    expect(mockState.writes[0].payload.provider).toBe('OPENAI');
    expect(mockState.writes[0].payload.product_id).toBe(PRODUCT_ID);
    expect(mockState.writes[0].payload.credits_consumed).toBe(0);
    expect(mockState.writes[0].payload.cost_status).toBe('ACTUAL');
  });

  it('2. Segurança, Ownership, Validação UUID e RBAC: 401 sem auth/mismatch; 400 UUID inválido; 403 outro dono/BUYER/AFFILIATE; 200 CREATOR/ADMIN/SUPER_ADMIN', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    // Sem auth -> 401
    mockState.authUserId = null;
    expect((await callPost()).status).toBe(401);
    expect(mockState.getUserCalls).toBe(1);

    // Mismatch -> 401
    mockState.authUserId = CREATOR_ID;
    mockState.session = { id: '99999999-9999-4999-8999-999999999999', roles: ['CREATOR'] };
    expect((await callPost()).status).toBe(401);

    // UUID inválido -> 400
    mockState.session = { id: CREATOR_ID, roles: ['CREATOR'] };
    expect((await callPost('not-a-uuid')).status).toBe(400);

    // Produto de outro criador -> 403
    mockState.product = { ...mockState.product!, creator_id: '88888888-8888-4888-8888-888888888888' };
    expect((await callPost()).status).toBe(403);

    // BUYER e AFFILIATE (mesmo sendo creator_id) -> 403 sem fetch, sem fallback, sem eventos
    mockState.product = { ...mockState.product!, creator_id: CREATOR_ID };
    for (const deniedRole of ['BUYER', 'AFFILIATE'] as const) {
      mockState.session = { id: CREATOR_ID, roles: [deniedRole] };
      const r403 = await callPost();
      expect(r403.status).toBe(403);
      const j403 = await r403.json();
      expect(j403.code).toBe('AUTHORIZATION_ERROR');
      expect(j403.copy).toBeUndefined();
    }
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(mockState.writes).toHaveLength(0);

    // CREATOR, ADMIN e SUPER_ADMIN -> 200
    process.env.GROQ_API_KEY = 'gsk_sales_roles';
    for (const role of ['CREATOR', 'ADMIN', 'SUPER_ADMIN'] as const) {
      mockState.session = { id: CREATOR_ID, roles: [role] };
      fetchSpy.mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: VALID_COPY_JSON } }],
            usage: { prompt_tokens: 200, completion_tokens: 150, total_tokens: 350 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );
      const rOk = await callPost();
      expect(rOk.status).toBe(200);
      expect((await rOk.json()).copy.headline).toContain('BODIVA');
    }
  });

  it('3. Fallback em UNAVAILABLE, TIMEOUT, JSON inválido e JSON incompleto; 401/403/500 NUNCA acionam fallback e são sanitizados', async () => {
    // 1. PROVIDER_UNAVAILABLE -> fallback sem eventos
    process.env.GROQ_API_KEY = 'gsk_invalid';
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENROUTER_API_KEY;
    delete process.env.OPENAI_API_KEY;
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('Unauthorized', { status: 401 }));

    const rUnav = await callPost();
    expect(rUnav.status).toBe(200);
    expect((await rUnav.json()).copy.headline).toContain('Domine Curso Completo');
    expect(mockState.writes).toHaveLength(0);

    // 2. PROVIDER_TIMEOUT -> fallback sem eventos
    vi.spyOn(AiCoreGateway, 'execute').mockRejectedValueOnce(
      new AiCoreError({ code: 'PROVIDER_TIMEOUT', internalDiagnostics: 'Timeout simulado' })
    );
    const rTimeout = await callPost();
    expect(rTimeout.status).toBe(200);
    expect((await rTimeout.json()).copy.headline).toContain('Domine Curso Completo');
    expect(mockState.writes).toHaveLength(0);

    // 3. JSON inválido -> fallback
    process.env.GROQ_API_KEY = 'gsk_badjson';
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: 'NOT_JSON {{{' } }],
          usage: { prompt_tokens: 120, completion_tokens: 20, total_tokens: 140 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    expect((await (await callPost()).json()).copy.headline).toContain('Domine Curso Completo');

    // 4. JSON incompleto (sem benefits) -> fallback
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify({ headline: 'Só título' }) } }],
          usage: { prompt_tokens: 120, completion_tokens: 20, total_tokens: 140 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    expect((await (await callPost()).json()).copy.headline).toContain('Domine Curso Completo');

    // 5. 401, 403 e 500 -> NUNCA acionam fallback e são sanitizados
    for (const [err, expectedStatus, expectedCode] of [
      [new AiCoreError({ code: 'AUTHENTICATION_ERROR' }), 401, 'AUTHENTICATION_ERROR'],
      [new AiCoreError({ code: 'AUTHORIZATION_ERROR' }), 403, 'AUTHORIZATION_ERROR'],
      [new Error('Crash gsk_secret_sales999\n    at secret_sales.ts:44'), 500, 'INTERNAL_ERROR'],
    ] as const) {
      vi.spyOn(AiCoreGateway, 'execute').mockRejectedValueOnce(err);
      const rErr = await callPost();
      expect(rErr.status).toBe(expectedStatus);
      const jErr = await rErr.json();
      expect(jErr.copy).toBeUndefined();
      expect(jErr.code).toBe(expectedCode);
      expect(jErr.error).not.toContain('gsk_secret');
      expect(jErr.error).not.toContain('secret_sales.ts');
    }
  });

  it('4. Integridade financeira (anti-escrita insert/update/upsert/delete/rpc) e retrocompatibilidade do SalesPageService', async () => {
    process.env.GROQ_API_KEY = 'gsk_sales_fin';
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: VALID_COPY_JSON } }],
          usage: { prompt_tokens: 250, completion_tokens: 180, total_tokens: 430 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    await callPost();

    expect(mockState.dbOps.filter((op) => op.op !== 'insert')).toHaveLength(0);
    expect(
      mockState.dbOps.filter((op) =>
        /ledger|credit_wallet|credit_transaction|order|payment|offer|price|withdrawal|refund|balance/i.test(
          op.target
        )
      )
    ).toHaveLength(0);
    expect(mockState.dbOps).toHaveLength(1);
    expect(mockState.dbOps[0].target).toBe('ai_usage_cost_events');
    expect(AI_PLANS.find((p) => p.id === 'PRO')?.priceAoa).toBe(9900);
    expect(AI_PLANS.find((p) => p.id === 'STUDIO')?.priceAoa).toBe(24900);
    expect(AI_OPERATION_COSTS.EBOOK_CHAPTER).toBe(5);

    // Retrocompatibilidade: sem options (groqApiKey vazio -> fallback sem fetch; com groqApiKey -> callGroqChatWithFailover)
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const fb = await SalesPageService.generateAiSalesCopy({ title: 'Produto Legado', groqApiKey: '' });
    expect(fb.headline).toContain('Produto Legado');
    expect(fetchSpy).not.toHaveBeenCalled();

    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ choices: [{ message: { content: VALID_COPY_JSON } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    const aiLegacy = await SalesPageService.generateAiSalesCopy({
      title: 'Produto Legado',
      groqApiKey: 'gsk_legacy_sales',
    });
    expect(aiLegacy.headline).toContain('BODIVA');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});
