import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { POST } from '@/app/api/v1/ai-studio/marketing-360/route';
import { WhiteboardService } from '@/modules/ai-studio/whiteboard-service';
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

const VALID_KIT_JSON = JSON.stringify({
  salesPageHeadline: 'Domine Tráfego Pago em Angola com Multicaixa Express',
  salesPageSubheadline: 'O método completo para vender todos os dias sem desperdiçar orçamento',
  salesPageBullets: ['Campanhas Meta Ads', 'Checkout Multicaixa Express', 'Script WhatsApp'],
  adScripts: [
    { platform: 'Instagram Reels', hook: 'Pare de queimar dinheiro', body: 'Use este funil', cta: 'Compre agora' },
    { platform: 'TikTok', hook: '3 erros em anúncios', body: 'Evite segmentação errada', cta: 'Saiba mais' },
  ],
  whatsappSequence: [
    { stage: '1. Abordagem', message: 'Olá, viu o nosso curso?' },
    { stage: '2. Objeção', message: 'Pode pagar por Multicaixa Express.' },
    { stage: '3. Fechamento', message: 'Últimas vagas com bónus.' },
  ],
  certificationExam: [
    { question: 'Qual o primeiro passo?', options: ['A', 'B', 'C', 'D'], correctIndex: 0 },
  ],
});

const VALID_PAYLOAD = {
  title: 'Guia Mestre de Vendas Digitais',
  topic: 'Tráfego Pago em Angola',
  targetAudience: 'Empreendedores angolanos',
  marketPreset: 'ANGOLA_AOA',
  language: 'pt-AO',
};

