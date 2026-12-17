import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { POST } from '@/app/api/v1/ai-studio/expand-lesson/route';
import { AiStudioService } from '@/modules/ai-studio/ai-studio-service';
import { AiCoreError, AiCoreGateway } from '@/modules/ai-core';
import { resetAiTelemetry } from '@/core/ai/groq-client';
import { AI_PLANS, AI_OPERATION_COSTS } from '@/modules/ai-studio/ai-credits-service';

const mockState = vi.hoisted(() => ({
  authUserId: '11111111-1111-4111-8111-111111111111' as string | null,
  session: {
    id: '11111111-1111-4111-8111-111111111111',
    roles: ['CREATOR'],
  } as { id: string; roles: string[] } | null,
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
          table === 'ai_provider_rate_cards'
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

const LONG_EXPANDED_SCRIPT =
  'Abertura prática de alto impacto: em Angola, milhares de empreendedores desperdiçam orçamento em anúncios porque não medem o custo por lead nem configuram o funil de checkout Multicaixa Express. Passo 1: defina o indicador principal de conversão. Passo 2: estruture a oferta com proposta clara em Kwanzas. Passo 3: valide com 10 clientes reais antes de escalar o investimento.';

const VALID_EXPAND_JSON = JSON.stringify({
  avatarScript: LONG_EXPANDED_SCRIPT,
  keyTakeaways: ['Medir CPL diário', 'Configurar Multicaixa Express', 'Validar antes de escalar'],
  durationMinutes: 14,
});

const VALID_PAYLOAD = {
  courseTitle: 'Formação Completa em Tráfego Pago',
  moduleTitle: 'Módulo 1: Fundamentos',
  lessonTitle: 'Aula 1.1: Métricas de Conversão',
  currentScript: 'Nesta aula vamos aprender a medir o retorno sobre investimento em anúncios.',
  avatarName: 'Dra. Beatriz',
  targetAudience: 'Empreendedores angolanos',
};

function makeRequest(body: Record<string, unknown>) {
  return new Request('http://localhost/api/v1/ai-studio/expand-lesson', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('Etapa 8.2 / Momento 3 (Lote I) — Oitava Migração: Expand Lesson -> AI Core Gateway', () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    mockState.authUserId = '11111111-1111-4111-8111-111111111111';
    mockState.session = { id: '11111111-1111-4111-8111-111111111111', roles: ['CREATOR'] };
    mockState.getUserCalls = 0;
    mockState.writes = [];
    mockState.dbOps = [];
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetAiTelemetry();
    process.env = { ...origEnv };
  });

  it('Grupos A & F: Gateway exclusivo (COURSE_GENERATION, temp=0.65, maxTokens=3500, jsonMode=true, sem modelo legado, sem GROQ_API_KEY) + 1 evento ACTUAL com credits_consumed=0', async () => {
    delete process.env.GROQ_API_KEY;
    delete process.env.GROQ_MODEL;
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENROUTER_API_KEY;
    process.env.OPENAI_API_KEY = 'sk-openai-expand-test';

    const gwSpy = vi.spyOn(AiCoreGateway, 'execute');
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: VALID_EXPAND_JSON } }],
          usage: { prompt_tokens: 600, completion_tokens: 450, total_tokens: 1050 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const res = await POST(
      makeRequest({
        ...VALID_PAYLOAD,
        productId: '22222222-2222-4222-8222-222222222222',
        projectId: '33333333-3333-4333-8333-333333333333',
      })
    );

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.generatedBy).toBe('GROQ_AI');
    expect(json.avatarScript).toBe(LONG_EXPANDED_SCRIPT);
    expect(json.keyTakeaways).toHaveLength(3);
    expect(json.durationMinutes).toBe(14);

    expect(gwSpy).toHaveBeenCalledTimes(1);
    const [gwReq, gwOpts] = gwSpy.mock.calls[0];
    const reqObj = gwReq as Record<string, unknown>;
    expect(reqObj.operation).toBe('COURSE_GENERATION');
    expect(reqObj.temperature).toBe(0.65);
    expect(reqObj.maxTokens).toBe(3500);
    expect(reqObj.jsonMode).toBe(true);
    expect(reqObj.preferredModel).toBeUndefined();
    expect(gwOpts.identity.authSource).toBe('SUPABASE_AUTH');
    expect(gwOpts.identity.userId).toBe('11111111-1111-4111-8111-111111111111');
    expect(gwOpts.creditsConsumed).toBe(0);

    // Observabilidade 8.1: exatamente 1 evento ACTUAL sem duplicação
    expect(mockState.writes).toHaveLength(1);
    expect(mockState.writes[0].table).toBe('ai_usage_cost_events');
    expect(mockState.writes[0].payload.provider).toBe('OPENAI');
    expect(mockState.writes[0].payload.user_id).toBe('11111111-1111-4111-8111-111111111111');
    expect(mockState.writes[0].payload.product_id).toBe('22222222-2222-4222-8222-222222222222');
    expect(mockState.writes[0].payload.project_id).toBe('33333333-3333-4333-8333-333333333333');
    expect(mockState.writes[0].payload.credits_consumed).toBe(0);
    expect(mockState.writes[0].payload.cost_status).toBe('ACTUAL');
  });

  it('Grupos B & C: Autenticação cruzada (401), anti-spoofing e RBAC (CREATOR/ADMIN/SUPER_ADMIN -> 200; BUYER/AFFILIATE -> 403 sem fetch/fallback/eventos)', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    // Sem auth -> 401
    mockState.authUserId = null;
    expect((await POST(makeRequest(VALID_PAYLOAD))).status).toBe(401);
    expect(mockState.getUserCalls).toBe(1);

    // Sem sessão -> 401
    mockState.authUserId = '11111111-1111-4111-8111-111111111111';
    mockState.session = null;
    expect((await POST(makeRequest(VALID_PAYLOAD))).status).toBe(401);

    // Mismatch -> 401
    mockState.session = { id: '99999999-9999-4999-8999-999999999999', roles: ['CREATOR'] };
    expect((await POST(makeRequest(VALID_PAYLOAD))).status).toBe(401);

    // BUYER e AFFILIATE (mesmo enviando roles=['ADMIN'] no body) -> 403 sem fetch, sem fallback, sem eventos
    for (const deniedRole of ['BUYER', 'AFFILIATE'] as const) {
      mockState.session = { id: '11111111-1111-4111-8111-111111111111', roles: [deniedRole] };
      const r403 = await POST(makeRequest({ ...VALID_PAYLOAD, roles: ['ADMIN', 'SUPER_ADMIN'] }));
      expect(r403.status).toBe(403);
      const j403 = await r403.json();
      expect(j403.code).toBe('AUTHORIZATION_ERROR');
      expect(j403.avatarScript).toBeUndefined();
    }
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(mockState.writes).toHaveLength(0);

    // CREATOR, ADMIN e SUPER_ADMIN -> 200 (e payload spoofed ignorado)
    process.env.GROQ_API_KEY = 'gsk_expand_roles';
    const gwSpy = vi.spyOn(AiCoreGateway, 'execute');
    for (const role of ['CREATOR', 'ADMIN', 'SUPER_ADMIN'] as const) {
      mockState.session = { id: '11111111-1111-4111-8111-111111111111', roles: [role] };
      fetchSpy.mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: VALID_EXPAND_JSON } }],
            usage: { prompt_tokens: 300, completion_tokens: 200, total_tokens: 500 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );
      const rOk = await POST(
        makeRequest({ ...VALID_PAYLOAD, userId: '88888888-8888-4888-8888-888888888888', roles: ['SUPER_ADMIN'] })
      );
      expect(rOk.status).toBe(200);
      expect((await rOk.json()).generatedBy).toBe('GROQ_AI');
    }
    expect(gwSpy.mock.calls[0][1].identity.userId).toBe('11111111-1111-4111-8111-111111111111');
    expect(gwSpy.mock.calls[0][1].identity.roles).toEqual(['CREATOR']);
  });

  it('Grupo D: Validação HTTP (JSON malformado -> 400, payload inválido -> 400 sem details, UUID inválido -> 400, "" -> null)', async () => {
    const gwSpy = vi.spyOn(AiCoreGateway, 'execute');

    const badJsonReq = new Request('http://localhost/api/v1/ai-studio/expand-lesson', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{malformed',
    });
    const rBadJson = await POST(badJsonReq);
    expect(rBadJson.status).toBe(400);
    expect((await rBadJson.json()).avatarScript).toBeUndefined();

    const rBadPayload = await POST(makeRequest({ courseTitle: 'A', moduleTitle: 'B', lessonTitle: 'C', currentScript: '123' }));
    expect(rBadPayload.status).toBe(400);
    expect((await rBadPayload.json()).details).toBeUndefined();

    const rBadUuid = await POST(makeRequest({ ...VALID_PAYLOAD, productId: 'not-a-uuid' }));
    expect(rBadUuid.status).toBe(400);
    expect(gwSpy).not.toHaveBeenCalled();

    process.env.GROQ_API_KEY = 'gsk_expand_empty_uuid';
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: VALID_EXPAND_JSON } }],
          usage: { prompt_tokens: 200, completion_tokens: 150, total_tokens: 350 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    const rEmpty = await POST(makeRequest({ ...VALID_PAYLOAD, productId: '', projectId: '' }));
    expect(rEmpty.status).toBe(200);
    expect(mockState.writes[0].payload.product_id).toBeNull();
    expect(mockState.writes[0].payload.project_id).toBeNull();
  });

  it('Grupo E: Fallback HOTM_TEMPLATE_ENGINE nos 5 cenários permitidos (UNAVAILABLE, TIMEOUT, JSON inválido, avatarScript ausente, <=200 chars); 401/403/500 NUNCA acionam fallback', async () => {
    // 1. PROVIDER_UNAVAILABLE -> fallback sem eventos
    process.env.GROQ_API_KEY = 'gsk_invalid';
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENROUTER_API_KEY;
    delete process.env.OPENAI_API_KEY;
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('Unauthorized', { status: 401 }));

    const rUnav = await POST(makeRequest(VALID_PAYLOAD));
    expect(rUnav.status).toBe(200);
    expect((await rUnav.json()).generatedBy).toBe('HOTM_TEMPLATE_ENGINE');
    expect(mockState.writes).toHaveLength(0);

    // 2. PROVIDER_TIMEOUT -> fallback sem eventos
    vi.spyOn(AiCoreGateway, 'execute').mockRejectedValueOnce(
      new AiCoreError({ code: 'PROVIDER_TIMEOUT', internalDiagnostics: 'Timeout simulado' })
    );
    const rTimeout = await POST(makeRequest(VALID_PAYLOAD));
    expect(rTimeout.status).toBe(200);
    expect((await rTimeout.json()).generatedBy).toBe('HOTM_TEMPLATE_ENGINE');
    expect(mockState.writes).toHaveLength(0);

    // 3. JSON inválido -> fallback
    process.env.GROQ_API_KEY = 'gsk_badjson';
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: 'NOT_JSON {{{' } }],
          usage: { prompt_tokens: 150, completion_tokens: 30, total_tokens: 180 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    expect((await (await POST(makeRequest(VALID_PAYLOAD))).json()).generatedBy).toBe('HOTM_TEMPLATE_ENGINE');

    // 4. avatarScript ausente -> fallback
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify({ keyTakeaways: ['x'], durationMinutes: 10 }) } }],
          usage: { prompt_tokens: 150, completion_tokens: 20, total_tokens: 170 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    expect((await (await POST(makeRequest(VALID_PAYLOAD))).json()).generatedBy).toBe('HOTM_TEMPLATE_ENGINE');

    // 5. avatarScript <= 200 caracteres -> fallback
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify({ avatarScript: 'Texto curto com menos de 200 caracteres.' }) } }],
          usage: { prompt_tokens: 150, completion_tokens: 20, total_tokens: 170 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    expect((await (await POST(makeRequest(VALID_PAYLOAD))).json()).generatedBy).toBe('HOTM_TEMPLATE_ENGINE');

    // 6. 401, 403 e 500 -> NUNCA acionam fallback e são sanitizados
    for (const [err, expectedStatus, expectedCode] of [
      [new AiCoreError({ code: 'AUTHENTICATION_ERROR' }), 401, 'AUTHENTICATION_ERROR'],
      [new AiCoreError({ code: 'AUTHORIZATION_ERROR' }), 403, 'AUTHORIZATION_ERROR'],
      [new Error('Crash gsk_secret_xyz987654\n    at secret_expand.ts:33'), 500, 'INTERNAL_ERROR'],
    ] as const) {
      vi.spyOn(AiCoreGateway, 'execute').mockRejectedValueOnce(err);
      const rErr = await POST(makeRequest(VALID_PAYLOAD));
      expect(rErr.status).toBe(expectedStatus);
      const jErr = await rErr.json();
      expect(jErr.avatarScript).toBeUndefined();
      expect(jErr.code).toBe(expectedCode);
      expect(jErr.error).not.toContain('gsk_secret');
      expect(jErr.error).not.toContain('secret_expand.ts');
    }
  });

  it('Grupos G & H: Integridade financeira (anti-escrita insert/update/upsert/delete/rpc) e retrocompatibilidade do serviço', async () => {
    // 1. Anti-escrita financeira na rota
    process.env.GROQ_API_KEY = 'gsk_expand_fin';
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: VALID_EXPAND_JSON } }],
          usage: { prompt_tokens: 300, completion_tokens: 200, total_tokens: 500 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    await POST(makeRequest(VALID_PAYLOAD));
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

    // 2. Retrocompatibilidade: com options.executeLlm vs sem options
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const injected = vi.fn().mockResolvedValue({ content: VALID_EXPAND_JSON });
    const svc = new AiStudioService({ groqApiKey: '' });

    const withInjected = await svc.expandLessonScript(VALID_PAYLOAD, { executeLlm: injected });
    expect(injected).toHaveBeenCalledTimes(1);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(withInjected.generatedBy).toBe('GROQ_AI');

    process.env.GROQ_API_KEY = 'gsk_expand_legacy';
    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ choices: [{ message: { content: VALID_EXPAND_JSON } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    const legacySvc = new AiStudioService({ groqApiKey: 'gsk_expand_legacy' });
    const withoutInjected = await legacySvc.expandLessonScript(VALID_PAYLOAD);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(withoutInjected.generatedBy).toBe('GROQ_AI');
  });
});
