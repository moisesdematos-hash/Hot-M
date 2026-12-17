import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { POST } from '@/app/api/v1/ai-studio/ebook/route';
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

const VALID_EBOOK_JSON = JSON.stringify({
  title: 'Manual Prático de Finanças em Angola',
  subtitle: 'Estratégias modernas para empreendedores',
  introduction: 'Introdução editorial completa e prática sobre gestão financeira em Angola.',
  chapters: [
    {
      number: 1,
      title: 'Diagnóstico Financeiro',
      focus: 'Mapeamento de receitas e despesas em Kwanzas',
      content: 'Conteúdo completo do capítulo 1.',
      keyTakeaways: ['Controlo de caixa', 'Separar conta pessoal da empresa'],
    },
    {
      number: 2,
      title: 'Títulos do Tesouro e BODIVA',
      focus: 'Investimento seguro em Angola',
      content: 'Conteúdo completo do capítulo 2.',
      keyTakeaways: ['O que são OT e BT', 'Como diversificar'],
    },
  ],
  quiz: [{ question: 'Qual o primeiro passo?', options: ['A', 'B', 'C', 'D'], correctIndex: 0 }],
  glossary: [{ term: 'BODIVA', definition: 'Bolsa de Dívida e Valores de Angola' }],
});

function makeRequest(body: Record<string, unknown>) {
  return new Request('http://localhost/api/v1/ai-studio/ebook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('Etapa 8.2 / Momento 3 (Lote D) — Terceira Migração: eBook Generation -> AI Core Gateway', () => {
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

  it('1. sucesso via AiCoreGateway (EBOOK_GENERATION, 1 chamada, jsonMode=true, maxTokens=4000, preferLongFormCloud=true) + 1 evento 8.1', async () => {
    process.env.GROQ_API_KEY = 'gsk_ebook_ok';
    const gwSpy = vi.spyOn(AiCoreGateway, 'execute');
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: VALID_EBOOK_JSON } }],
          usage: { prompt_tokens: 1500, completion_tokens: 1000, total_tokens: 2500 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const res = await POST(
      makeRequest({
        title: 'Finanças em Angola',
        topic: 'Gestão Financeira',
        chaptersCount: 2,
        outlineOnly: true,
        productId: '22222222-2222-4222-8222-222222222222',
        projectId: '33333333-3333-4333-8333-333333333333',
      })
    );

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.ebook.generatedBy).toBe('GROQ_AI');
    expect(json.ebook.chapters).toHaveLength(2);

    expect(gwSpy).toHaveBeenCalledTimes(1);
    const [gwReq, gwOpts] = gwSpy.mock.calls[0];
    expect((gwReq as Record<string, unknown>).operation).toBe('EBOOK_GENERATION');
    expect((gwReq as Record<string, unknown>).jsonMode).toBe(true);
    expect((gwReq as Record<string, unknown>).maxTokens).toBe(4000);
    expect((gwReq as Record<string, unknown>).preferLongFormCloud).toBe(true);
    expect(gwOpts.identity.authSource).toBe('SUPABASE_AUTH');
    expect(gwOpts.identity.userId).toBe('11111111-1111-4111-8111-111111111111');

    // Observabilidade 8.1: exatamente 1 evento real, sem duplicação
    expect(mockState.writes).toHaveLength(1);
    expect(mockState.writes[0].table).toBe('ai_usage_cost_events');
    expect(mockState.writes[0].payload.user_id).toBe('11111111-1111-4111-8111-111111111111');
    expect(mockState.writes[0].payload.product_id).toBe('22222222-2222-4222-8222-222222222222');
    expect(mockState.writes[0].payload.project_id).toBe('33333333-3333-4333-8333-333333333333');
    expect(mockState.writes[0].payload.cost_status).toBe('ACTUAL');
  });

  it('2. autenticação, identidade e RBAC: 401 sem auth/mismatch, 403 BUYER (sem fallback), 200 ADMIN e SUPER_ADMIN', async () => {
    // 1. Sem auth -> 401
    mockState.authUserId = null;
    const r401 = await POST(makeRequest({ title: 'Livro', topic: 'Tema' }));
    expect(r401.status).toBe(401);
    expect((await r401.json()).ebook).toBeUndefined();

    // 2. Mismatch session.id vs auth.getUser().id -> 401
    mockState.authUserId = '11111111-1111-4111-8111-111111111111';
    mockState.session = { id: '99999999-9999-4999-8999-999999999999', roles: ['CREATOR'] };
    const rMismatch = await POST(makeRequest({ title: 'Livro', topic: 'Tema' }));
    expect(rMismatch.status).toBe(401);

    // 3. BUYER -> 403 AUTHORIZATION_ERROR (NUNCA aciona fallback EBOOK_TEMPLATE_ENGINE)
    mockState.session = { id: '11111111-1111-4111-8111-111111111111', roles: ['BUYER'] };
    const rBuyer = await POST(makeRequest({ title: 'Livro', topic: 'Tema' }));
    expect(rBuyer.status).toBe(403);
    const jBuyer = await rBuyer.json();
    expect(jBuyer.code).toBe('AUTHORIZATION_ERROR');
    expect(jBuyer.ebook).toBeUndefined();
    expect(mockState.writes).toHaveLength(0);

    // 4. ADMIN e SUPER_ADMIN -> 200
    process.env.GROQ_API_KEY = 'gsk_admin_ebook';
    for (const role of ['ADMIN', 'SUPER_ADMIN'] as const) {
      mockState.session = { id: '11111111-1111-4111-8111-111111111111', roles: [role] };
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: VALID_EBOOK_JSON } }],
            usage: { prompt_tokens: 400, completion_tokens: 200, total_tokens: 600 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );
      const rOk = await POST(makeRequest({ title: 'Livro Admin', topic: 'Gestão', chaptersCount: 2 }));
      expect(rOk.status).toBe(200);
      expect((await rOk.json()).ebook.generatedBy).toBe('GROQ_AI');
    }
  });

  it('3. validação Zod: pedido inválido retorna 400 sem fallback e sem expor detalhes internos Zod', async () => {
    const spy = vi.spyOn(AiCoreGateway, 'execute');
    const res = await POST(makeRequest({ title: 'A', topic: 'B' }));
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toBe('Dados inválidos para gerar e-book');
    expect(json.details).toBeUndefined();
    expect(json.ebook).toBeUndefined();
    expect(spy).not.toHaveBeenCalled();
  });

  it('4. fallback EBOOK_TEMPLATE_ENGINE em PROVIDER_UNAVAILABLE, PROVIDER_TIMEOUT, JSON inválido e JSON incompleto; erro inesperado NÃO aciona fallback', async () => {
    // 1. PROVIDER_UNAVAILABLE -> fallback sem custos fictícios
    process.env.GROQ_API_KEY = 'gsk_invalid';
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENROUTER_API_KEY;
    delete process.env.OPENAI_API_KEY;
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('Unauthorized', { status: 401 }));

    const rUnav = await POST(makeRequest({ title: 'Guia Marketing', topic: 'Tráfego Pago', chaptersCount: 3 }));
    expect(rUnav.status).toBe(200);
    const jUnav = await rUnav.json();
    expect(jUnav.ebook.generatedBy).toBe('EBOOK_TEMPLATE_ENGINE');
    expect(jUnav.ebook.chapters).toHaveLength(3);
    expect(mockState.writes).toHaveLength(0);

    // 2. PROVIDER_TIMEOUT -> fallback sem custos fictícios
    vi.spyOn(AiCoreGateway, 'execute').mockRejectedValueOnce(
      new AiCoreError({ code: 'PROVIDER_TIMEOUT', internalDiagnostics: 'Timeout simulado' })
    );
    const rTimeout = await POST(makeRequest({ title: 'Guia Marketing', topic: 'Tráfego Pago', chaptersCount: 3 }));
    expect(rTimeout.status).toBe(200);
    expect((await rTimeout.json()).ebook.generatedBy).toBe('EBOOK_TEMPLATE_ENGINE');
    expect(mockState.writes).toHaveLength(0);

    // 3. JSON inválido -> fallback
    process.env.GROQ_API_KEY = 'gsk_badjson';
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: 'NOT_JSON {{{' } }],
          usage: { prompt_tokens: 200, completion_tokens: 50, total_tokens: 250 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    const rBad = await POST(makeRequest({ title: 'Guia Marketing', topic: 'Tráfego Pago', chaptersCount: 2 }));
    expect(rBad.status).toBe(200);
    expect((await rBad.json()).ebook.generatedBy).toBe('EBOOK_TEMPLATE_ENGINE');
    expect(mockState.writes).toHaveLength(1); // 1 evento real pelo consumo confirmado

    // 4. JSON incompleto (sem chapters) -> fallback
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify({ title: 'Só título', chapters: [] }) } }],
          usage: { prompt_tokens: 200, completion_tokens: 50, total_tokens: 250 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    const rInc = await POST(makeRequest({ title: 'Guia Marketing', topic: 'Tráfego Pago', chaptersCount: 2 }));
    expect(rInc.status).toBe(200);
    expect((await rInc.json()).ebook.generatedBy).toBe('EBOOK_TEMPLATE_ENGINE');

    // 5. Erro inesperado com segredo -> 500 normalizado (sem fallback e sem vazar segredos/stack)
    vi.spyOn(AiCoreGateway, 'execute').mockRejectedValueOnce(
      new Error('Fatal gsk_secret_1234567890 at internal_file.ts:99')
    );
    const rErr = await POST(makeRequest({ title: 'Guia Marketing', topic: 'Tráfego Pago', chaptersCount: 2 }));
    expect(rErr.status).toBe(500);
    const jErr = await rErr.json();
    expect(jErr.ebook).toBeUndefined();
    expect(jErr.code).toBe('INTERNAL_ERROR');
    expect(jErr.error).not.toContain('gsk_secret');
    expect(jErr.error).not.toContain('internal_file.ts');
  });

  it('5. retrocompatibilidade do WhiteboardService: sem executeLlm usa callGroqChatWithFailover; com executeLlm usa função injetada', async () => {
    // Com executeLlm injetado -> não chama fetch direto
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const injected = vi.fn().mockResolvedValue({ content: VALID_EBOOK_JSON });
    const withInjected = await WhiteboardService.generateEbookFromContent({
      title: 'Livro Injetado',
      topic: 'Finanças',
      chaptersCount: 2,
      executeLlm: injected,
    });
    expect(injected).toHaveBeenCalledTimes(1);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(withInjected.generatedBy).toBe('GROQ_AI');

    // Sem executeLlm -> continua a usar callGroqChatWithFailover (retrocompatível)
    process.env.GROQ_API_KEY = 'gsk_legacy_ok';
    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ choices: [{ message: { content: VALID_EBOOK_JSON } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    const withoutInjected = await WhiteboardService.generateEbookFromContent({
      title: 'Livro Legado',
      topic: 'Finanças',
      chaptersCount: 2,
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(withoutInjected.generatedBy).toBe('GROQ_AI');
  });

  it('6. integridade financeira: 0 escritas em Ledger/créditos/wallets e pacotes comerciais inalterados', async () => {
    process.env.GROQ_API_KEY = 'gsk_fin';
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: VALID_EBOOK_JSON } }],
          usage: { prompt_tokens: 500, completion_tokens: 250, total_tokens: 750 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    await POST(makeRequest({ title: 'Livro Financeiro', topic: 'Contabilidade', chaptersCount: 2 }));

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