function makeRequest(body: Record<string, unknown>) {
  return new Request('http://localhost/api/v1/ai-studio/marketing-360', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('Etapa 8.2 / Momento 3 (Lote G) — Sexta Migração: Marketing 360 -> AI Core Gateway', () => {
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

  it('Grupo A & F: Gateway exclusivo (MARKETING_360, 1 chamada, clamping efetivo 4500 -> 4096) + 1 evento ACTUAL com credits_consumed=0', async () => {
    process.env.GROQ_API_KEY = 'gsk_m360_ok';
    const gwSpy = vi.spyOn(AiCoreGateway, 'execute');
    let capturedProviderPayload: Record<string, unknown> | null = null;

    vi.spyOn(globalThis, 'fetch').mockImplementationOnce(async (_url, init) => {
      capturedProviderPayload = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: VALID_KIT_JSON } }],
          usage: { prompt_tokens: 700, completion_tokens: 500, total_tokens: 1200 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });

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
    expect(json.kit.generatedBy).toBe('GROQ_AI');
    expect(json.kit.adScripts).toHaveLength(2);

    // Gateway chamado exatamente 1x com parâmetros funcionais preservados
    expect(gwSpy).toHaveBeenCalledTimes(1);
    const [gwReq, gwOpts] = gwSpy.mock.calls[0];
    const reqObj = gwReq as Record<string, unknown>;
    expect(reqObj.module).toBe('marketing-360');
    expect(reqObj.operation).toBe('MARKETING_360');
    expect(reqObj.temperature).toBe(0.65);
    expect(reqObj.maxTokens).toBe(4500);
    expect(reqObj.jsonMode).toBe(true);
    expect(gwOpts.identity.authSource).toBe('SUPABASE_AUTH');
    expect(gwOpts.identity.userId).toBe('11111111-1111-4111-8111-111111111111');
    expect(gwOpts.creditsConsumed).toBe(0);

    // Prova explícita de clamping obrigatório: pedido 4500 -> limite efetivo enviado ao fornecedor <= 4096
    expect(capturedProviderPayload).not.toBeNull();
    expect(capturedProviderPayload!.max_tokens).toBe(4096);

    // Observabilidade 8.1: 1 único evento ACTUAL sem duplicação
    expect(mockState.writes).toHaveLength(1);
    expect(mockState.writes[0].table).toBe('ai_usage_cost_events');
    expect(mockState.writes[0].payload.user_id).toBe('11111111-1111-4111-8111-111111111111');
    expect(mockState.writes[0].payload.product_id).toBe('22222222-2222-4222-8222-222222222222');
    expect(mockState.writes[0].payload.project_id).toBe('33333333-3333-4333-8333-333333333333');
    expect(mockState.writes[0].payload.credits_consumed).toBe(0);
    expect(mockState.writes[0].payload.cost_status).toBe('ACTUAL');
  });

  it('Grupo B: Autenticação cruzada (401 sem auth, sem sessão, mismatch) e anti-spoofing de payload HTTP', async () => {
    const gwSpy = vi.spyOn(AiCoreGateway, 'execute');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    // Sem utilizador autenticado -> 401
    mockState.authUserId = null;
    expect((await POST(makeRequest(VALID_PAYLOAD))).status).toBe(401);
    expect(mockState.getUserCalls).toBe(1);

    // Sem sessão -> 401
    mockState.authUserId = '11111111-1111-4111-8111-111111111111';
    mockState.session = null;
    expect((await POST(makeRequest(VALID_PAYLOAD))).status).toBe(401);

    // Divergência session.id !== authenticatedUserId -> 401
    mockState.session = { id: '99999999-9999-4999-8999-999999999999', roles: ['CREATOR'] };
    expect((await POST(makeRequest(VALID_PAYLOAD))).status).toBe(401);
    expect(gwSpy).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(mockState.writes).toHaveLength(0);

    // Anti-spoofing: CREATOR envia userId e roles=['SUPER_ADMIN'] no payload -> Gateway recebe identidade real
    mockState.session = { id: '11111111-1111-4111-8111-111111111111', roles: ['CREATOR'] };
    process.env.GROQ_API_KEY = 'gsk_m360_spoof';
    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: VALID_KIT_JSON } }],
          usage: { prompt_tokens: 200, completion_tokens: 150, total_tokens: 350 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    const rSpoof = await POST(
      makeRequest({
        ...VALID_PAYLOAD,
        userId: '88888888-8888-4888-8888-888888888888',
        roles: ['SUPER_ADMIN'],
      })
    );
    expect(rSpoof.status).toBe(200);
    const [, gwOpts] = gwSpy.mock.calls[0];
    expect(gwOpts.identity.userId).toBe('11111111-1111-4111-8111-111111111111');
    expect(gwOpts.identity.roles).toEqual(['CREATOR']);
  });

  it('Grupo C: RBAC (CREATOR/ADMIN/SUPER_ADMIN -> 200; BUYER/AFFILIATE -> 403 sem fornecedor, sem fallback e sem eventos)', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    for (const deniedRole of ['BUYER', 'AFFILIATE'] as const) {
      mockState.session = { id: '11111111-1111-4111-8111-111111111111', roles: [deniedRole] };
      const r403 = await POST(makeRequest({ ...VALID_PAYLOAD, roles: ['ADMIN'] }));
      expect(r403.status).toBe(403);
      const j403 = await r403.json();
      expect(j403.code).toBe('AUTHORIZATION_ERROR');
      expect(j403.kit).toBeUndefined();
    }
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(mockState.writes).toHaveLength(0);

    process.env.GROQ_API_KEY = 'gsk_m360_roles';
    for (const allowedRole of ['CREATOR', 'ADMIN', 'SUPER_ADMIN'] as const) {
      mockState.session = { id: '11111111-1111-4111-8111-111111111111', roles: [allowedRole] };
      fetchSpy.mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: VALID_KIT_JSON } }],
            usage: { prompt_tokens: 250, completion_tokens: 150, total_tokens: 400 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );
      const rOk = await POST(makeRequest(VALID_PAYLOAD));
      expect(rOk.status).toBe(200);
      expect((await rOk.json()).kit.generatedBy).toBe('GROQ_AI');
    }
  });

  it('Grupo D: Validação HTTP (JSON malformado -> 400, payload inválido -> 400 sem details, UUID inválido -> 400, "" -> null)', async () => {
    const gwSpy = vi.spyOn(AiCoreGateway, 'execute');

    // JSON HTTP malformado -> 400 (nunca 500)
    const badJsonReq = new Request('http://localhost/api/v1/ai-studio/marketing-360', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{malformed',
    });
    const rBadJson = await POST(badJsonReq);
    expect(rBadJson.status).toBe(400);
    const jBadJson = await rBadJson.json();
    expect(jBadJson.error).toBe('Corpo JSON inválido para gerar Kit 360°');
    expect(jBadJson.kit).toBeUndefined();

    // Payload inválido -> 400 sem detalhes Zod
    const rBadBody = await POST(makeRequest({ title: 'A', topic: 'B' }));
    expect(rBadBody.status).toBe(400);
    const jBadBody = await rBadBody.json();
    expect(jBadBody.details).toBeUndefined();

    // UUID inválido -> 400
    const rBadUuid = await POST(makeRequest({ ...VALID_PAYLOAD, productId: 'invalid-uuid' }));
    expect(rBadUuid.status).toBe(400);
    expect(gwSpy).not.toHaveBeenCalled();
    expect(mockState.writes).toHaveLength(0);

    // String vazia "" normalizada para null
    process.env.GROQ_API_KEY = 'gsk_m360_empty_uuid';
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: VALID_KIT_JSON } }],
          usage: { prompt_tokens: 200, completion_tokens: 100, total_tokens: 300 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    const rEmpty = await POST(makeRequest({ ...VALID_PAYLOAD, productId: '', projectId: '' }));
    expect(rEmpty.status).toBe(200);
    expect(mockState.writes[0].payload.product_id).toBeNull();
    expect(mockState.writes[0].payload.project_id).toBeNull();
  });

  it('Grupo E: Fallback apenas em PROVIDER_UNAVAILABLE, PROVIDER_TIMEOUT, JSON inválido/incompleto; erros de segurança e internos NUNCA acionam fallback', async () => {
    // 1. PROVIDER_UNAVAILABLE -> fallback sem eventos fictícios
    process.env.GROQ_API_KEY = 'gsk_invalid';
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENROUTER_API_KEY;
    delete process.env.OPENAI_API_KEY;
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('Unauthorized', { status: 401 }));

    const rUnav = await POST(makeRequest(VALID_PAYLOAD));
    expect(rUnav.status).toBe(200);
    const jUnav = await rUnav.json();
    expect(jUnav.kit.generatedBy).toBe('MARKETING_TEMPLATE_ENGINE');
    expect(mockState.writes).toHaveLength(0);

    // 2. PROVIDER_TIMEOUT -> fallback sem eventos fictícios
    vi.spyOn(AiCoreGateway, 'execute').mockRejectedValueOnce(
      new AiCoreError({ code: 'PROVIDER_TIMEOUT', internalDiagnostics: 'Timeout simulado' })
    );
    const rTimeout = await POST(makeRequest(VALID_PAYLOAD));
    expect(rTimeout.status).toBe(200);
    expect((await rTimeout.json()).kit.generatedBy).toBe('MARKETING_TEMPLATE_ENGINE');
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
    expect((await (await POST(makeRequest(VALID_PAYLOAD))).json()).kit.generatedBy).toBe(
      'MARKETING_TEMPLATE_ENGINE'
    );

    // 4. JSON incompleto (sem salesPageHeadline/adScripts) -> fallback
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify({ salesPageHeadline: '' }) } }],
          usage: { prompt_tokens: 150, completion_tokens: 20, total_tokens: 170 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    expect((await (await POST(makeRequest(VALID_PAYLOAD))).json()).kit.generatedBy).toBe(
      'MARKETING_TEMPLATE_ENGINE'
    );

    // 5. AUTHENTICATION_ERROR, AUTHORIZATION_ERROR e erro inesperado com segredo -> SEM fallback e sanitizado
    for (const [err, expectedStatus, expectedCode] of [
      [new AiCoreError({ code: 'AUTHENTICATION_ERROR' }), 401, 'AUTHENTICATION_ERROR'],
      [new AiCoreError({ code: 'AUTHORIZATION_ERROR' }), 403, 'AUTHORIZATION_ERROR'],
      [new Error('Crash gsk_secret_abc123456\n    at secret_file.ts:77'), 500, 'INTERNAL_ERROR'],
    ] as const) {
      vi.spyOn(AiCoreGateway, 'execute').mockRejectedValueOnce(err);
      const rErr = await POST(makeRequest(VALID_PAYLOAD));
      expect(rErr.status).toBe(expectedStatus);
      const jErr = await rErr.json();
      expect(jErr.kit).toBeUndefined();
      expect(jErr.code).toBe(expectedCode);
      expect(jErr.error).not.toContain('gsk_secret');
      expect(jErr.error).not.toContain('secret_file.ts');
    }
  });

  it('Grupo F & G: Integridade financeira (anti-escrita insert/update/upsert/delete/rpc) e retrocompatibilidade do serviço', async () => {
    // 1. Anti-escrita financeira na rota
    process.env.GROQ_API_KEY = 'gsk_m360_fin';
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: VALID_KIT_JSON } }],
          usage: { prompt_tokens: 300, completion_tokens: 200, total_tokens: 500 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    const res = await POST(makeRequest(VALID_PAYLOAD));
    expect(res.status).toBe(200);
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

    // 2. Retrocompatibilidade: com executeLlm vs sem executeLlm
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const injected = vi.fn().mockResolvedValue({ content: VALID_KIT_JSON });
    const withInjected = await WhiteboardService.generateMarketing360Kit({
      ...VALID_PAYLOAD,
      executeLlm: injected,
    });
    expect(injected).toHaveBeenCalledTimes(1);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(withInjected.generatedBy).toBe('GROQ_AI');

    process.env.GROQ_API_KEY = 'gsk_m360_legacy';
    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ choices: [{ message: { content: VALID_KIT_JSON } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    const withoutInjected = await WhiteboardService.generateMarketing360Kit(VALID_PAYLOAD);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(withoutInjected.generatedBy).toBe('GROQ_AI');
  });
});
