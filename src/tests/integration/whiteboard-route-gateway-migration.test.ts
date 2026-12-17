import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { POST } from '@/app/api/v1/ai-studio/whiteboard/route';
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

const VALID_STORYBOARD_JSON = JSON.stringify({
  scenes: [
    {
      title: 'Abertura Estratégica',
      narration: 'Bem-vindo à aula prática sobre vendas digitais com Multicaixa Express em Angola.',
      subtitleText: 'Vendas digitais em Angola',
      bullets: ['Definir oferta clara', 'Configurar Multicaixa Express', 'Medir conversão diária'],
      illustration: 'rocket',
      expression: 'happy',
      durationSeconds: 9,
    },
    {
      title: 'Estrutura do Funil',
      narration: 'Estruture o seu funil com página de vendas objetiva, prova social e checkout direto.',
      subtitleText: 'Funil orientado a conversão',
      bullets: ['Headline clara', 'Garantia transparente', 'Checkout em 1 clique'],
      illustration: 'chart',
      expression: 'explaining',
      durationSeconds: 10,
    },
  ],
});

const VALID_PAYLOAD = {
  lessonTitle: 'Aula 1 — Tráfego Pago em Angola',
  script:
    'Nesta aula vamos estruturar campanhas de conversão para produtos digitais com checkout Multicaixa Express.',
  visualStyle: 'COLORFUL_PREMIUM',
  language: 'pt-AO',
};

