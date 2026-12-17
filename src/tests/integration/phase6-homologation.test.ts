import { describe, it, expect, vi, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { callGroqChatWithFailover, resetAiTelemetry } from '@/core/ai/groq-client';
import {
  runWithAiUsageContext,
  type AiUsageTrackingContext,
} from '@/modules/analytics/ai-usage-tracker';
import { ProductEconomicsService } from '@/modules/analytics/product-economics-service';

function createHomologationMockDb(initialTables: Record<string, Array<Record<string, unknown>>> = {}) {
  const tables: Record<string, Array<Record<string, unknown>>> = {
    products: [],
    ai_provider_rate_cards: [],
    ai_usage_cost_events: [],
    ai_credit_transactions: [],
    exchange_rates: [],
    order_items: [],
    orders: [],
    refunds: [],
    affiliate_commissions: [],
    product_sponsorships: [],
    ledger_accounts: [],
    ledger_transactions: [],
    ledger_entries: [],
    audit_logs: [],
    ...initialTables,
  };
  const writes: Array<{ table: string; op: string }> = [];

  const client = {
    from(table: string) {
      const filters: Array<(row: Record<string, unknown>) => boolean> = [];
      let orderSpec: { col: string; ascending: boolean } | null = null;
      let pendingInsert: Record<string, unknown> | null = null;

      const execSelect = () => {
        const rows = [...(tables[table] || [])].filter((r) => filters.every((f) => f(r)));
        if (orderSpec) {
          const { col, ascending } = orderSpec;
          rows.sort((a, b) => {
            const av = String(a[col] ?? '');
            const bv = String(b[col] ?? '');
            return ascending ? av.localeCompare(bv) : bv.localeCompare(av);
          });
        }
        return { data: rows, error: null };
      };

      const builder: Record<string, unknown> = {
        select: () => builder,
        eq(col: string, val: unknown) {
          filters.push((r) => r[col] === val);
          return builder;
        },
        in(col: string, vals: unknown[]) {
          filters.push((r) => vals.includes(r[col]));
          return builder;
        },
        order(col: string, opts?: { ascending?: boolean }) {
          orderSpec = { col, ascending: opts?.ascending ?? true };
          return builder;
        },
        insert(payload: Record<string, unknown>) {
          const inserted = {
            id: payload.id || `${table}_${(tables[table]?.length || 0) + 1}`,
            created_at: payload.created_at || new Date().toISOString(),
            ...payload,
          };
          tables[table] = tables[table] || [];
          tables[table].push(inserted);
          writes.push({ table, op: 'insert' });
          pendingInsert = inserted;
          return builder;
        },
        single() {
          if (pendingInsert) return Promise.resolve({ data: pendingInsert, error: null });
          const res = execSelect();
          return Promise.resolve({ data: res.data[0] ?? null, error: null });
        },
        then(resolve: (val: unknown) => void) {
          if (pendingInsert) resolve({ data: pendingInsert, error: null });
          else resolve(execSelect());
        },
      };
      return builder;
    },
  };

  return { client: client as unknown as SupabaseClient, tables, writes };
}

describe('Fase 6 — Homologação Integrada Controlada (Fases 1 a 5)', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    vi.restoreAllMocks();
    resetAiTelemetry();
    process.env = { ...originalEnv };
  });

  describe('1. Auditoria de Migrações (Ordem, Compatibilidade, Idempotência, Rollback e RLS)', () => {
    const migrationsDir = path.join(process.cwd(), 'supabase/migrations');
    const phaseMigrations = [
      '20260325000000_phase1_project_hub.sql',
      '20260326000000_phase2_shared_assets_and_storage_rls.sql',
      '20260327000000_phase3_assistant_confirmations.sql',
      '20260328000000_phase5_product_economics.sql',
    ];

    it('valida ordem cronológica, transação BEGIN/COMMIT, pré-check e bloco de rollback nas 4 migrações', () => {
      const allFiles = fs.readdirSync(migrationsDir).sort();
      let prevIdx = -1;

      for (const file of phaseMigrations) {
        const idx = allFiles.indexOf(file);
        expect(idx).toBeGreaterThan(prevIdx);
        prevIdx = idx;

        const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
        expect(sql).toMatch(/\bBEGIN;/);
        expect(sql).toMatch(/\bCOMMIT;/);
        expect(sql).toContain('MIGRATION_PRECHECK_FAILED');
        expect(sql).toContain('ESTRATÉGIA DE ROLLBACK');
        // Zero alterações destrutivas ou toques ao ledger/pagamentos/platform_settings
        expect(sql).not.toMatch(/ALTER\s+TABLE\s+(public\.)?(ledger_|payments|withdrawals|refunds|platform_settings)/i);
        expect(sql).not.toMatch(/DROP\s+TABLE\s+(public\.)?(ledger_|payments|withdrawals|refunds|platform_settings)/i);
      }
    });

    it('garante idempotência de todas as CREATE POLICY (cada política tem DROP POLICY IF EXISTS correspondente)', () => {
      for (const file of phaseMigrations) {
        const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
        const policyMatches = [...sql.matchAll(/CREATE\s+POLICY\s+"([^"]+)"/gi)];
        for (const m of policyMatches) {
          const policyName = m[1];
          expect(sql).toContain(`DROP POLICY IF EXISTS "${policyName}"`);
        }
      }
    });

    it('valida cobertura RLS obrigatória em studio_shared_assets, storage.objects, assistant_action_confirmations e tabelas Phase 5', () => {
      const p2 = fs.readFileSync(path.join(migrationsDir, phaseMigrations[1]), 'utf8');
      expect(p2).toContain('ALTER TABLE public.studio_shared_assets ENABLE ROW LEVEL SECURITY');
      expect(p2).toContain('hotm_digital_assets_select_authorized');
      expect(p2).toContain('public.product_partners');
      expect(p2).toContain('public.entitlements');

      const p3 = fs.readFileSync(path.join(migrationsDir, phaseMigrations[2]), 'utf8');
      expect(p3).toContain('ALTER TABLE public.assistant_action_confirmations ENABLE ROW LEVEL SECURITY');
      expect(p3).toContain("'CREATE_COUPON', 'APPLY_SALES_PAGE_COPY', 'ENABLE_AFFILIATE_PROGRAM'");

      const p5 = fs.readFileSync(path.join(migrationsDir, phaseMigrations[3]), 'utf8');
      expect(p5).toContain('ALTER TABLE public.ai_provider_rate_cards ENABLE ROW LEVEL SECURITY');
      expect(p5).toContain('ALTER TABLE public.ai_usage_cost_events ENABLE ROW LEVEL SECURITY');
      expect(p5).toContain("'ADMIN', 'SUPER_ADMIN', 'FINANCE'");
    });
  });

  describe('2. Captura de Utilização & Failover Multi-Cloud (Groq, Gemini, OpenRouter, OpenAI)', () => {
    const rateCards = [
      {
        id: 'rc_groq',
        provider: 'GROQ',
        model_id: 'openai/gpt-oss-120b',
        operation_type: 'CHAT_COMPLETION',
        tariff_version: '2026-12-groq-official-v2',
        unit_type: 'TOKENS_1M',
        input_rate_micros: 150_000,
        output_rate_micros: 600_000,
        provider_currency: 'USD',
        effective_from: '2026-01-01T00:00:00Z',
        effective_to: null,
        is_active: true,
      },
      {
        id: 'rc_gemini',
        provider: 'GEMINI',
        model_id: 'gemini-3.5-flash-lite',
        operation_type: 'CHAT_COMPLETION',
        tariff_version: '2026-12-gemini-official-v2',
        unit_type: 'TOKENS_1M',
        input_rate_micros: 300_000,
        output_rate_micros: 2_500_000,
        provider_currency: 'USD',
        effective_from: '2026-01-01T00:00:00Z',
        effective_to: null,
        is_active: true,
      },
      {
        id: 'rc_openrouter',
        provider: 'OPENROUTER',
        model_id: 'meta-llama/llama-3.3-70b-instruct',
        operation_type: 'CHAT_COMPLETION',
        tariff_version: '2026-03-openrouter',
        unit_type: 'TOKENS_1M',
        input_rate_micros: 500_000,
        output_rate_micros: 700_000,
        provider_currency: 'USD',
        effective_from: '2026-01-01T00:00:00Z',
        effective_to: null,
        is_active: true,
      },
      {
        id: 'rc_openai',
        provider: 'OPENAI',
        model_id: 'gpt-5-mini',
        operation_type: 'CHAT_COMPLETION',
        tariff_version: '2026-12-openai-official-v2',
        unit_type: 'TOKENS_1M',
        input_rate_micros: 250_000,
        output_rate_micros: 2_000_000,
        provider_currency: 'USD',
        effective_from: '2026-01-01T00:00:00Z',
        effective_to: null,
        is_active: true,
      },
    ];

    const fxRates = [
      { base_currency: 'USD', target_currency: 'AOA', rate: 900, created_at: '2026-01-01T00:00:00Z' },
    ];

    it('captura uso real do GROQ e grava evento ACTUAL automaticamente via runWithAiUsageContext', async () => {
      process.env.GROQ_API_KEY = 'gsk_homolog';
      delete process.env.GEMINI_API_KEY;
      delete process.env.OPENROUTER_API_KEY;
      delete process.env.OPENAI_API_KEY;

      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: 'Capítulo gerado via Groq' } }],
            usage: { prompt_tokens: 1000, completion_tokens: 500, total_tokens: 1500 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

      const { client, tables } = createHomologationMockDb({
        ai_provider_rate_cards: rateCards,
        exchange_rates: fxRates,
      });

      const ctx: AiUsageTrackingContext = {
        client,
        userId: 'creator_1',
        productId: 'prod_1',
        operationType: 'CHAT_COMPLETION',
        creditsConsumed: 5,
      };

      const res = await runWithAiUsageContext(ctx, () =>
        callGroqChatWithFailover({ messages: [{ role: 'user', content: 'Escreve capítulo' }] })
      );

      expect(res?.providerUsed).toBe('GROQ');
      expect(res?.usage?.promptTokens).toBe(1000);
      expect(res?.usage?.completionTokens).toBe(500);
      expect(ctx.recordedEvents).toHaveLength(1);
      expect(ctx.recordedEvents![0].costStatus).toBe('ACTUAL');
      expect(ctx.recordedEvents![0].provider).toBe('GROQ');
      expect(tables.ai_usage_cost_events).toHaveLength(1);
    });

    it('executa failover GROQ (401) -> GEMINI e captura tokens reais do Gemini', async () => {
      process.env.GROQ_API_KEY = 'gsk_invalid';
      process.env.GEMINI_API_KEY = 'gem_homolog';
      delete process.env.OPENROUTER_API_KEY;
      delete process.env.OPENAI_API_KEY;

      vi.spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(new Response('Unauthorized', { status: 401 }))
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              choices: [{ message: { content: 'Roteiro Whiteboard via Gemini' } }],
              usage: { prompt_tokens: 2000, completion_tokens: 1000, total_tokens: 3000 },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        );

      const { client } = createHomologationMockDb({
        ai_provider_rate_cards: rateCards,
        exchange_rates: fxRates,
      });
      const ctx: AiUsageTrackingContext = {
        client,
        userId: 'creator_1',
        projectId: 'proj_wb_1',
        operationType: 'CHAT_COMPLETION',
      };

      const res = await runWithAiUsageContext(ctx, () =>
        callGroqChatWithFailover({ messages: [{ role: 'user', content: 'Cria whiteboard' }] })
      );

      expect(res?.providerUsed).toBe('GEMINI');
      expect(ctx.recordedEvents?.[0].provider).toBe('GEMINI');
      expect(ctx.recordedEvents?.[0].costStatus).toBe('ACTUAL');
      expect(ctx.recordedEvents?.[0].inputTokens).toBe(2000);
    });

    it('executa failover GROQ + GEMINI -> OPENROUTER e captura tokens reais do OpenRouter', async () => {
      process.env.GROQ_API_KEY = 'gsk_invalid';
      process.env.GEMINI_API_KEY = 'gem_fail';
      process.env.OPENROUTER_API_KEY = 'or_homolog';
      delete process.env.OPENAI_API_KEY;

      vi.spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(new Response('Unauthorized', { status: 401 }))
        .mockResolvedValueOnce(new Response('Rate Limit', { status: 429 }))
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              choices: [{ message: { content: 'Resposta via OpenRouter' } }],
              usage: { prompt_tokens: 800, completion_tokens: 400, total_tokens: 1200 },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        );

      const { client } = createHomologationMockDb({
        ai_provider_rate_cards: rateCards,
        exchange_rates: fxRates,
      });
      const ctx: AiUsageTrackingContext = {
        client,
        userId: 'creator_1',
        productId: 'prod_1',
        operationType: 'CHAT_COMPLETION',
      };

      const res = await runWithAiUsageContext(ctx, () =>
        callGroqChatWithFailover({ messages: [{ role: 'user', content: 'Análise CEO' }] })
      );

      expect(res?.providerUsed).toBe('OPENROUTER');
      expect(ctx.recordedEvents?.[0].provider).toBe('OPENROUTER');
      expect(ctx.recordedEvents?.[0].costStatus).toBe('ACTUAL');
      expect(ctx.recordedEvents?.[0].outputTokens).toBe(400);
    });

    it('executa failover GROQ + GEMINI + OPENROUTER -> OPENAI e captura tokens reais da OpenAI', async () => {
      process.env.GROQ_API_KEY = 'gsk_invalid';
      process.env.GEMINI_API_KEY = 'gem_fail';
      process.env.OPENROUTER_API_KEY = 'or_fail';
      process.env.OPENAI_API_KEY = 'sk_homolog';

      vi.spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(new Response('Unauthorized', { status: 401 }))
        .mockResolvedValueOnce(new Response('Error', { status: 503 }))
        .mockResolvedValueOnce(new Response('Error', { status: 502 }))
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              choices: [{ message: { content: 'Resposta via OpenAI' } }],
              usage: { prompt_tokens: 1500, completion_tokens: 750, total_tokens: 2250 },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        );

      const { client } = createHomologationMockDb({
        ai_provider_rate_cards: rateCards,
        exchange_rates: fxRates,
      });
      const ctx: AiUsageTrackingContext = {
        client,
        userId: 'creator_1',
        productId: 'prod_1',
        operationType: 'CHAT_COMPLETION',
      };

      const res = await runWithAiUsageContext(ctx, () =>
        callGroqChatWithFailover({ messages: [{ role: 'user', content: 'Copy vendas' }] })
      );

      expect(res?.providerUsed).toBe('OPENAI');
      expect(ctx.recordedEvents?.[0].provider).toBe('OPENAI');
      expect(ctx.recordedEvents?.[0].costStatus).toBe('ACTUAL');
      expect(ctx.recordedEvents?.[0].inputTokens).toBe(1500);
    });
  });

  describe('3. Instrumentação de Rotas IA & Integração Ponta a Ponta (Product Economics)', () => {
    it('confirma que as rotas de eBook, Whiteboard e Agentes estão instrumentadas com runWithAiUsageContext', () => {
      const instrumentedRoutes = [
        'src/app/api/v1/ai-studio/ebook/route.ts',
        'src/app/api/v1/ai-studio/ebook/chapter/route.ts',
        'src/app/api/v1/ai-studio/whiteboard/route.ts',
        'src/app/api/v1/ai-studio/whiteboard/v2/generate/route.ts',
        'src/app/api/v1/agents/run/route.ts',
      ];
      for (const rel of instrumentedRoutes) {
        const content = fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
        const hasObservability =
          content.includes('runWithAiUsageContext') || content.includes('AiCoreGateway.execute');
        expect(hasObservability, `Rota sem observabilidade 8.1/Gateway: ${rel}`).toBe(true);
      }
    });

    it('valida separação entre créditos HOT-M, receita financeira e custo real de IA num fluxo integrado completo', async () => {
      process.env.GROQ_API_KEY = 'gsk_e2e';
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: 'Conteúdo completo' } }],
            usage: { prompt_tokens: 100_000, completion_tokens: 100_000, total_tokens: 200_000 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

      const { client, writes } = createHomologationMockDb({
        products: [{ id: 'prod_e2e', title: 'Masterclass Angola', creator_id: 'creator_1' }],
        ai_provider_rate_cards: [
          {
            id: 'rc_1',
            provider: 'GROQ',
            model_id: 'openai/gpt-oss-120b',
            operation_type: 'CHAT_COMPLETION',
            tariff_version: '2026-12-groq-official-v2',
            unit_type: 'TOKENS_1M',
            input_rate_micros: 150_000,
            output_rate_micros: 600_000,
            provider_currency: 'USD',
            effective_from: '2026-01-01T00:00:00Z',
            effective_to: null,
            is_active: true,
          },
        ],
        exchange_rates: [
          { base_currency: 'USD', target_currency: 'AOA', rate: 900, created_at: '2026-01-01T00:00:00Z' },
        ],
        ai_credit_transactions: [{ user_id: 'creator_1', product_id: 'prod_e2e', delta_credits: -15 }],
        order_items: [{ order_id: 'ord_e2e', product_id: 'prod_e2e', unit_amount_minor: 2_000_000, quantity: 1 }],
        orders: [{ id: 'ord_e2e', status: 'PAID', discount_amount_minor: 0, currency: 'AOA' }],
        ledger_accounts: [{ id: 'acc_plat', account_type: 'PLATFORM_REVENUE' }],
        ledger_transactions: [{ id: 'ltx_e2e', reference_id: 'ord_e2e' }],
        ledger_entries: [
          { transaction_id: 'ltx_e2e', account_id: 'acc_plat', direction: 'CREDIT', amount_minor: 200_000 },
        ],
      });

      await runWithAiUsageContext(
        {
          client,
          userId: 'creator_1',
          productId: 'prod_e2e',
          operationType: 'CHAT_COMPLETION',
          creditsConsumed: 15,
        },
        () => callGroqChatWithFailover({ messages: [{ role: 'user', content: 'Gera curso' }] })
      );

      const service = new ProductEconomicsService(client);
      const report = await service.getEconomicsReport({ userId: 'creator_1', roles: ['CREATOR'] });

      const item = report.products[0];
      expect(item.creditsConsumed).toBe(15);
      expect(item.aiActualCostMinor).toBe(6_750); // ($0.015 + $0.060 = $0.075) * 900 AOA = 67.50 AOA (6750 minor)
      expect(item.grossRevenueMinor).toBe(2_000_000);
      expect(item.platformFeesFromLedgerMinor).toBe(200_000);
      expect(item.marginStatus).toBe('COMPLETE');
      expect(item.contributionMarginMinor).toBe(2_000_000 - 200_000 - 6_750);
      // Zero escritas no ledger financeiro
      expect(writes.filter((w) => w.table.startsWith('ledger_'))).toHaveLength(0);
    });
  });
});
