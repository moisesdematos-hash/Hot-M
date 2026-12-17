import { describe, it, expect, vi, afterEach } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ProductEconomicsService } from '@/modules/analytics/product-economics-service';
import { callGroqChatWithFailover, resetAiTelemetry } from '@/core/ai/groq-client';

function createTariffMockDb(rateCards: Array<Record<string, unknown>>, fxRate = 900) {
  const insertedEvents: Array<Record<string, unknown>> = [];
  const client = {
    from(table: string) {
      const filters: Array<(row: Record<string, unknown>) => boolean> = [];
      let pendingInsert: Record<string, unknown> | null = null;

      const execSelect = () => {
        const source =
          table === 'ai_provider_rate_cards'
            ? rateCards
            : table === 'exchange_rates'
            ? [{ base_currency: 'USD', target_currency: 'AOA', rate: fxRate, created_at: '2026-01-01T00:00:00Z' }]
            : [];
        return {
          data: source.filter((r) => filters.every((f) => f(r))),
          error: null,
        };
      };

      const builder: Record<string, unknown> = {
        select: () => builder,
        eq(col: string, val: unknown) {
          filters.push((r) => r[col] === val);
          return builder;
        },
        order: () => builder,
        insert(payload: Record<string, unknown>) {
          const row = { id: `ev_${insertedEvents.length + 1}`, created_at: new Date().toISOString(), ...payload };
          insertedEvents.push(row);
          pendingInsert = row;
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
  return { client: client as unknown as SupabaseClient, insertedEvents };
}

const PHASE7_1_RATE_CARDS = [
  // Históricos preservados
  {
    id: 'hist_openai',
    provider: 'OPENAI',
    model_id: 'gpt-4o-mini',
    operation_type: 'CHAT_COMPLETION',
    tariff_version: '2026-03-official-v1',
    unit_type: 'TOKENS_1M',
    input_rate_micros: 150_000,
    output_rate_micros: 600_000,
    provider_currency: 'USD',
    effective_from: '2026-01-01T00:00:00Z',
    effective_to: '2027-01-14T00:00:00Z',
    is_active: true,
  },
  {
    id: 'hist_gemini',
    provider: 'GEMINI',
    model_id: 'gemini-2.0-flash',
    operation_type: 'CHAT_COMPLETION',
    tariff_version: '2026-03-official-v1',
    unit_type: 'TOKENS_1M',
    input_rate_micros: 100_000,
    output_rate_micros: 400_000,
    provider_currency: 'USD',
    effective_from: '2026-01-01T00:00:00Z',
    effective_to: '2026-12-16T00:00:00Z',
    is_active: false,
  },
  // Novos ativos oficiais (Fase 7.1)
  {
    id: 'act_openai',
    provider: 'OPENAI',
    model_id: 'gpt-5-mini',
    operation_type: 'CHAT_COMPLETION',
    tariff_version: '2026-12-official-v2',
    unit_type: 'TOKENS_1M',
    input_rate_micros: 250_000,
    output_rate_micros: 2_000_000,
    provider_currency: 'USD',
    effective_from: '2026-12-16T00:00:00Z',
    effective_to: null,
    is_active: true,
  },
  {
    id: 'act_gemini',
    provider: 'GEMINI',
    model_id: 'gemini-3.5-flash-lite',
    operation_type: 'CHAT_COMPLETION',
    tariff_version: '2026-12-official-v2',
    unit_type: 'TOKENS_1M',
    input_rate_micros: 300_000,
    output_rate_micros: 2_500_000,
    provider_currency: 'USD',
    effective_from: '2026-12-16T00:00:00Z',
    effective_to: null,
    is_active: true,
  },
  {
    id: 'act_groq',
    provider: 'GROQ',
    model_id: 'openai/gpt-oss-120b',
    operation_type: 'CHAT_COMPLETION',
    tariff_version: '2026-12-official-v2',
    unit_type: 'TOKENS_1M',
    input_rate_micros: 150_000,
    output_rate_micros: 600_000,
    provider_currency: 'USD',
    effective_from: '2026-12-16T00:00:00Z',
    effective_to: null,
    is_active: true,
  },
];

describe('Fase 7.1 — Validação Final de Modelos Ativos e Tarifários Versionados', () => {
  const origEnv = { ...process.env };

  afterEach(() => {
    vi.restoreAllMocks();
    resetAiTelemetry();
    process.env = { ...origEnv };
  });

  it('calcula custos ACTUAL exatos para os 3 modelos ativos oficiais (Groq gpt-oss-120b, Gemini 3.5 Flash-Lite, OpenAI gpt-5-mini)', async () => {
    const { client } = createTariffMockDb(PHASE7_1_RATE_CARDS, 900);
    const service = new ProductEconomicsService(client);

    // Groq openai/gpt-oss-120b: 1M in ($0.15) + 1M out ($0.60) = $0.75 = 750.000 micros USD -> * 900 / 10000 = 67.500 minor AOA
    const groqEv = await service.recordAiUsageCostEvent({
      userId: 'u1',
      productId: 'p1',
      provider: 'GROQ',
      modelId: 'openai/gpt-oss-120b',
      operationType: 'CHAT_COMPLETION',
      inputTokens: 1_000_000,
      outputTokens: 1_000_000,
      occurredAt: '2026-12-16T12:00:00Z',
      referenceCurrency: 'AOA',
    });
    expect(groqEv.costStatus).toBe('ACTUAL');
    expect(groqEv.providerCostMicros).toBe(750_000);
    expect(groqEv.costReferenceMinor).toBe(67_500);

    // Gemini gemini-3.5-flash-lite: 1M in ($0.30) + 1M out ($2.50) = $2.80 = 2.800.000 micros USD
    const gemEv = await service.recordAiUsageCostEvent({
      userId: 'u1',
      productId: 'p1',
      provider: 'GEMINI',
      modelId: 'gemini-3.5-flash-lite',
      operationType: 'CHAT_COMPLETION',
      inputTokens: 1_000_000,
      outputTokens: 1_000_000,
      occurredAt: '2026-12-16T12:00:00Z',
      referenceCurrency: 'USD',
    });
    expect(gemEv.costStatus).toBe('ACTUAL');
    expect(gemEv.providerCostMicros).toBe(2_800_000);

    // OpenAI gpt-5-mini: 1M in ($0.25) + 1M out ($2.00) = $2.25 = 2.250.000 micros USD
    const oaiEv = await service.recordAiUsageCostEvent({
      userId: 'u1',
      productId: 'p1',
      provider: 'OPENAI',
      modelId: 'gpt-5-mini',
      operationType: 'CHAT_COMPLETION',
      inputTokens: 1_000_000,
      outputTokens: 1_000_000,
      occurredAt: '2026-12-16T12:00:00Z',
      referenceCurrency: 'USD',
    });
    expect(oaiEv.costStatus).toBe('ACTUAL');
    expect(oaiEv.providerCostMicros).toBe(2_250_000);
  });

  it('preserva custos históricos de modelos encerrados (gemini-2.0-flash antes de 2026-12-16) e marca UNAVAILABLE após encerramento', async () => {
    const { client } = createTariffMockDb(PHASE7_1_RATE_CARDS, 900);
    const service = new ProductEconomicsService(client);

    // Evento histórico de 2026-06-01 -> ainda usa a tarifa histórica válida na época
    const histEv = await service.recordAiUsageCostEvent({
      userId: 'u1',
      productId: 'p1',
      provider: 'GEMINI',
      modelId: 'gemini-2.0-flash',
      operationType: 'CHAT_COMPLETION',
      inputTokens: 1_000_000,
      outputTokens: 0,
      occurredAt: '2026-06-01T10:00:00Z',
      referenceCurrency: 'USD',
    });
    expect(histEv.costStatus).toBe('ACTUAL');
    expect(histEv.tariffVersion).toBe('2026-03-official-v1');
    expect(histEv.providerCostMicros).toBe(100_000);

    // Evento posterior ao encerramento (2026-12-17) -> UNAVAILABLE (não aplica tarifa encerrada)
    const postEv = await service.recordAiUsageCostEvent({
      userId: 'u1',
      productId: 'p1',
      provider: 'GEMINI',
      modelId: 'gemini-2.0-flash',
      operationType: 'CHAT_COMPLETION',
      inputTokens: 1_000_000,
      outputTokens: 0,
      occurredAt: '2026-12-17T10:00:00Z',
      referenceCurrency: 'USD',
    });
    expect(postEv.costStatus).toBe('UNAVAILABLE');
  });

  it('não apresenta OpenRouter sem preço fixo confirmado como ACTUAL (marca UNAVAILABLE)', async () => {
    const { client } = createTariffMockDb(PHASE7_1_RATE_CARDS, 900);
    const service = new ProductEconomicsService(client);

    const orEv = await service.recordAiUsageCostEvent({
      userId: 'u1',
      productId: 'p1',
      provider: 'OPENROUTER',
      modelId: 'meta-llama/llama-3.3-70b-instruct',
      operationType: 'CHAT_COMPLETION',
      inputTokens: 100_000,
      outputTokens: 50_000,
      occurredAt: '2026-12-16T12:00:00Z',
      referenceCurrency: 'AOA',
    });
    expect(orEv.costStatus).toBe('UNAVAILABLE');
    expect(orEv.providerCostMicros).toBeNull();
  });

  it('executa failover automático entre os modelos ativos (Groq 404 -> Gemini 3.5 Flash-Lite -> OpenAI gpt-5-mini)', async () => {
    process.env.GROQ_API_KEY = 'gsk_fail';
    process.env.GEMINI_API_KEY = 'gem_fail';
    delete process.env.OPENROUTER_API_KEY;
    process.env.OPENAI_API_KEY = 'sk_active';

    const fetchMock = vi
      .fn()
      // Groq 401 -> salta para backup clouds
      .mockResolvedValueOnce(new Response('Unauthorized', { status: 401 }))
      // Gemini 3.5 Flash-Lite 503 indisponível -> salta para OpenAI
      .mockResolvedValueOnce(new Response('Service Unavailable', { status: 503 }))
      // OpenAI gpt-5-mini responde com sucesso
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: 'OK via gpt-5-mini' } }],
            usage: { prompt_tokens: 500, completion_tokens: 250, total_tokens: 750 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

    vi.stubGlobal('fetch', fetchMock);

    const res = await callGroqChatWithFailover({
      messages: [{ role: 'user', content: 'Teste failover ativos' }],
    });

    expect(res?.providerUsed).toBe('OPENAI');
    expect(res?.modelUsed).toBe('gpt-5-mini');
    expect(res?.usage?.promptTokens).toBe(500);
    // Verifica que o payload enviado à Gemini usou o modelo ativo gemini-3.5-flash-lite (nunca o descontinuado gemini-2.0-flash)
    const geminiCallBody = JSON.parse(String(fetchMock.mock.calls[1][1].body));
    expect(geminiCallBody.model).toBe('gemini-3.5-flash-lite');
  });
});
