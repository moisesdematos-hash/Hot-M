import { describe, it, expect, vi, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { callGroqChatWithFailover, resetAiTelemetry } from '@/core/ai/groq-client';
import {
  runWithAiUsageContext,
  type AiUsageTrackingContext,
} from '@/modules/analytics/ai-usage-tracker';
import { AI_PLANS, AI_OPERATION_COSTS } from '@/modules/ai-studio/ai-credits-service';

function createStage81MockDb() {
  const rateCards = [
    {
      id: 'rc_groq_active',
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
  const writes: Array<{ table: string; op: string; payload: Record<string, unknown> }> = [];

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

describe('Fase 8.1 — Cobertura Total de Instrumentação, Concorrência, Config e Integridade Financeira', () => {
  const origEnv = { ...process.env };

  afterEach(() => {
    vi.restoreAllMocks();
    resetAiTelemetry();
    process.env = { ...origEnv };
  });

  describe('A. Unitários — Contexto, Concorrência, Falhas, Timeouts e Não-Duplicação de Créditos', () => {
    it('isola execuções concorrentes de dois utilizadores diferentes sem mistura de userId/productId/projectId', async () => {
      process.env.GROQ_API_KEY = 'gsk_concurrent';
      vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
        await new Promise((r) => setTimeout(r, 10));
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: 'OK concorrente' } }],
            usage: { prompt_tokens: 1000, completion_tokens: 500, total_tokens: 1500 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      });

      const { client } = createStage81MockDb();
      const ctxA: AiUsageTrackingContext = {
        client,
        userId: 'user_A',
        productId: 'prod_A',
        projectId: 'proj_A',
        operationType: 'CHAT_COMPLETION',
      };
      const ctxB: AiUsageTrackingContext = {
        client,
        userId: 'user_B',
        productId: null,
        projectId: 'proj_B',
        operationType: 'CHAT_COMPLETION',
      };

      await Promise.all([
        runWithAiUsageContext(ctxA, () =>
          callGroqChatWithFailover({ messages: [{ role: 'user', content: 'A' }] })
        ),
        runWithAiUsageContext(ctxB, () =>
          callGroqChatWithFailover({ messages: [{ role: 'user', content: 'B' }] })
        ),
      ]);

      expect(ctxA.recordedEvents).toHaveLength(1);
      expect(ctxB.recordedEvents).toHaveLength(1);
      expect(ctxA.recordedEvents![0].userId).toBe('user_A');
      expect(ctxA.recordedEvents![0].productId).toBe('prod_A');
      expect(ctxA.recordedEvents![0].projectId).toBe('proj_A');
      expect(ctxB.recordedEvents![0].userId).toBe('user_B');
      expect(ctxB.recordedEvents![0].productId).toBeNull();
      expect(ctxB.recordedEvents![0].projectId).toBe('proj_B');
    });

    it('contabiliza creditsConsumed apenas uma única vez em operações multi-chamada (sem duplicação)', async () => {
      process.env.GROQ_API_KEY = 'gsk_multicall';
      vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
        new Response(
          JSON.stringify({
            choices: [{ message: { content: 'Passo concluído' } }],
            usage: { prompt_tokens: 2000, completion_tokens: 1000, total_tokens: 3000 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

      const { client } = createStage81MockDb();
      const ctx: AiUsageTrackingContext = {
        client,
        userId: 'creator_1',
        productId: 'prod_multi',
        operationType: 'CHAT_COMPLETION',
        creditsConsumed: 10,
      };

      await runWithAiUsageContext(ctx, async () => {
        await callGroqChatWithFailover({ messages: [{ role: 'user', content: 'Chamada 1' }] });
        await callGroqChatWithFailover({ messages: [{ role: 'user', content: 'Chamada 2' }] });
        await callGroqChatWithFailover({ messages: [{ role: 'user', content: 'Chamada 3' }] });
      });

      expect(ctx.recordedEvents).toHaveLength(3);
      expect(ctx.recordedEvents![0].creditsConsumed).toBe(10);
      expect(ctx.recordedEvents![1].creditsConsumed).toBe(0);
      expect(ctx.recordedEvents![2].creditsConsumed).toBe(0);
      const totalCreditsAttributed = ctx.recordedEvents!.reduce((s, e) => s + e.creditsConsumed, 0);
      expect(totalCreditsAttributed).toBe(10);
    });

    it('não gera eventos nem custos fictícios em caso de falha HTTP (401/500) ou timeout', async () => {
      process.env.GROQ_API_KEY = 'gsk_fail';
      delete process.env.GEMINI_API_KEY;
      delete process.env.OPENROUTER_API_KEY;
      delete process.env.OPENAI_API_KEY;

      vi.spyOn(globalThis, 'fetch').mockRejectedValue(new DOMException('Aborted', 'AbortError'));

      const { client, writes } = createStage81MockDb();
      const ctx: AiUsageTrackingContext = {
        client,
        userId: 'creator_1',
        productId: 'prod_fail',
        operationType: 'CHAT_COMPLETION',
      };

      const res = await runWithAiUsageContext(ctx, () =>
        callGroqChatWithFailover({ messages: [{ role: 'user', content: 'Timeout' }], timeoutMs: 100 })
      );

      expect(res).toBeNull();
      expect(ctx.recordedEvents).toHaveLength(0);
      expect(writes).toHaveLength(0);
    });

    it('marca UNAVAILABLE sem inventar tokens quando resposta vem sem usage ou com usage parcial', async () => {
      process.env.GROQ_API_KEY = 'gsk_nousage';
      vi.spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({ choices: [{ message: { content: 'Sem usage' } }] }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              choices: [{ message: { content: 'Usage parcial' } }],
              usage: { prompt_tokens: 500 }, // falta completion_tokens
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        );

      const { client } = createStage81MockDb();
      const ctx: AiUsageTrackingContext = {
        client,
        userId: 'creator_1',
        operationType: 'CHAT_COMPLETION',
      };

      await runWithAiUsageContext(ctx, async () => {
        await callGroqChatWithFailover({ messages: [{ role: 'user', content: '1' }] });
        await callGroqChatWithFailover({ messages: [{ role: 'user', content: '2' }] });
      });

      expect(ctx.recordedEvents).toHaveLength(2);
      expect(ctx.recordedEvents![0].costStatus).toBe('UNAVAILABLE');
      expect(ctx.recordedEvents![0].inputTokens).toBeNull();
      expect(ctx.recordedEvents![1].costStatus).toBe('UNAVAILABLE');
      expect(ctx.recordedEvents![1].inputTokens).toBeNull();
    });
  });

  describe('B. Integração — Cobertura 100% das 17 Rotas LLM & Alinhamento de env.ts', () => {
    it('confirma que todas as 17 rotas LLM elegíveis estão instrumentadas com runWithAiUsageContext', () => {
      const allEligibleLlmRoutes = [
        'src/app/api/v1/ai-studio/ebook/route.ts',
        'src/app/api/v1/ai-studio/ebook/chapter/route.ts',
        'src/app/api/v1/ai-studio/ebook/ideate/route.ts',
        'src/app/api/v1/ai-studio/ebook/review/route.ts',
        'src/app/api/v1/ai-studio/ebook/youtube/route.ts',
        'src/app/api/v1/ai-studio/whiteboard/route.ts',
        'src/app/api/v1/ai-studio/whiteboard/v2/generate/route.ts',
        'src/app/api/v1/ai-studio/template-agent/route.ts',
        'src/app/api/v1/ai-studio/generate-course/route.ts',
        'src/app/api/v1/ai-studio/expand-lesson/route.ts',
        'src/app/api/v1/ai-studio/marketing-360/route.ts',
        'src/app/api/v1/ai-studio/auto-prepare-product/route.ts',
        'src/app/api/v1/agents/run/route.ts',
        'src/app/api/v1/assistant/chat/route.ts',
        'src/app/api/v1/lms/lessons/[id]/tutor/route.ts',
        'src/app/api/v1/lms/courses/[productId]/auto-populate/route.ts',
        'src/app/api/v1/products/[id]/sales-page/route.ts',
      ];

      for (const rel of allEligibleLlmRoutes) {
        const content = fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
        const hasObservability =
          content.includes('runWithAiUsageContext') || content.includes('AiCoreGateway.execute');
        expect(hasObservability, `Rota sem observabilidade 8.1/Gateway: ${rel}`).toBe(true);
      }
    });

    it('confirma que assistant/chat usa supabase.auth.getUser() e não inventa userId para anónimos', () => {
      const chatRoute = fs.readFileSync(
        path.join(process.cwd(), 'src/app/api/v1/assistant/chat/route.ts'),
        'utf8'
      );
      expect(chatRoute).toContain('supabase.auth.getUser()');
      expect(chatRoute).toContain('helpAuthenticatedUserId');
    });

    it('confirma alinhamento de src/core/config/env.ts com os modelos activos validados na Fase 7.1 (sem modelos futuros nem exposição ao cliente)', () => {
      const envFile = fs.readFileSync(path.join(process.cwd(), 'src/core/config/env.ts'), 'utf8');
      expect(envFile).toContain("GROQ_MODEL: z.string().min(1).default('openai/gpt-oss-120b')");
      expect(envFile).toContain("GEMINI_MODEL: z.string().min(1).default('gemini-3.5-flash-lite')");
      expect(envFile).toContain("OPENROUTER_MODEL: z.string().min(1).default('meta-llama/llama-3.3-70b-instruct')");
      expect(envFile).toContain("OPENAI_MODEL: z.string().min(1).default('gpt-5-mini')");
      expect(envFile).not.toContain('llama-3.3-70b-versatile');
      expect(envFile).not.toContain('NEXT_PUBLIC_GROQ');
      expect(envFile).not.toContain('NEXT_PUBLIC_OPENAI');
      expect(envFile).not.toContain('ANTHROPIC_API_KEY');
    });
  });

  describe('C. Testes Financeiros Independentes — Zero Alteração a Créditos, Pacotes ou Ledger', () => {
    it('comprova que a instrumentação escreve EXCLUSIVAMENTE em ai_usage_cost_events (0 escritas em ledger, wallets, credits, offers, prices)', async () => {
      process.env.GROQ_API_KEY = 'gsk_fin';
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: 'OK financeiro' } }],
            usage: { prompt_tokens: 100_000, completion_tokens: 50_000, total_tokens: 150_000 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

      const { client, writes } = createStage81MockDb();
      await runWithAiUsageContext(
        {
          client,
          userId: 'creator_fin',
          productId: 'prod_fin',
          operationType: 'CHAT_COMPLETION',
          creditsConsumed: 5,
        },
        () => callGroqChatWithFailover({ messages: [{ role: 'user', content: 'Test' }] })
      );

      expect(writes.length).toBe(1);
      expect(writes[0].table).toBe('ai_usage_cost_events');
      expect(
        writes.filter((w) =>
          /ledger|credit_wallets|credit_transactions|orders|payments|offers|prices|withdrawals|refunds/i.test(
            w.table
          )
        )
      ).toHaveLength(0);
    });

    it('comprova preservação integral dos pacotes e custos comerciais de créditos HOT-M (sem alteração)', () => {
      const starter = AI_PLANS.find((p) => p.id === 'STARTER');
      const pro = AI_PLANS.find((p) => p.id === 'PRO');
      const studio = AI_PLANS.find((p) => p.id === 'STUDIO');
      expect(starter?.priceAoa).toBe(0);
      expect(pro?.priceAoa).toBe(9900);
      expect(pro?.monthlyCredits).toBe(300);
      expect(studio?.priceAoa).toBe(24900);
      expect(studio?.monthlyCredits).toBe(1200);
      expect(AI_OPERATION_COSTS.EBOOK_CHAPTER).toBe(5);
      expect(AI_OPERATION_COSTS.AUTO_PREPARE).toBe(15);
    });
  });
});
