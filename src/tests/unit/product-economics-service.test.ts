import { describe, it, expect, vi, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ProductEconomicsService } from '@/modules/analytics/product-economics-service';
import { callGroqChatWithFailover } from '@/core/ai/groq-client';

interface MockDbState {
  tables: Record<string, Array<Record<string, unknown>>>;
  writes: Array<{ table: string; op: 'insert' | 'update' | 'delete'; payload: unknown }>;
}

function createMockSupabase(initialTables: Record<string, Array<Record<string, unknown>>> = {}) {
  const state: MockDbState = {
    tables: {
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
    },
    writes: [],
  };

  const client = {
    from(table: string) {
      const filters: Array<(row: Record<string, unknown>) => boolean> = [];
      let orderSpec: { col: string; ascending: boolean } | null = null;
      let pendingInsert: Record<string, unknown> | null = null;

      const execSelect = () => {
        const rows = [...(state.tables[table] || [])].filter((row) =>
          filters.every((fn) => fn(row))
        );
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
        select() {
          return builder;
        },
        eq(col: string, val: unknown) {
          filters.push((row) => row[col] === val);
          return builder;
        },
        in(col: string, vals: unknown[]) {
          filters.push((row) => vals.includes(row[col]));
          return builder;
        },
        order(col: string, opts?: { ascending?: boolean }) {
          orderSpec = { col, ascending: opts?.ascending ?? true };
          return builder;
        },
        insert(payload: Record<string, unknown>) {
          const inserted = {
            id: payload.id || `${table}_${(state.tables[table]?.length || 0) + 1}`,
            created_at: payload.created_at || new Date().toISOString(),
            ...payload,
          };
          state.tables[table] = state.tables[table] || [];
          state.tables[table].push(inserted);
          state.writes.push({ table, op: 'insert', payload: inserted });
          pendingInsert = inserted;
          return builder;
        },
        update(payload: Record<string, unknown>) {
          state.writes.push({ table, op: 'update', payload });
          return builder;
        },
        delete() {
          state.writes.push({ table, op: 'delete', payload: null });
          return builder;
        },
        single() {
          if (pendingInsert) {
            return Promise.resolve({ data: pendingInsert, error: null });
          }
          const res = execSelect();
          return Promise.resolve({ data: res.data[0] ?? null, error: null });
        },
        then(resolve: (val: unknown) => void, reject?: (err: unknown) => void) {
          try {
            if (pendingInsert) {
              resolve({ data: pendingInsert, error: null });
            } else {
              resolve(execSelect());
            }
          } catch (e) {
            if (reject) reject(e);
          }
        },
      };

      return builder;
    },
  };

  return { client: client as unknown as SupabaseClient, state };
}

const GROQ_RATE_CARD_V1 = {
  id: 'rc_v1',
  provider: 'GROQ',
  model_id: 'llama-3.3-70b-versatile',
  operation_type: 'CHAT_COMPLETION',
  tariff_version: '2026-01-v1',
  unit_type: 'TOKENS_1M',
  input_rate_micros: 1_000_000, // $1.00 / 1M input
  output_rate_micros: 2_000_000, // $2.00 / 1M output
  unit_rate_micros: null,
  provider_currency: 'USD',
  effective_from: '2026-01-01T00:00:00Z',
  effective_to: '2026-03-01T00:00:00Z',
  is_active: false,
  source_reference: 'Groq Pricing Jan 2026',
};

const GROQ_RATE_CARD_V2 = {
  id: 'rc_v2',
  provider: 'GROQ',
  model_id: 'llama-3.3-70b-versatile',
  operation_type: 'CHAT_COMPLETION',
  tariff_version: '2026-03-v2',
  unit_type: 'TOKENS_1M',
  input_rate_micros: 590_000, // $0.59 / 1M input
  output_rate_micros: 790_000, // $0.79 / 1M output
  unit_rate_micros: null,
  provider_currency: 'USD',
  effective_from: '2026-03-01T00:00:00Z',
  effective_to: null,
  is_active: true,
  source_reference: 'Groq Pricing Mar 2026',
};

