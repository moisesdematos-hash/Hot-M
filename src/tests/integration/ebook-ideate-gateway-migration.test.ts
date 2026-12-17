import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { POST } from '@/app/api/v1/ai-studio/ebook/ideate/route';
import { AiCoreError, AiCoreGateway } from '@/modules/ai-core';
import { resetAiTelemetry } from '@/core/ai/groq-client';
import { AI_PLANS, AI_OPERATION_COSTS } from '@/modules/ai-studio/ai-credits-service';

const mockState = vi.hoisted(() => ({
  authUserId: '11111111-1111-4111-8111-111111111111' as string | null,
  session: {
    id: '11111111-1111-4111-8111-111111111111',
    roles: ['CREATOR'],
  } as { id: string; roles: string[] } | null,
  writes: [] as Array<{ table: string; op: string; payload: Record<string, unknown> }>,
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
      getUser: async () => ({
        data: { user: mockState.authUserId ? { id: mockState.authUserId } : null },
        error: null,
      }),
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
          pendingInsert = inserted;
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

const VALID_AI_JSON = JSON.stringify({
  titles: [
    { title: 'Finanças em Angola 2026', subtitle: 'Guia prático', angle: 'Autoridade' },
    { title: 'Domine o Kwanza', subtitle: 'Método passo a passo', angle: 'Prático' },
    { title: 'Manual do Investidor', subtitle: 'BODIVA e Títulos', angle: 'Executivo' },
  ],
  refinedObjective: 'Capacitar leitores em gestão financeira pessoal em Angola.',
  refinedAudience: 'Profissionais e empreendedores em Angola',
  suggestedChapters: [
    { title: 'Cap 1: Diagnóstico', focus: 'Orçamento familiar', recommendedVisual: 'table' },
    { title: 'Cap 2: Reserva', focus: 'Fundo de emergência', recommendedVisual: 'chart' },
    { title: 'Cap 3: BODIVA', focus: 'Obrigações do Tesouro', recommendedVisual: 'diagram' },
  ],
});

function makeRequest(body: Record<string, unknown>) {
  return new Request('http://localhost/api/v1/ai-studio/ebook/ideate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('Etapa 8.2 / Momento 3 (Lote C) — Segunda Migração: eBook Ideate -> AI Core Gateway', () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    mockState.authUserId = '11111111-1111-4111-8111-111111111111';
    mockState.session = { id: '11111111-1111-4111-8111-111111111111', roles: ['CREATOR'] };
    mockState.writes = [];
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetAiTelemetry();
    process.env = { ...origEnv };
  });

  it('A. sucesso via AiCoreGateway (EBOOK_IDEATION, jsonMode=true, maxTokens=1600) preserva contrato HTTP e emite 1 único evento 8.1', async () => {
    process.env.GROQ_API_KEY = 'gsk_ideate_ok';
    const gwSpy = vi.spyOn(AiCoreGateway, 'execute');
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: VALID_AI_JSON } }],
          usage: { prompt_tokens: 800, completion_tokens: 400, total_tokens: 1200 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const res = await POST(
      makeRequest({
        topic: 'Finanças Pessoais em Angola',
        targetAudience: 'Jovens profissionais',
        tone: 'Didático',
        language: 'pt-AO',
        chaptersCount: 6,
        productId: '22222222-2222-4222-8222-222222222222',
        projectId: '33333333-3333-4333-8333-333333333333',
      })
    );

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.ideation.generatedBy).toBe('AI');
    expect(json.ideation.titles).toHaveLength(3);
    expect(json.ideation.suggestedChapters).toHaveLength(3);
    expect(json.ideation.recommendedThemeId).toBeTruthy();

    expect(gwSpy).toHaveBeenCalledTimes(1);
    const [gwReq] = gwSpy.mock.calls[0];
    expect((gwReq as Record<string, unknown>).operation).toBe('EBOOK_IDEATION');
    expect((gwReq as Record<string, unknown>).jsonMode).toBe(true);
    expect((gwReq as Record<string, unknown>).maxTokens).toBe(1600);

    // Observabilidade 8.1: exatamente 1 evento real, sem duplicação
    expect(mockState.writes).toHaveLength(1);
    expect(mockState.writes[0].table).toBe('ai_usage_cost_events');
    expect(mockState.writes[0].payload.user_id).toBe('11111111-1111-4111-8111-111111111111');
    expect(mockState.writes[0].payload.product_id).toBe('22222222-2222-4222-8222-222222222222');
    expect(mockState.writes[0].payload.project_id).toBe('33333333-3333-4333-8333-333333333333');
    expect(mockState.writes[0].payload.cost_status).toBe('ACTUAL');
  });

  it('B. autenticação e RBAC: 401 sem auth, 401 se session!=auth.getUser, 403 para BUYER (sem fallback), 200 para ADMIN', async () => {
    // 1. Não autenticado -> 401 (sem fallback)
    mockState.authUserId = null;
    const r401 = await POST(makeRequest({ topic: 'Marketing Digital' }));
    expect(r401.status).toBe(401);
    expect((await r401.json()).ideation).toBeUndefined();

    // 2. Divergência session.id vs auth.getUser().id -> 401 (sem fallback)
    mockState.authUserId = '11111111-1111-4111-8111-111111111111';
    mockState.session = { id: '99999999-9999-4999-8999-999999999999', roles: ['CREATOR'] };
    const rMismatch = await POST(makeRequest({ topic: 'Marketing Digital' }));
    expect(rMismatch.status).toBe(401);

    // 3. BUYER -> 403 AUTHORIZATION_ERROR (NUNCA cai em fallback heurístico)
    mockState.session = { id: '11111111-1111-4111-8111-111111111111', roles: ['BUYER'] };
    const rBuyer = await POST(makeRequest({ topic: 'Marketing Digital' }));
    expect(rBuyer.status).toBe(403);
    const buyerJson = await rBuyer.json();
    expect(buyerJson.code).toBe('AUTHORIZATION_ERROR');
    expect(buyerJson.ideation).toBeUndefined();
    expect(mockState.writes).toHaveLength(0);

    // 4. ADMIN -> autorizado (200)
    process.env.GROQ_API_KEY = 'gsk_admin_ok';
    mockState.session = { id: '11111111-1111-4111-8111-111111111111', roles: ['ADMIN'] };
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: VALID_AI_JSON } }],
          usage: { prompt_tokens: 300, completion_tokens: 150, total_tokens: 450 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    const rAdmin = await POST(makeRequest({ topic: 'Gestão Empresarial' }));
    expect(rAdmin.status).toBe(200);
    expect((await rAdmin.json()).ideation.generatedBy).toBe('AI');
  });

  it('C. validação Zod: pedido inválido retorna 400 sem fallback e sem expor detalhes internos Zod', async () => {
    const spy = vi.spyOn(AiCoreGateway, 'execute');
    const res = await POST(makeRequest({ topic: 'ab' }));
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toBe('Dados inválidos para ideação editorial');
    expect(json.details).toBeUndefined();
    expect(json.ideation).toBeUndefined();
    expect(spy).not.toHaveBeenCalled();
  });

  it('D1. fallback heurístico acionado em PROVIDER_UNAVAILABLE e PROVIDER_TIMEOUT sem gerar custos fictícios', async () => {
    // 1. PROVIDER_UNAVAILABLE
    process.env.GROQ_API_KEY = 'gsk_fail';
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENROUTER_API_KEY;
    delete process.env.OPENAI_API_KEY;
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('Unauthorized', { status: 401 }));

    const rUnav = await POST(makeRequest({ topic: 'Vendas B2B', chaptersCount: 5 }));
    expect(rUnav.status).toBe(200);
    const jUnav = await rUnav.json();
    expect(jUnav.success).toBe(true);
    expect(jUnav.ideation.generatedBy).toBe('HEURISTIC');
    expect(jUnav.ideation.titles).toHaveLength(3);
    expect(jUnav.ideation.suggestedChapters).toHaveLength(5);
    expect(mockState.writes).toHaveLength(0);

    // 2. PROVIDER_TIMEOUT
    vi.spyOn(AiCoreGateway, 'execute').mockRejectedValueOnce(
      new AiCoreError({ code: 'PROVIDER_TIMEOUT', internalDiagnostics: 'Timeout simulado' })
    );
    const rTimeout = await POST(makeRequest({ topic: 'Vendas B2B', chaptersCount: 4 }));
    expect(rTimeout.status).toBe(200);
    const jTimeout = await rTimeout.json();
    expect(jTimeout.ideation.generatedBy).toBe('HEURISTIC');
    expect(mockState.writes).toHaveLength(0);
  });

  it('D2. JSON inválido da IA aciona fallback heurístico compatível com frontend; erro inesperado NÃO aciona fallback e sanitiza segredos', async () => {
    // 1. JSON inválido devolvido pela IA -> fallback heurístico
    process.env.GROQ_API_KEY = 'gsk_badjson';
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: 'NÃO É JSON VÁLIDO {{{' } }],
          usage: { prompt_tokens: 200, completion_tokens: 50, total_tokens: 250 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    const rBadJson = await POST(makeRequest({ topic: 'Comércio Electrónico' }));
    expect(rBadJson.status).toBe(200);
    const jBadJson = await rBadJson.json();
    expect(jBadJson.ideation.generatedBy).toBe('HEURISTIC');
    // Houve consumo real da API antes do JSON.parse falhar -> exatamente 1 evento real (sem duplicação)
    expect(mockState.writes).toHaveLength(1);

    // 2. Erro inesperado com segredo -> HTTP 500 normalizado (sem fallback e sem segredos/stack traces)
    vi.spyOn(AiCoreGateway, 'execute').mockRejectedValueOnce(
      new Error('Crash com gsk_secret_99999999 e Bearer eyJhbGciOiJIUzI1NiJ9.a.b\n    at internal.ts:10')
    );
    const rErr = await POST(makeRequest({ topic: 'Comércio Electrónico' }));
    expect(rErr.status).toBe(500);
    const jErr = await rErr.json();
    expect(jErr.ideation).toBeUndefined();
    expect(jErr.code).toBe('INTERNAL_ERROR');
    expect(jErr.error).not.toContain('gsk_secret');
    expect(jErr.error).not.toContain('internal.ts');
  });

  it('F. integridade financeira: 0 escritas em Ledger/créditos/wallets e pacotes comerciais inalterados', async () => {
    process.env.GROQ_API_KEY = 'gsk_fin';
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: VALID_AI_JSON } }],
          usage: { prompt_tokens: 500, completion_tokens: 250, total_tokens: 750 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    await POST(makeRequest({ topic: 'Exportação e Logística' }));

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
});
