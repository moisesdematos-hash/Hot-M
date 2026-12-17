import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { POST } from '@/app/api/v1/lms/lessons/[id]/tutor/route';
import { AiCoreError, AiCoreGateway } from '@/modules/ai-core';
import { resetAiTelemetry } from '@/core/ai/groq-client';
import { AI_PLANS, AI_OPERATION_COSTS } from '@/modules/ai-studio/ai-credits-service';

const mockState = vi.hoisted(() => ({
  authUserId: '11111111-1111-4111-8111-111111111111' as string | null,
  session: {
    id: '11111111-1111-4111-8111-111111111111',
    roles: ['BUYER'],
  } as { id: string; roles: string[] } | null,
  productIdForLesson: '22222222-2222-4222-8222-222222222222' as string | null,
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
        if (table === 'lessons') {
          return {
            data: mockState.productIdForLesson
              ? [{ module_id: 'm1', modules: { course_id: 'c1', courses: { product_id: mockState.productIdForLesson } } }]
              : [],
            error: null,
          };
        }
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

function makeRequest(body: Record<string, unknown>) {
  return new Request('http://localhost/api/v1/lms/lessons/lesson-1/tutor', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('Etapa 8.2 / Momento 3 (Lote B) — Primeira Migração: LMS Tutor -> AI Core Gateway', () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    mockState.authUserId = '11111111-1111-4111-8111-111111111111';
    mockState.session = { id: '11111111-1111-4111-8111-111111111111', roles: ['BUYER'] };
    mockState.productIdForLesson = '22222222-2222-4222-8222-222222222222';
    mockState.writes = [];
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetAiTelemetry();
    process.env = { ...origEnv };
  });

  it('1. sucesso via AiCoreGateway preserva contrato HTTP (200, source=GROQ_AI) e emite 1 único evento 8.1', async () => {
    process.env.GROQ_API_KEY = 'gsk_tutor_ok';
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: 'Explicação clara sobre o módulo 1.' } }],
          usage: { prompt_tokens: 600, completion_tokens: 200, total_tokens: 800 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const res = await POST(
      makeRequest({
        question: 'Como aplico esta estratégia em Angola?',
        lessonTitle: 'Aula 1 — Fundamentos',
        lessonContent: 'Conteúdo base da aula.',
      }),
      { params: Promise.resolve({ id: 'lesson-1' }) }
    );

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toEqual({
      success: true,
      answer: 'Explicação clara sobre o módulo 1.',
      source: 'GROQ_AI',
      modelUsed: 'openai/gpt-oss-120b',
    });

    // Observabilidade 8.1: exatamente 1 evento, userId + productId reais, zero duplicação
    expect(mockState.writes).toHaveLength(1);
    expect(mockState.writes[0].table).toBe('ai_usage_cost_events');
    expect(mockState.writes[0].payload.user_id).toBe('11111111-1111-4111-8111-111111111111');
    expect(mockState.writes[0].payload.product_id).toBe('22222222-2222-4222-8222-222222222222');
    expect(mockState.writes[0].payload.cost_status).toBe('ACTUAL');
  });

  it('2. fallback por indisponibilidade (PROVIDER_UNAVAILABLE) preserva 200 + TUTOR_FALLBACK sem custos fictícios', async () => {
    process.env.GROQ_API_KEY = 'gsk_invalid';
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENROUTER_API_KEY;
    delete process.env.OPENAI_API_KEY;
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('Unauthorized', { status: 401 }));

    const res = await POST(
      makeRequest({ question: 'Qual é o próximo passo?', lessonTitle: 'Aula 2' }),
      { params: Promise.resolve({ id: 'lesson-2' }) }
    );

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.source).toBe('TUTOR_FALLBACK');
    expect(json.answer).toContain('Aula 2');
    expect(mockState.writes).toHaveLength(0);
  });

  it('3. fallback por timeout (PROVIDER_TIMEOUT) preserva 200 + TUTOR_FALLBACK sem custos fictícios', async () => {
    vi.spyOn(AiCoreGateway, 'execute').mockRejectedValueOnce(
      new AiCoreError({ code: 'PROVIDER_TIMEOUT', internalDiagnostics: 'Timeout simulado' })
    );

    const res = await POST(
      makeRequest({ question: 'Pode resumir esta aula?', lessonTitle: 'Aula 3' }),
      { params: Promise.resolve({ id: 'lesson-3' }) }
    );

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.source).toBe('TUTOR_FALLBACK');
    expect(mockState.writes).toHaveLength(0);
  });

  it('4. rejeita autenticação inválida (401) e identidade incompatível entre auth.getUser e session (401)', async () => {
    mockState.authUserId = null;
    const unauthRes = await POST(makeRequest({ question: 'Olá?' }), {
      params: Promise.resolve({ id: 'lesson-1' }),
    });
    expect(unauthRes.status).toBe(401);

    // Identidade incompatível: session.id != auth.getUser().id
    mockState.authUserId = '11111111-1111-4111-8111-111111111111';
    mockState.session = { id: '99999999-9999-4999-8999-999999999999', roles: ['ADMIN'] };
    const mismatchRes = await POST(makeRequest({ question: 'Tentativa cruzada' }), {
      params: Promise.resolve({ id: 'lesson-1' }),
    });
    expect(mismatchRes.status).toBe(401);
    expect(mockState.writes).toHaveLength(0);
  });

  it('5. rejeita pergunta inválida com 400 sem invocar o Gateway', async () => {
    const spy = vi.spyOn(AiCoreGateway, 'execute');
    const res = await POST(makeRequest({ question: 'a' }), {
      params: Promise.resolve({ id: 'lesson-1' }),
    });
    expect(res.status).toBe(400);
    expect(spy).not.toHaveBeenCalled();
  });

  it('6. integridade financeira: 0 escritas em Ledger/créditos/wallets e pacotes comerciais inalterados', async () => {
    process.env.GROQ_API_KEY = 'gsk_fin';
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: 'Resposta validada.' } }],
          usage: { prompt_tokens: 400, completion_tokens: 100, total_tokens: 500 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    await POST(makeRequest({ question: 'Dúvida sobre fluxo de caixa' }), {
      params: Promise.resolve({ id: 'lesson-1' }),
    });

    expect(
      mockState.writes.filter((w) =>
        /ledger|credit_wallets|credit_transactions|orders|payments|offers|prices|withdrawals|refunds/i.test(
          w.table
        )
      )
    ).toHaveLength(0);
    expect(AI_PLANS.find((p) => p.id === 'PRO')?.priceAoa).toBe(9900);
    expect(AI_OPERATION_COSTS.EBOOK_CHAPTER).toBe(5);
  });
});
