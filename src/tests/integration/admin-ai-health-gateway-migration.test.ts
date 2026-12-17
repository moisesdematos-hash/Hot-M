import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { GET, POST } from '@/app/api/v1/admin/ai-health/route';
import { AiCoreError, AiCoreGateway } from '@/modules/ai-core';
import { resetAiTelemetry } from '@/core/ai/groq-client';
import { AI_PLANS, AI_OPERATION_COSTS } from '@/modules/ai-studio/ai-credits-service';

const mockState = vi.hoisted(() => ({
  authUserId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' as string | null,
  session: {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    roles: ['ADMIN'],
  } as { id: string; roles: string[] } | null,
  wallets: [{ total_consumed: 120 }, { total_consumed: 80 }],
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
            : table === 'ai_credit_wallets'
            ? mockState.wallets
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
  createAdminSupabaseClient: () => buildMockDb(),
  getAdminOrFallbackClient: () => buildMockDb(),
}));

vi.mock('@/modules/auth/auth-service', () => ({
  AuthService: class MockAuthService {
    async getCurrentSession() {
      return mockState.session;
    }
  },
}));

describe('Etapa 8.2 / Momento 3 (Lote E) — Quarta Migração: Admin AI Health -> AI Core Gateway', () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    mockState.authUserId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    mockState.session = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', roles: ['ADMIN'] };
    mockState.writes = [];
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetAiTelemetry();
    process.env = { ...origEnv };
  });

  it('A & E. POST via AiCoreGateway (ADMIN_DIAGNOSTIC, 1 chamada, ADMIN e SUPER_ADMIN) + 1 evento ACTUAL 8.1 com credits_consumed=0', async () => {
    process.env.GROQ_API_KEY = 'gsk_admin_ping_ok';

    for (const role of ['ADMIN', 'SUPER_ADMIN'] as const) {
      mockState.writes = [];
      mockState.session = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', roles: [role] };
      const gwSpy = vi.spyOn(AiCoreGateway, 'execute');
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: 'OPERACIONAL' } }],
            usage: { prompt_tokens: 18, completion_tokens: 4, total_tokens: 22 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

      const res = await POST();
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.success).toBe(true);
      expect(json.pingOk).toBe(true);
      expect(json.reply).toBe('OPERACIONAL');
      expect(json.providerUsed).toBe('GROQ');
      expect(typeof json.latencyMs).toBe('number');
      expect(json.health).toBeDefined();

      expect(gwSpy).toHaveBeenCalledTimes(1);
      const [gwReq, gwOpts] = gwSpy.mock.calls[0];
      expect((gwReq as Record<string, unknown>).module).toBe('admin');
      expect((gwReq as Record<string, unknown>).operation).toBe('ADMIN_DIAGNOSTIC');
      expect((gwReq as Record<string, unknown>).temperature).toBe(0);
      expect((gwReq as Record<string, unknown>).maxTokens).toBe(12);
      expect((gwReq as Record<string, unknown>).timeoutMs).toBe(12_000);
      expect(gwOpts.identity.authSource).toBe('SUPABASE_AUTH');
      expect(gwOpts.identity.userId).toBe('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
      expect(gwOpts.creditsConsumed).toBe(0);

      // Observabilidade 8.1: exatamente 1 evento ACTUAL, sem duplicação, product_id/project_id null, credits_consumed 0
      expect(mockState.writes).toHaveLength(1);
      expect(mockState.writes[0].table).toBe('ai_usage_cost_events');
      expect(mockState.writes[0].payload.user_id).toBe('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
      expect(mockState.writes[0].payload.product_id).toBeNull();
      expect(mockState.writes[0].payload.project_id).toBeNull();
      expect(mockState.writes[0].payload.credits_consumed).toBe(0);
      expect(mockState.writes[0].payload.cost_status).toBe('ACTUAL');

      gwSpy.mockRestore();
    }
  });

  it('B. Segurança: 401 sem sessão ou mismatch; 403 BUYER/CREATOR/AFFILIATE sem chamar fornecedor nem acionar fallback', async () => {
    const gwSpy = vi.spyOn(AiCoreGateway, 'execute');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    // 1. Sem autenticação -> 401
    mockState.authUserId = null;
    const rNoAuth = await POST();
    expect(rNoAuth.status).toBe(401);
    expect((await rNoAuth.json()).pingOk).toBeUndefined();

    // 2. Identidade divergente -> 401
    mockState.authUserId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    mockState.session = { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', roles: ['ADMIN'] };
    const rMismatch = await POST();
    expect(rMismatch.status).toBe(401);
    expect((await rMismatch.json()).pingOk).toBeUndefined();

    // 3. Papéis não autorizados -> 403
    for (const role of ['BUYER', 'CREATOR', 'AFFILIATE'] as const) {
      mockState.session = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', roles: [role] };
      const rForbidden = await POST();
      expect(rForbidden.status).toBe(403);
      const jForbidden = await rForbidden.json();
      expect(jForbidden.code).toBe('AUTHORIZATION_ERROR');
      expect(jForbidden.pingOk).toBeUndefined();
    }

    expect(gwSpy).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(mockState.writes).toHaveLength(0);
  });

  it('C & D. Fallback controlado em PROVIDER_UNAVAILABLE/PROVIDER_TIMEOUT (0 eventos); erro inesperado devolve 500 sanitizado sem fallback', async () => {
    // 1. PROVIDER_UNAVAILABLE -> 200 fallback diagnóstico, 0 eventos fictícios
    process.env.GROQ_API_KEY = 'gsk_invalid';
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENROUTER_API_KEY;
    delete process.env.OPENAI_API_KEY;
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('Unauthorized', { status: 401 }));

    const rUnav = await POST();
    expect(rUnav.status).toBe(200);
    const jUnav = await rUnav.json();
    expect(jUnav.success).toBe(true);
    expect(jUnav.pingOk).toBe(false);
    expect(jUnav.modelUsed).toBeNull();
    expect(jUnav.providerUsed).toBe('FALLBACK_LOCAL');
    expect(jUnav.reply).toBe('Sem resposta das nuvens (Modo Template ativo)');
    expect(typeof jUnav.latencyMs).toBe('number');
    expect(jUnav.health).toBeDefined();
    expect(mockState.writes).toHaveLength(0);

    // 2. PROVIDER_TIMEOUT -> 200 fallback diagnóstico, 0 eventos fictícios
    vi.spyOn(AiCoreGateway, 'execute').mockRejectedValueOnce(
      new AiCoreError({ code: 'PROVIDER_TIMEOUT', internalDiagnostics: 'Timeout simulado' })
    );
    const rTimeout = await POST();
    expect(rTimeout.status).toBe(200);
    const jTimeout = await rTimeout.json();
    expect(jTimeout.pingOk).toBe(false);
    expect(jTimeout.providerUsed).toBe('FALLBACK_LOCAL');
    expect(mockState.writes).toHaveLength(0);

    // 3. Erro inesperado com segredo e stack -> 500 sanitizado sem fallback
    vi.spyOn(AiCoreGateway, 'execute').mockRejectedValueOnce(
      new Error('Fatal gsk_secret_9876543210\n    at internal_file.ts:42')
    );
    const rErr = await POST();
    expect(rErr.status).toBe(500);
    const jErr = await rErr.json();
    expect(jErr.pingOk).toBeUndefined();
    expect(jErr.code).toBe('INTERNAL_ERROR');
    expect(jErr.error).not.toContain('gsk_secret');
    expect(jErr.error).not.toContain('internal_file.ts');
  });

  it('F. GET preservado: 200 para ADMIN/SUPER_ADMIN com contrato integral; 401 sem sessão/mismatch; 403 para não-admin', async () => {
    for (const role of ['ADMIN', 'SUPER_ADMIN'] as const) {
      mockState.session = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', roles: [role] };
      const rOk = await GET();
      expect(rOk.status).toBe(200);
      const jOk = await rOk.json();
      expect(jOk.success).toBe(true);
      expect(jOk.health).toBeDefined();
      expect(jOk.platformAiUsage).toEqual({
        activeAiWallets: 2,
        totalCreditsConsumed: 200,
      });
    }

    // Sem sessão -> 401
    mockState.authUserId = null;
    const r401 = await GET();
    expect(r401.status).toBe(401);

    // Papel não autorizado -> 403
    mockState.authUserId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    mockState.session = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', roles: ['CREATOR'] };
    const r403 = await GET();
    expect(r403.status).toBe(403);
  });

  it('G. Integridade financeira: 0 escritas em Ledger/créditos/wallets e pacotes comerciais inalterados', async () => {
    process.env.GROQ_API_KEY = 'gsk_fin_admin';
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: 'OPERACIONAL' } }],
          usage: { prompt_tokens: 12, completion_tokens: 3, total_tokens: 15 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    await POST();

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