describe('Fase 5 — ProductEconomicsService (18 cenários obrigatórios)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  // 1, 5, 9, 11: Atribuição a produto + custo ACTUAL + conversão cambial histórica + separação créditos vs custo IA
  it('1/5/9/11. atribui uso IA a produto, calcula custo ACTUAL com câmbio histórico e separa créditos HOT-M do custo do fornecedor', async () => {
    const { client } = createMockSupabase({
      ai_provider_rate_cards: [GROQ_RATE_CARD_V2],
      exchange_rates: [
        { base_currency: 'USD', target_currency: 'AOA', rate: 900, created_at: '2026-03-01T00:00:00Z' },
        { base_currency: 'USD', target_currency: 'AOA', rate: 950, created_at: '2026-04-01T00:00:00Z' },
      ],
    });
    const service = new ProductEconomicsService(client);

    // 100.000 input ($0.059 = 59.000 micros) + 100.000 output ($0.079 = 79.000 micros) = 138.000 micros USD ($0.138)
    // FX em 2026-03-15 = 900 AOA/USD -> 0.138 * 900 = 124.20 AOA = 12420 minor units
    const event = await service.recordAiUsageCostEvent({
      userId: 'creator_1',
      productId: 'prod_1',
      provider: 'GROQ',
      modelId: 'llama-3.3-70b-versatile',
      operationType: 'CHAT_COMPLETION',
      inputTokens: 100_000,
      outputTokens: 100_000,
      creditsConsumed: 15,
      occurredAt: '2026-03-15T10:00:00Z',
      referenceCurrency: 'AOA',
    });

    expect(event.productId).toBe('prod_1');
    expect(event.costStatus).toBe('ACTUAL');
    expect(event.tariffVersion).toBe('2026-03-v2');
    expect(event.providerCostMicros).toBe(138_000);
    expect(event.exchangeRate).toBe(900);
    expect(event.costReferenceMinor).toBe(12_420);
    expect(event.creditsConsumed).toBe(15);
    // Separação explícita: créditos (15) nunca são tratados como valor monetário igual ao custo (12420 minor)
    expect(event.creditsConsumed).not.toBe(event.costReferenceMinor);
  });

  // 2 & 3: Projeto sem produto vs operação geral não atribuída
  it('2/3. classifica operações de projeto sem produto em projectOnlyOperations e operações gerais em unattributedOperations', async () => {
    const { client } = createMockSupabase({
      products: [{ id: 'prod_1', title: 'Curso A', creator_id: 'creator_1' }],
      ai_usage_cost_events: [
        {
          id: 'ev_proj',
          user_id: 'creator_1',
          product_id: null,
          project_id: 'proj_99',
          provider: 'GROQ',
          model_id: 'llama-3.3-70b-versatile',
          cost_status: 'ACTUAL',
          cost_reference_minor: 500,
          credits_consumed: 3,
        },
        {
          id: 'ev_gen',
          user_id: 'creator_1',
          product_id: null,
          project_id: null,
          provider: 'GROQ',
          model_id: 'llama-3.3-70b-versatile',
          cost_status: 'ESTIMATED',
          cost_reference_minor: 300,
          credits_consumed: 2,
        },
      ],
    });
    const service = new ProductEconomicsService(client);
    const report = await service.getEconomicsReport({ userId: 'creator_1', roles: ['CREATOR'] });

    expect(report.unassignedUsage.projectOnlyOperations).toBe(1);
    expect(report.unassignedUsage.unattributedOperations).toBe(1);
    expect(report.unassignedUsage.actualCostMinor).toBe(500);
    expect(report.unassignedUsage.estimatedCostMinor).toBe(300);
    expect(report.products[0].aiOperationsCount).toBe(0);
  });

  // 4: Captura real de tokens de entrada e saída em groq-client.ts
  it('4. captura usage.prompt_tokens e usage.completion_tokens em callGroqChatWithFailover', async () => {
    const prevKey = process.env.GROQ_API_KEY;
    process.env.GROQ_API_KEY = 'gsk_test_key_phase5';
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: 'Resposta de teste' } }],
          usage: { prompt_tokens: 412, completion_tokens: 188, total_tokens: 600 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    try {
      const result = await callGroqChatWithFailover({
        messages: [{ role: 'user', content: 'Olá' }],
      });
      expect(result.content).toBe('Resposta de teste');
      expect(result.usage).toEqual({
        promptTokens: 412,
        completionTokens: 188,
        totalTokens: 600,
      });
    } finally {
      if (prevKey === undefined) delete process.env.GROQ_API_KEY;
      else process.env.GROQ_API_KEY = prevKey;
    }
  });

  // 6: Custo ESTIMATED
  it('6. marca custo como ESTIMATED quando apenas tokens estimados estão disponíveis', async () => {
    const { client } = createMockSupabase({
      ai_provider_rate_cards: [GROQ_RATE_CARD_V2],
      exchange_rates: [
        { base_currency: 'USD', target_currency: 'AOA', rate: 900, created_at: '2026-03-01T00:00:00Z' },
      ],
    });
    const service = new ProductEconomicsService(client);

    const event = await service.recordAiUsageCostEvent({
      userId: 'creator_1',
      productId: 'prod_1',
      provider: 'GROQ',
      modelId: 'llama-3.3-70b-versatile',
      operationType: 'CHAT_COMPLETION',
      estimatedInputTokens: 50_000,
      estimatedOutputTokens: 50_000,
      occurredAt: '2026-03-15T10:00:00Z',
      referenceCurrency: 'AOA',
    });

    expect(event.costStatus).toBe('ESTIMATED');
    expect(event.costReferenceMinor).toBe(6_210);
  });

  // 7: Custo UNAVAILABLE quando não existe tarifário
  it('7. marca custo como UNAVAILABLE quando não existe tarifário para o modelo/operação', async () => {
    const { client } = createMockSupabase({ ai_provider_rate_cards: [] });
    const service = new ProductEconomicsService(client);

    const event = await service.recordAiUsageCostEvent({
      userId: 'creator_1',
      productId: 'prod_1',
      provider: 'GROQ',
      modelId: 'modelo-desconhecido',
      operationType: 'CHAT_COMPLETION',
      inputTokens: 1000,
      outputTokens: 500,
      occurredAt: '2026-03-15T10:00:00Z',
    });

    expect(event.costStatus).toBe('UNAVAILABLE');
    expect(event.providerCostMicros).toBeNull();
    expect(event.costReferenceMinor).toBeNull();
  });

  // 8: Seleção do tarifário histórico correto (sem recalcular passado com tarifa atual)
  it('8. seleciona o tarifário histórico vigente na data da operação (V1 em Fev vs V2 em Mar)', async () => {
    const { client } = createMockSupabase({
      ai_provider_rate_cards: [GROQ_RATE_CARD_V1, GROQ_RATE_CARD_V2],
      exchange_rates: [
        { base_currency: 'USD', target_currency: 'AOA', rate: 900, created_at: '2026-01-01T00:00:00Z' },
      ],
    });
    const service = new ProductEconomicsService(client);

    const febEvent = await service.recordAiUsageCostEvent({
      userId: 'creator_1',
      productId: 'prod_1',
      provider: 'GROQ',
      modelId: 'llama-3.3-70b-versatile',
      operationType: 'CHAT_COMPLETION',
      inputTokens: 1_000_000,
      outputTokens: 0,
      occurredAt: '2026-02-10T12:00:00Z',
      referenceCurrency: 'USD',
    });

    expect(febEvent.tariffVersion).toBe('2026-01-v1');
    expect(febEvent.providerCostMicros).toBe(1_000_000); // $1.00 da V1, não $0.59 da V2
  });

  // 10: Ausência de taxa cambial histórica
  it('10. assinala missingExchangeRate e marca UNAVAILABLE quando falta taxa cambial histórica', async () => {
    const { client } = createMockSupabase({
      ai_provider_rate_cards: [GROQ_RATE_CARD_V2],
      exchange_rates: [], // nenhuma taxa USD -> AOA
    });
    const service = new ProductEconomicsService(client);

    const event = await service.recordAiUsageCostEvent({
      userId: 'creator_1',
      productId: 'prod_1',
      provider: 'GROQ',
      modelId: 'llama-3.3-70b-versatile',
      operationType: 'CHAT_COMPLETION',
      inputTokens: 100_000,
      outputTokens: 50_000,
      occurredAt: '2026-03-15T10:00:00Z',
      referenceCurrency: 'AOA',
    });

    expect(event.missingExchangeRate).toBe(true);
    expect(event.costStatus).toBe('UNAVAILABLE');
    expect(event.costReferenceMinor).toBeNull();
    expect(event.providerCostMicros).toBeGreaterThan(0); // valor original preservado
  });

  // 12 & 17: Margem de contribuição completa + consulta READ-ONLY ao ledger
  it('12/17. calcula margem de contribuição completa e consulta ledger em modo estritamente READ-ONLY', async () => {
    const { client, state } = createMockSupabase({
      products: [{ id: 'prod_1', title: 'eBook Finanças', creator_id: 'creator_1' }],
      order_items: [{ order_id: 'ord_1', product_id: 'prod_1', unit_amount_minor: 1_000_000, quantity: 1 }],
      orders: [{ id: 'ord_1', status: 'PAID', discount_amount_minor: 50_000, currency: 'AOA' }],
      refunds: [{ order_id: 'ord_1', amount_minor: 20_000, status: 'APPROVED' }],
      affiliate_commissions: [{ order_id: 'ord_1', amount_minor: 150_000, status: 'AVAILABLE' }],
      product_sponsorships: [{ product_id: 'prod_1', amount_paid_minor: 30_000 }],
      ledger_accounts: [{ id: 'acc_plat', account_type: 'PLATFORM_REVENUE' }],
      ledger_transactions: [{ id: 'ltx_1', reference_id: 'ord_1' }],
      ledger_entries: [
        { transaction_id: 'ltx_1', account_id: 'acc_plat', direction: 'CREDIT', amount_minor: 100_000 },
      ],
      ai_usage_cost_events: [
        {
          id: 'ev_1',
          user_id: 'creator_1',
          product_id: 'prod_1',
          provider: 'GROQ',
          model_id: 'llama-3.3-70b-versatile',
          cost_status: 'ACTUAL',
          cost_reference_minor: 10_000,
          credits_consumed: 20,
        },
      ],
      ai_credit_transactions: [{ user_id: 'creator_1', product_id: 'prod_1', delta_credits: -20 }],
    });

    const service = new ProductEconomicsService(client);
    const report = await service.getEconomicsReport({ userId: 'creator_1', roles: ['CREATOR'] });

    const p = report.products[0];
    expect(p.marginStatus).toBe('COMPLETE');
    expect(p.grossRevenueMinor).toBe(1_000_000);
    expect(p.discountsMinor).toBe(50_000);
    expect(p.refundsMinor).toBe(20_000);
    expect(p.affiliateCommissionsMinor).toBe(150_000);
    expect(p.platformFeesFromLedgerMinor).toBe(100_000);
    expect(p.sponsorshipsMinor).toBe(30_000);
    expect(p.aiActualCostMinor).toBe(10_000);
    // 1.000.000 - (50.000 + 20.000 + 150.000 + 100.000 + 30.000 + 10.000) = 640.000
    expect(p.contributionMarginMinor).toBe(640_000);
    expect(p.contributionMarginPercent).toBe(64);

    // Zero escritas nas tabelas do ledger
    const ledgerWrites = state.writes.filter((w) => w.table.startsWith('ledger_'));
    expect(ledgerWrites).toHaveLength(0);
  });

  // 13: Margem INCOMPLETE quando há operações sem custo
  it('13. retorna MARGEM INCOMPLETA (marginStatus=INCOMPLETE) quando existem custos UNAVAILABLE', async () => {
    const { client } = createMockSupabase({
      products: [{ id: 'prod_1', title: 'Curso IA', creator_id: 'creator_1' }],
      order_items: [{ order_id: 'ord_1', product_id: 'prod_1', unit_amount_minor: 500_000, quantity: 1 }],
      orders: [{ id: 'ord_1', status: 'PAID', discount_amount_minor: 0, currency: 'AOA' }],
      ai_usage_cost_events: [
        {
          id: 'ev_unav',
          user_id: 'creator_1',
          product_id: 'prod_1',
          provider: 'GROQ',
          model_id: 'unknown',
          cost_status: 'UNAVAILABLE',
          cost_reference_minor: null,
          credits_consumed: 5,
          metadata: { missingExchangeRate: false },
        },
      ],
    });
    const service = new ProductEconomicsService(client);
    const report = await service.getEconomicsReport({ userId: 'creator_1', roles: ['CREATOR'] });

    expect(report.products[0].marginStatus).toBe('INCOMPLETE');
    expect(report.products[0].contributionMarginMinor).toBeNull();
    expect(report.products[0].incompleteReasons.length).toBeGreaterThan(0);
    expect(report.summary.productsWithIncompleteMargin).toBe(1);
  });

  // 14: Isolamento entre produtores
  it('14. bloqueia isolamento entre produtores (Produtor B não acede ao produto do Produtor A)', async () => {
    const { client } = createMockSupabase({
      products: [{ id: 'prod_A', title: 'Produto Secreto A', creator_id: 'creator_A' }],
    });
    const service = new ProductEconomicsService(client);

    await expect(
      service.getEconomicsReport(
        { userId: 'creator_B', roles: ['CREATOR'] },
        { scope: 'CREATOR', productId: 'prod_A' }
      )
    ).rejects.toThrow('FORBIDDEN_OR_NOT_FOUND');

    const reportB = await service.getEconomicsReport({ userId: 'creator_B', roles: ['CREATOR'] });
    expect(reportB.products).toHaveLength(0);
  });

  // 15: Acesso administrativo autorizado + auditoria + bloqueio de não-admin
  it('15. autoriza visão global ADMIN com registo em audit_logs e bloqueia CREATOR com RBAC_FORBIDDEN', async () => {
    const { client, state } = createMockSupabase({
      products: [
        { id: 'prod_A', title: 'Prod A', creator_id: 'creator_A' },
        { id: 'prod_B', title: 'Prod B', creator_id: 'creator_B' },
      ],
      ai_provider_rate_cards: [GROQ_RATE_CARD_V2],
    });
    const service = new ProductEconomicsService(client);

    await expect(
      service.getEconomicsReport({ userId: 'creator_A', roles: ['CREATOR'] }, { scope: 'ADMIN' })
    ).rejects.toThrow('RBAC_FORBIDDEN');

    const adminReport = await service.getEconomicsReport(
      { userId: 'admin_1', roles: ['ADMIN'] },
      { scope: 'ADMIN' }
    );
    expect(adminReport.products).toHaveLength(2);
    expect(adminReport.adminGlobal?.activeTariffsCount).toBe(1);
    expect(state.writes.some((w) => w.table === 'audit_logs' && w.op === 'insert')).toBe(true);
  });

  // 16: Preservação de dados históricos sem atribuição artificial
  it('16. preserva ai_credit_transactions históricos com product_id=null sem atribuição artificial a produtos', async () => {
    const { client } = createMockSupabase({
      products: [{ id: 'prod_1', title: 'Produto 1', creator_id: 'creator_1' }],
      ai_credit_transactions: [
        { user_id: 'creator_1', product_id: null, delta_credits: -40 }, // legado sem product_id
        { user_id: 'creator_1', product_id: 'prod_1', delta_credits: -10 }, // novo com product_id
      ],
    });
    const service = new ProductEconomicsService(client);
    const report = await service.getEconomicsReport({ userId: 'creator_1', roles: ['CREATOR'] });

    expect(report.products[0].creditsConsumed).toBe(10);
    expect(report.unassignedUsage.creditsConsumed).toBe(40);
    expect(report.summary.totalCreditsConsumed).toBe(50);
  });

  // 17b: Validação estática da migração SQL aditiva (zero alterações ao ledger)
  it('17b. migração SQL da Fase 5 é aditiva, possui RLS e não modifica tabelas do ledger', () => {
    const sqlPath = path.join(
      process.cwd(),
      'supabase/migrations/20260328000000_phase5_product_economics.sql'
    );
    const sql = fs.readFileSync(sqlPath, 'utf8');

    expect(sql).toContain('ai_provider_rate_cards');
    expect(sql).toContain('ai_usage_cost_events');
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');
    expect(sql).not.toMatch(/ALTER\s+TABLE\s+(public\.)?ledger_/i);
    expect(sql).not.toMatch(/DROP\s+TABLE\s+(public\.)?ledger_/i);
  });
});
