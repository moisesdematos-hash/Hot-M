import { describe, it, expect, vi, afterEach } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  AiCoreGateway,
  AiCoreError,
  createTrustedAuthIdentity,
  isTrustedAuthIdentity,
  normalizeAiError,
  sanitizeDiagnosticText,
  type TrustedAuthIdentity,
} from '@/modules/ai-core';
import { runWithAiUsageContext, type AiUsageTrackingContext } from '@/modules/analytics/ai-usage-tracker';
import { resetAiTelemetry } from '@/core/ai/groq-client';
import { AI_PLANS, AI_OPERATION_COSTS } from '@/modules/ai-studio/ai-credits-service';

function createGatewayMockDb() {
  const writes: Array<{ table: string; op: string; payload: Record<string, unknown> }> = [];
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
            id: `${table}_${writes.length + 1}`,
            created_at: new Date().toISOString(),
            ...payload,
          };
          writes.push({ table, op: 'insert', payload: inserted });
          pendingInsert = inserted;
          return builder;
        },
        update(payload: Record<string, unknown>) {
          writes.push({ table, op: 'update', payload });
          return builder;
        },
        delete() {
          writes.push({ table, op: 'delete', payload: {} });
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

  return { client: client as unknown as SupabaseClient, writes };
}

describe('Etapa 8.2 / Momento 2 — AI Core Gateway', () => {
  const origEnv = { ...process.env };

  afterEach(() => {
    vi.restoreAllMocks();
    resetAiTelemetry();
    process.env = { ...origEnv };
  });

  describe('1. Gateway — Validação, Políticas, Execução, Timeout e Cancelamento', () => {
    it('executa pedido válido via callGroqChatWithFailover e devolve resposta tipada', async () => {
      process.env.GROQ_API_KEY = 'gsk_gateway_ok';
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: 'Resposta do AI Core Gateway' } }],
            usage: { prompt_tokens: 1200, completion_tokens: 400, total_tokens: 1600 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

      const identity = createTrustedAuthIdentity({
        userId: '11111111-1111-4111-8111-111111111111',
        roles: ['CREATOR'],
        authSource: 'SUPABASE_AUTH',
      });

      const res = await AiCoreGateway.execute(
        {
          module: 'ebook-studio',
          operation: 'EBOOK_CHAPTER',
          messages: [{ role: 'user', content: 'Escreve introdução' }],
          maxTokens: 2000,
        },
        { identity }
      );

      expect(res.content).toBe('Resposta do AI Core Gateway');
      expect(res.providerUsed).toBe('GROQ');
      expect(res.modelUsed).toBe('openai/gpt-oss-120b');
      expect(res.usage?.promptTokens).toBe(1200);
      expect(res.policyDecision.allowed).toBe(true);
      expect(res.requestId).toMatch(/^aicore_/);
    });

    it('rejeita pedido inválido e chaves sensíveis em metadata com VALIDATION_ERROR', async () => {
      const identity = createTrustedAuthIdentity({
        userId: 'creator_1',
        roles: ['CREATOR'],
        authSource: 'SUPABASE_AUTH',
      });

      await expect(
        AiCoreGateway.execute({ module: 'ebook', operation: 'EBOOK_CHAPTER', messages: [] }, { identity })
      ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });

      await expect(
        AiCoreGateway.execute(
          {
            module: 'ebook',
            operation: 'EBOOK_CHAPTER',
            messages: [{ role: 'user', content: 'Olá' }],
            metadata: { apiKey: 'gsk_secret_attempt' },
          },
          { identity }
        )
      ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    });

    it('bloqueia operação não suportada (POLICY_VIOLATION) e papel não autorizado (AUTHORIZATION_ERROR)', async () => {
      const buyer = createTrustedAuthIdentity({
        userId: 'buyer_1',
        roles: ['BUYER'],
        authSource: 'SUPABASE_AUTH',
      });

      await expect(
        AiCoreGateway.execute(
          {
            module: 'unknown',
            operation: 'DROP_DATABASE_OP',
            messages: [{ role: 'user', content: 'test' }],
          },
          { identity: buyer }
        )
      ).rejects.toMatchObject({ code: 'POLICY_VIOLATION' });

      await expect(
        AiCoreGateway.execute(
          {
            module: 'admin',
            operation: 'ADMIN_DIAGNOSTIC',
            messages: [{ role: 'user', content: 'ping' }],
          },
          { identity: buyer }
        )
      ).rejects.toMatchObject({ code: 'AUTHORIZATION_ERROR' });
    });

    it('suporta cancelamento via AbortSignal (CANCELLED) e timeout (PROVIDER_TIMEOUT)', async () => {
      const identity = createTrustedAuthIdentity({
        userId: 'creator_1',
        roles: ['CREATOR'],
        authSource: 'SUPABASE_AUTH',
      });

      const controller = new AbortController();
      controller.abort();

      await expect(
        AiCoreGateway.execute(
          {
            module: 'ebook',
            operation: 'CHAT_COMPLETION',
            messages: [{ role: 'user', content: 'cancelar' }],
            signal: controller.signal,
          },
          { identity }
        )
      ).rejects.toMatchObject({ code: 'CANCELLED' });

      // Timeout simulado
      process.env.GROQ_API_KEY = 'gsk_slow';
      vi.spyOn(globalThis, 'fetch').mockImplementation(
        () => new Promise(() => { /* nunca resolve */ })
      );

      await expect(
        AiCoreGateway.execute(
          {
            module: 'ebook',
            operation: 'CHAT_COMPLETION',
            messages: [{ role: 'user', content: 'lento' }],
            timeoutMs: 500,
          },
          { identity }
        )
      ).rejects.toMatchObject({ code: 'PROVIDER_TIMEOUT' });
    }, 5000);
  });

  describe('2. Identidade Confiável & Isolamento de Contexto (Correções 1 e 2)', () => {
    it('rejeita objeto plano { userId, roles } forjado pelo cliente sem marca selada (AUTHENTICATION_ERROR)', async () => {
      const forgedIdentity = {
        userId: 'victim_user_id',
        roles: ['ADMIN'],
        authSource: 'SUPABASE_AUTH',
      } as unknown as TrustedAuthIdentity;

      expect(isTrustedAuthIdentity(forgedIdentity)).toBe(false);

      await expect(
        AiCoreGateway.execute(
          {
            module: 'assistant',
            operation: 'ASSISTANT_HELP',
            messages: [{ role: 'user', content: 'spoof' }],
          },
          { identity: forgedIdentity }
        )
      ).rejects.toMatchObject({ code: 'AUTHENTICATION_ERROR' });
    });

    it('isola execuções concorrentes de dois utilizadores e bloqueia reutilização de contexto 8.1 incompatível', async () => {
      process.env.GROQ_API_KEY = 'gsk_iso';
      vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
        await new Promise((r) => setTimeout(r, 10));
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: 'OK isolado' } }],
            usage: { prompt_tokens: 500, completion_tokens: 200, total_tokens: 700 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      });

      const { client, writes } = createGatewayMockDb();
      const idA = createTrustedAuthIdentity({ userId: 'user_A', roles: ['CREATOR'], authSource: 'SUPABASE_AUTH' });
      const idB = createTrustedAuthIdentity({ userId: 'user_B', roles: ['CREATOR'], authSource: 'SUPABASE_AUTH' });

      await Promise.all([
        AiCoreGateway.execute(
          { module: 'ebook', operation: 'EBOOK_CHAPTER', messages: [{ role: 'user', content: 'A' }] },
          { identity: idA, supabaseClient: client }
        ),
        AiCoreGateway.execute(
          { module: 'ebook', operation: 'EBOOK_CHAPTER', messages: [{ role: 'user', content: 'B' }] },
          { identity: idB, supabaseClient: client }
        ),
      ]);

      const usersRecorded = writes.map((w) => w.payload.user_id).sort();
      expect(usersRecorded).toEqual(['user_A', 'user_B']);

      // Bloqueia tentativa de executar com identidade B dentro do contexto 8.1 de A
      const ctxA: AiUsageTrackingContext = {
        client,
        userId: 'user_A',
        operationType: 'CHAT_COMPLETION',
      };
      await expect(
        runWithAiUsageContext(ctxA, () =>
          AiCoreGateway.execute(
            { module: 'ebook', operation: 'EBOOK_CHAPTER', messages: [{ role: 'user', content: 'cross' }] },
            { identity: idB, supabaseClient: client }
          )
        )
      ).rejects.toMatchObject({ code: 'AUTHORIZATION_ERROR' });
    });
  });

  describe('3. Observabilidade 8.1 (Sem Duplicação de Eventos nem Créditos)', () => {
    it('emite exatamente 1 evento mesmo quando chamado dentro de runWithAiUsageContext ativo e preserva creditsAttributed', async () => {
      process.env.GROQ_API_KEY = 'gsk_obs';
      vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
        new Response(
          JSON.stringify({
            choices: [{ message: { content: 'OK obs' } }],
            usage: { prompt_tokens: 1000, completion_tokens: 500, total_tokens: 1500 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

      const { client, writes } = createGatewayMockDb();
      const idA = createTrustedAuthIdentity({ userId: 'creator_obs', roles: ['CREATOR'], authSource: 'SUPABASE_AUTH' });
      const activeCtx: AiUsageTrackingContext = {
        client,
        userId: 'creator_obs',
        productId: '22222222-2222-4222-8222-222222222222',
        operationType: 'CHAT_COMPLETION',
        creditsConsumed: 5,
      };

      await runWithAiUsageContext(activeCtx, async () => {
        await AiCoreGateway.execute(
          {
            module: 'ebook',
            operation: 'EBOOK_CHAPTER',
            productId: '22222222-2222-4222-8222-222222222222',
            messages: [{ role: 'user', content: 'Cap 1' }],
          },
          { identity: idA, supabaseClient: client, creditsConsumed: 5 }
        );
        await AiCoreGateway.execute(
          {
            module: 'ebook',
            operation: 'EBOOK_CHAPTER',
            productId: '22222222-2222-4222-8222-222222222222',
            messages: [{ role: 'user', content: 'Cap 2' }],
          },
          { identity: idA, supabaseClient: client, creditsConsumed: 5 }
        );
      });

      // Exatamente 2 eventos (1 por execução), zero duplicação, créditos atribuídos apenas 1 vez (5 + 0 = 5)
      expect(writes).toHaveLength(2);
      expect(activeCtx.recordedEvents).toHaveLength(2);
      expect(activeCtx.recordedEvents![0].creditsConsumed).toBe(5);
      expect(activeCtx.recordedEvents![1].creditsConsumed).toBe(0);
    });

    it('não emite eventos nem custos fictícios quando fornecedor falha', async () => {
      process.env.GROQ_API_KEY = 'gsk_down';
      delete process.env.GEMINI_API_KEY;
      delete process.env.OPENROUTER_API_KEY;
      delete process.env.OPENAI_API_KEY;
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('Unauthorized', { status: 401 }));

      const { client, writes } = createGatewayMockDb();
      const idA = createTrustedAuthIdentity({ userId: 'creator_fail', roles: ['CREATOR'], authSource: 'SUPABASE_AUTH' });

      await expect(
        AiCoreGateway.execute(
          { module: 'ebook', operation: 'EBOOK_CHAPTER', messages: [{ role: 'user', content: 'fail' }] },
          { identity: idA, supabaseClient: client }
        )
      ).rejects.toMatchObject({ code: 'PROVIDER_UNAVAILABLE' });

      expect(writes).toHaveLength(0);
    });
  });

  describe('4. Sanitização de Erros (Correção 3 — Zero Vazamento de Segredos)', () => {
    it('remove chaves API, Bearer tokens, JWTs e stack traces na sanitização e nunca expõe mensagens brutas ao cliente', () => {
      const leaked =
        'Provider failed with Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig and gsk_1234567890abcdef sk-abc123456789\n    at internalFn (secret.ts:42:10)';
      const sanitized = sanitizeDiagnosticText(leaked);
      expect(sanitized).not.toContain('gsk_1234567890abcdef');
      expect(sanitized).not.toContain('sk-abc123456789');
      expect(sanitized).not.toContain('eyJhbGciOiJIUzI1NiJ9');
      expect(sanitized).not.toContain('secret.ts:42:10');

      const normalized = normalizeAiError(new Error(leaked), 'req_123');
      expect(normalized).toBeInstanceOf(AiCoreError);
      const pub = normalized.toPublicError();
      expect(pub.code).toBe('INTERNAL_ERROR');
      expect(pub.message).not.toContain('gsk_');
      expect(pub.message).not.toContain('Provider failed');
      expect(pub.requestId).toBe('req_123');
    });
  });

  describe('5. Testes Financeiros Independentes (Zero Alteração a Ledger, Carteiras e Créditos)', () => {
    it('comprova 0 escritas em tabelas financeiras/créditos e preservação integral de AI_PLANS e AI_OPERATION_COSTS', async () => {
      process.env.GROQ_API_KEY = 'gsk_fin_gw';
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: 'OK fin' } }],
            usage: { prompt_tokens: 1000, completion_tokens: 500, total_tokens: 1500 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

      const { client, writes } = createGatewayMockDb();
      const idA = createTrustedAuthIdentity({ userId: 'creator_fin', roles: ['CREATOR'], authSource: 'SUPABASE_AUTH' });

      await AiCoreGateway.execute(
        { module: 'ebook', operation: 'EBOOK_CHAPTER', messages: [{ role: 'user', content: 'fin' }] },
        { identity: idA, supabaseClient: client }
      );

      expect(writes).toHaveLength(1);
      expect(writes[0].table).toBe('ai_usage_cost_events');
      expect(
        writes.filter((w) =>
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
});