function makeRequest(body: Record<string, unknown>) {
  return new Request('http://localhost/api/v1/ai-studio/whiteboard', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('Etapa 8.2 / Momento 3 (Lote F) — Quinta Migração: Whiteboard -> AI Core Gateway', () => {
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

  it('1. Gateway & Observabilidade: WHITEBOARD_GENERATION (1 chamada, maxTokens=4500, temp=0.6, jsonMode=true, credits=0) + 1 evento ACTUAL', async () => {
    process.env.GROQ_API_KEY = 'gsk_wb_ok';
    const gwSpy = vi.spyOn(AiCoreGateway, 'execute');
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: VALID_STORYBOARD_JSON } }],
          usage: { prompt_tokens: 900, completion_tokens: 600, total_tokens: 1500 },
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
    expect(json.storyboard.generatedBy).toBe('GROQ_AI');
    expect(json.storyboard.scenes).toHaveLength(2);

    expect(gwSpy).toHaveBeenCalledTimes(1);
    const [gwReq, gwOpts] = gwSpy.mock.calls[0];
    expect((gwReq as Record<string, unknown>).operation).toBe('WHITEBOARD_GENERATION');
    expect((gwReq as Record<string, unknown>).maxTokens).toBe(4500);
    expect((gwReq as Record<string, unknown>).temperature).toBe(0.6);
    expect((gwReq as Record<string, unknown>).jsonMode).toBe(true);
    expect(gwOpts.identity.authSource).toBe('SUPABASE_AUTH');
    expect(gwOpts.identity.userId).toBe('11111111-1111-4111-8111-111111111111');
    expect(gwOpts.creditsConsumed).toBe(0);

    // Observabilidade 8.1: exatamente 1 evento ACTUAL, sem duplicação
    expect(mockState.writes).toHaveLength(1);
    expect(mockState.writes[0].table).toBe('ai_usage_cost_events');
    expect(mockState.writes[0].payload.user_id).toBe('11111111-1111-4111-8111-111111111111');
    expect(mockState.writes[0].payload.product_id).toBe('22222222-2222-4222-8222-222222222222');
    expect(mockState.writes[0].payload.project_id).toBe('33333333-3333-4333-8333-333333333333');
    expect(mockState.writes[0].payload.credits_consumed).toBe(0);
    expect(mockState.writes[0].payload.cost_status).toBe('ACTUAL');
  });

  it('2. Autenticação & RBAC: 401 sem auth/sessão/mismatch; 403 BUYER (sem fornecedor/fallback); 200 ADMIN e SUPER_ADMIN', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    // Sem auth -> 401
    mockState.authUserId = null;
    const rNoAuth = await POST(makeRequest(VALID_PAYLOAD));
    expect(rNoAuth.status).toBe(401);
    expect((await rNoAuth.json()).storyboard).toBeUndefined();

    // Sessão inexistente -> 401
    mockState.authUserId = '11111111-1111-4111-8111-111111111111';
    mockState.session = null;
    const rNoSess = await POST(makeRequest(VALID_PAYLOAD));
    expect(rNoSess.status).toBe(401);

    // Mismatch -> 401
    mockState.session = { id: '99999999-9999-4999-8999-999999999999', roles: ['CREATOR'] };
    const rMismatch = await POST(makeRequest(VALID_PAYLOAD));
    expect(rMismatch.status).toBe(401);

    // BUYER -> 403 AUTHORIZATION_ERROR sem chamar fornecedor nem acionar fallback
    mockState.session = { id: '11111111-1111-4111-8111-111111111111', roles: ['BUYER'] };
    const rBuyer = await POST(makeRequest(VALID_PAYLOAD));
    expect(rBuyer.status).toBe(403);
    const jBuyer = await rBuyer.json();
    expect(jBuyer.code).toBe('AUTHORIZATION_ERROR');
    expect(jBuyer.storyboard).toBeUndefined();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(mockState.writes).toHaveLength(0);

    // ADMIN e SUPER_ADMIN -> 200
    process.env.GROQ_API_KEY = 'gsk_wb_admin';
    for (const role of ['ADMIN', 'SUPER_ADMIN'] as const) {
      mockState.session = { id: '11111111-1111-4111-8111-111111111111', roles: [role] };
      fetchSpy.mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: VALID_STORYBOARD_JSON } }],
            usage: { prompt_tokens: 300, completion_tokens: 200, total_tokens: 500 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );
      const rOk = await POST(makeRequest(VALID_PAYLOAD));
      expect(rOk.status).toBe(200);
      expect((await rOk.json()).storyboard.generatedBy).toBe('GROQ_AI');
    }
  });

  it('3. Validação: UUID inválido, payload inválido e JSON HTTP malformado retornam 400 sem detalhes Zod; string vazia normaliza para null', async () => {
    const gwSpy = vi.spyOn(AiCoreGateway, 'execute');

    // JSON HTTP malformado -> 400 (não 500)
    const badJsonReq = new Request('http://localhost/api/v1/ai-studio/whiteboard', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid_json',
    });
    const rBadJson = await POST(badJsonReq);
    expect(rBadJson.status).toBe(400);
    const jBadJson = await rBadJson.json();
    expect(jBadJson.error).toBe('Corpo JSON inválido para gerar Whiteboard');
    expect(jBadJson.storyboard).toBeUndefined();

    // Payload inválido -> 400 sem details Zod
    const rBadBody = await POST(makeRequest({ lessonTitle: 'A', script: 'curto' }));
    expect(rBadBody.status).toBe(400);
    const jBadBody = await rBadBody.json();
    expect(jBadBody.details).toBeUndefined();
    expect(jBadBody.storyboard).toBeUndefined();

    // UUID inválido -> 400 sem chamar Gateway
    const rBadUuid = await POST(makeRequest({ ...VALID_PAYLOAD, productId: 'not-a-uuid' }));
    expect(rBadUuid.status).toBe(400);
    expect(gwSpy).not.toHaveBeenCalled();

    // String vazia em productId/projectId -> normalizada para null e aceite
    process.env.GROQ_API_KEY = 'gsk_wb_empty_uuid';
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: VALID_STORYBOARD_JSON } }],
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

  it('4. Fallback WHITEBOARD_TEMPLATE_ENGINE em PROVIDER_UNAVAILABLE, PROVIDER_TIMEOUT, JSON inválido e scenes vazio; erro interno devolve 500 sanitizado sem fallback', async () => {
    // 1. PROVIDER_UNAVAILABLE -> 200 fallback, 0 eventos fictícios
    process.env.GROQ_API_KEY = 'gsk_invalid';
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENROUTER_API_KEY;
    delete process.env.OPENAI_API_KEY;
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('Unauthorized', { status: 401 }));

    const rUnav = await POST(makeRequest(VALID_PAYLOAD));
    expect(rUnav.status).toBe(200);
    const jUnav = await rUnav.json();
    expect(jUnav.storyboard.generatedBy).toBe('WHITEBOARD_TEMPLATE_ENGINE');
    expect(jUnav.storyboard.scenes).toHaveLength(4);
    expect(mockState.writes).toHaveLength(0);

    // 2. PROVIDER_TIMEOUT -> 200 fallback, 0 eventos fictícios
    vi.spyOn(AiCoreGateway, 'execute').mockRejectedValueOnce(
      new AiCoreError({ code: 'PROVIDER_TIMEOUT', internalDiagnostics: 'Timeout simulado' })
    );
    const rTimeout = await POST(makeRequest(VALID_PAYLOAD));
    expect(rTimeout.status).toBe(200);
    expect((await rTimeout.json()).storyboard.generatedBy).toBe('WHITEBOARD_TEMPLATE_ENGINE');
    expect(mockState.writes).toHaveLength(0);

    // 3. JSON LLM inválido -> fallback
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
    const rBad = await POST(makeRequest(VALID_PAYLOAD));
    expect(rBad.status).toBe(200);
    expect((await rBad.json()).storyboard.generatedBy).toBe('WHITEBOARD_TEMPLATE_ENGINE');

    // 4. Cenas vazias -> fallback
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify({ scenes: [] }) } }],
          usage: { prompt_tokens: 150, completion_tokens: 20, total_tokens: 170 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    const rEmptyScenes = await POST(makeRequest(VALID_PAYLOAD));
    expect(rEmptyScenes.status).toBe(200);
    expect((await rEmptyScenes.json()).storyboard.generatedBy).toBe('WHITEBOARD_TEMPLATE_ENGINE');

    // 5. Erro inesperado com segredo e stack -> 500 sanitizado sem fallback
    vi.spyOn(AiCoreGateway, 'execute').mockRejectedValueOnce(
      new Error('Fatal gsk_secret_1234567890\n    at internal_file.ts:88')
    );
    const rErr = await POST(makeRequest(VALID_PAYLOAD));
    expect(rErr.status).toBe(500);
    const jErr = await rErr.json();
    expect(jErr.storyboard).toBeUndefined();
    expect(jErr.code).toBe('INTERNAL_ERROR');
    expect(jErr.error).not.toContain('gsk_secret');
    expect(jErr.error).not.toContain('internal_file.ts');
  });

  it('5. Retrocompatibilidade do WhiteboardService.generateStoryboard: sem executeLlm usa callGroqChatWithFailover; com executeLlm usa função injetada', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const injected = vi.fn().mockResolvedValue({ content: VALID_STORYBOARD_JSON });

    const withInjected = await WhiteboardService.generateStoryboard({
      ...VALID_PAYLOAD,
      executeLlm: injected,
    });
    expect(injected).toHaveBeenCalledTimes(1);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(withInjected.generatedBy).toBe('GROQ_AI');

    // Sem executeLlm -> mantém callGroqChatWithFailover (retrocompatível)
    process.env.GROQ_API_KEY = 'gsk_wb_legacy';
    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ choices: [{ message: { content: VALID_STORYBOARD_JSON } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    const withoutInjected = await WhiteboardService.generateStoryboard(VALID_PAYLOAD);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(withoutInjected.generatedBy).toBe('GROQ_AI');
  });

  it('6. Integridade financeira: 0 escritas em Ledger/créditos/wallets e pacotes comerciais inalterados', async () => {
    process.env.GROQ_API_KEY = 'gsk_wb_fin';
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: VALID_STORYBOARD_JSON } }],
          usage: { prompt_tokens: 400, completion_tokens: 200, total_tokens: 600 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    await POST(makeRequest(VALID_PAYLOAD));

    expect(
      mockState.writes.filter((w) =>
        /ledger|credit_wallets|credit_transactions|orders|payments|offers|prices|withdrawals|refunds/i.test(
          w.table
        )
      )
    ).toHaveLength(0);
    expect(AI_PLANS.find((p) => p.id === 'PRO')?.priceAoa).toBe(9900);
    expect(AI_PLANS.find((p) => p.id === 'STUDIO')?.priceAoa).toBe(24900);
    expect(AI_OPERATION_COSTS.EBOOK_CHAPTER).toBe(5);
    expect(AI_OPERATION_COSTS.AUTO_PREPARE).toBe(15);
  });

  it('7. Reforço LF-01/LF-02/LF-03: getUser() efetivamente chamado, module/messages/roles corretos e 0 chamadas ao Gateway em falhas de auth/mismatch/validação', async () => {
    const gwSpy = vi.spyOn(AiCoreGateway, 'execute');

    // Auth falhou -> getUser chamado, Gateway 0x
    mockState.authUserId = null;
    expect((await POST(makeRequest(VALID_PAYLOAD))).status).toBe(401);
    expect(mockState.getUserCalls).toBe(1);

    // Sessão ausente -> Gateway 0x
    mockState.authUserId = '11111111-1111-4111-8111-111111111111';
    mockState.session = null;
    expect((await POST(makeRequest(VALID_PAYLOAD))).status).toBe(401);

    // Mismatch -> Gateway 0x
    mockState.session = { id: '99999999-9999-4999-8999-999999999999', roles: ['CREATOR'] };
    expect((await POST(makeRequest(VALID_PAYLOAD))).status).toBe(401);

    // Payload incompleto (sem script) -> 400, Gateway 0x
    mockState.session = { id: '11111111-1111-4111-8111-111111111111', roles: ['CREATOR'] };
    expect((await POST(makeRequest({ lessonTitle: 'Aula sem roteiro' }))).status).toBe(400);
    expect(gwSpy).not.toHaveBeenCalled();

    // Sucesso: verifica module, messages, roles e productId/projectId=null com campos opcionais ausentes
    process.env.GROQ_API_KEY = 'gsk_wb_lf02';
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: VALID_STORYBOARD_JSON } }],
          usage: { prompt_tokens: 350, completion_tokens: 250, total_tokens: 600 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    const rOk = await POST(
      makeRequest({
        lessonTitle: VALID_PAYLOAD.lessonTitle,
        script: VALID_PAYLOAD.script,
        productId: null,
        projectId: null,
      })
    );
    expect(rOk.status).toBe(200);
    expect(gwSpy).toHaveBeenCalledTimes(1);
    const [req, opts] = gwSpy.mock.calls[0];
    const reqObj = req as Record<string, unknown>;
    expect(reqObj.module).toBe('whiteboard-studio');
    expect(reqObj.operation).toBe('WHITEBOARD_GENERATION');
    expect(reqObj.productId).toBeNull();
    expect(reqObj.projectId).toBeNull();
    const msgs = reqObj.messages as Array<{ role: string; content: string }>;
    expect(msgs).toHaveLength(2);
    expect(msgs[0].role).toBe('system');
    expect(msgs[1].role).toBe('user');
    expect(msgs[1].content).toContain(VALID_PAYLOAD.lessonTitle);
    expect(msgs[1].content).toContain(VALID_PAYLOAD.script);
    expect(opts.identity.roles).toEqual(['CREATOR']);
  });

  it('8. Reforço LF-04: BUYER rejeitado pelo AiPolicyEngine dentro do Gateway (403, 0 fetch ao fornecedor, 0 fallback, 0 eventos)', async () => {
    const gwSpy = vi.spyOn(AiCoreGateway, 'execute');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    mockState.session = { id: '11111111-1111-4111-8111-111111111111', roles: ['BUYER'] };

    const res = await POST(makeRequest(VALID_PAYLOAD));
    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.code).toBe('AUTHORIZATION_ERROR');
    expect(json.storyboard).toBeUndefined();
    // Nota arquitetural: RBAC de WHITEBOARD_GENERATION é avaliado dentro do AiCoreGateway.execute() via AiPolicyEngine,
    // bloqueando antes da chamada ao fornecedor (fetch=0) e sem fallback nem eventos.
    expect(gwSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(mockState.writes).toHaveLength(0);
  });

  it('9. Reforço LF-06: nenhum dos 5 erros não recuperáveis aciona fallback; JSON com cena estruturalmente malformada (title numérico) demonstra captura em fallback no serviço', async () => {
    const nonRecoverableCases: Array<{
      code: 'AUTHENTICATION_ERROR' | 'AUTHORIZATION_ERROR' | 'VALIDATION_ERROR' | 'POLICY_VIOLATION' | 'INTERNAL_ERROR';
      expectedStatus: number;
    }> = [
      { code: 'AUTHENTICATION_ERROR', expectedStatus: 401 },
      { code: 'AUTHORIZATION_ERROR', expectedStatus: 403 },
      { code: 'VALIDATION_ERROR', expectedStatus: 400 },
      { code: 'POLICY_VIOLATION', expectedStatus: 400 },
      { code: 'INTERNAL_ERROR', expectedStatus: 500 },
    ];

    for (const c of nonRecoverableCases) {
      vi.spyOn(AiCoreGateway, 'execute').mockRejectedValueOnce(
        new AiCoreError({ code: c.code, internalDiagnostics: `Erro simulado ${c.code}` })
      );
      const res = await POST(makeRequest(VALID_PAYLOAD));
      expect(res.status).toBe(c.expectedStatus);
      const json = await res.json();
      expect(json.code).toBe(c.code);
      expect(json.storyboard).toBeUndefined();
    }

    // Caso estruturalmente malformado: JSON válido mas `title` é número (provoca TypeError em `.slice(0, 60)`).
    // Confirma comportamento real atual de whiteboard-service.ts:353 (capturado no try/catch local -> fallback WHITEBOARD_TEMPLATE_ENGINE).
    process.env.GROQ_API_KEY = 'gsk_wb_malformed_scene';
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify({ scenes: [{ title: 12345, narration: 999 }] }) } }],
          usage: { prompt_tokens: 180, completion_tokens: 40, total_tokens: 220 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    const rMalformedScene = await POST(makeRequest(VALID_PAYLOAD));
    expect(rMalformedScene.status).toBe(200);
    expect((await rMalformedScene.json()).storyboard.generatedBy).toBe('WHITEBOARD_TEMPLATE_ENGINE');
  });

  it('10. Reforço LF-08: 0 operações insert/update/delete/upsert/rpc em tabelas ou funções financeiras', async () => {
    process.env.GROQ_API_KEY = 'gsk_wb_fin_strict';
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: VALID_STORYBOARD_JSON } }],
          usage: { prompt_tokens: 300, completion_tokens: 150, total_tokens: 450 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const res = await POST(makeRequest(VALID_PAYLOAD));
    expect(res.status).toBe(200);

    // Apenas 1 insert em ai_usage_cost_events; zero update/delete/upsert/rpc e zero ops financeiras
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
  });

  it('11. Reforço LF-03 (Anti-spoofing): payload HTTP não consegue manipular userId nem roles da identidade confiável', async () => {
    // 1. CREATOR tenta forjar userId e roles=['SUPER_ADMIN'] no body -> Gateway recebe identidade real da sessão
    process.env.GROQ_API_KEY = 'gsk_wb_spoof_check';
    const gwSpy = vi.spyOn(AiCoreGateway, 'execute');
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: VALID_STORYBOARD_JSON } }],
          usage: { prompt_tokens: 250, completion_tokens: 150, total_tokens: 400 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const rCreator = await POST(
      makeRequest({
        ...VALID_PAYLOAD,
        userId: '99999999-9999-4999-8999-999999999999',
        roles: ['SUPER_ADMIN'],
      })
    );
    expect(rCreator.status).toBe(200);
    expect(gwSpy).toHaveBeenCalledTimes(1);
    const [, gwOpts] = gwSpy.mock.calls[0];
    expect(gwOpts.identity.userId).toBe('11111111-1111-4111-8111-111111111111');
    expect(gwOpts.identity.roles).toEqual(['CREATOR']);
    expect(gwOpts.identity.authSource).toBe('SUPABASE_AUTH');

    // 2. BUYER tenta escalar privilégio enviando roles=['ADMIN','SUPER_ADMIN'] no body -> continua 403 sem fetch/fallback/eventos
    mockState.writes = [];
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    mockState.session = { id: '11111111-1111-4111-8111-111111111111', roles: ['BUYER'] };

    const rBuyerSpoof = await POST(
      makeRequest({
        ...VALID_PAYLOAD,
        roles: ['ADMIN', 'SUPER_ADMIN'],
      })
    );
    expect(rBuyerSpoof.status).toBe(403);
    const jBuyerSpoof = await rBuyerSpoof.json();
    expect(jBuyerSpoof.code).toBe('AUTHORIZATION_ERROR');
    expect(jBuyerSpoof.storyboard).toBeUndefined();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(mockState.writes).toHaveLength(0);
  });

  it('12. Reforço LF-06: resposta JSON com estrutura inesperada (sem campo scenes) aciona fallback WHITEBOARD_TEMPLATE_ENGINE', async () => {
    process.env.GROQ_API_KEY = 'gsk_wb_unexpected_shape';
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify({ unexpected: true, items: ['a', 'b'] }) } }],
          usage: { prompt_tokens: 180, completion_tokens: 30, total_tokens: 210 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const res = await POST(makeRequest(VALID_PAYLOAD));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.storyboard.generatedBy).toBe('WHITEBOARD_TEMPLATE_ENGINE');
    expect(json.storyboard.scenes).toHaveLength(4);
  });
});
