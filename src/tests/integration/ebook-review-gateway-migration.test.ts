import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { POST } from '@/app/api/v1/ai-studio/ebook/review/route';
import { WhiteboardService } from '@/modules/ai-studio/whiteboard-service';
import { AiCoreError, AiCoreGateway } from '@/modules/ai-core';
import { resetAiTelemetry } from '@/core/ai/groq-client';
import { AI_PLANS, AI_OPERATION_COSTS } from '@/modules/ai-studio/ai-credits-service';

const CREATOR_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_USER_ID = '99999999-9999-4999-8999-999999999999';
const OWNED_PRODUCT_ID = '22222222-2222-4222-8222-222222222222';
const FOREIGN_PRODUCT_ID = '44444444-4444-4444-8444-444444444444';
const OWNED_PROJECT_ID = '33333333-3333-4333-8333-333333333333';
const FOREIGN_PROJECT_ID = '55555555-5555-4555-8555-555555555555';

const mockState = vi.hoisted(() => ({
  authUserId: '11111111-1111-4111-8111-111111111111' as string | null,
  session: {
    id: '11111111-1111-4111-8111-111111111111',
    roles: ['CREATOR'],
  } as { id: string; roles: string[] } | null,
  walletBalance: 30,
  walletConsumed: 0,
  getUserCalls: 0,
  writes: [] as Array<{ table: string; op: string; payload: Record<string, unknown> }>,
  dbOps: [] as Array<{ target: string; op: 'insert' | 'update' | 'delete' | 'upsert' | 'rpc'; payload: unknown }>,
  operations: new Map<
    string,
    {
      id: string;
      key: string;
      requestHash: string;
      cost: number;
      status: string;
      resultPayload: unknown;
    }
  >(),
}));

function buildMockDb(): SupabaseClient {
  const rateCards = [
    {
      id: 'rc_groq_rev',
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
  const products = [
    { id: OWNED_PRODUCT_ID, creator_id: CREATOR_ID },
    { id: FOREIGN_PRODUCT_ID, creator_id: OTHER_USER_ID },
  ];
  const whiteboardProjects = [
    { id: OWNED_PROJECT_ID, user_id: CREATOR_ID },
    { id: FOREIGN_PROJECT_ID, user_id: OTHER_USER_ID },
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
      if (fnName === 'consume_ai_credits_atomic') {
        const a = (args || {}) as Record<string, unknown>;
        const cost = Number(a.p_cost || 0);
        const key = String(a.p_idempotency_key || '');
        const hash = String(a.p_request_hash || '');
        const existing = mockState.operations.get(key);
        if (existing) {
          if (existing.requestHash !== hash) {
            return Promise.resolve({
              data: [
                {
                  outcome: 'IDEMPOTENCY_CONFLICT',
                  operation_id: existing.id,
                  operation_status: existing.status,
                  balance_credits: mockState.walletBalance,
                  total_consumed: mockState.walletConsumed,
                },
              ],
              error: null,
            });
          }
          return Promise.resolve({
            data: [
              {
                outcome: 'ALREADY_EXISTS',
                operation_id: existing.id,
                operation_status: existing.status,
                debit_transaction_id: `tx_${existing.id}`,
                balance_credits: mockState.walletBalance,
                total_consumed: mockState.walletConsumed,
                result_payload: existing.resultPayload,
              },
            ],
            error: null,
          });
        }
        if (mockState.walletBalance < cost) {
          return Promise.resolve({
            data: [{ outcome: 'INSUFFICIENT_CREDITS', balance_credits: mockState.walletBalance, total_consumed: mockState.walletConsumed }],
            error: null,
          });
        }
        mockState.walletBalance -= cost;
        mockState.walletConsumed += cost;
        const opId = `op_${mockState.dbOps.length}`;
        mockState.operations.set(key, {
          id: opId,
          key,
          requestHash: hash,
          cost,
          status: 'DEBITED',
          resultPayload: null,
        });
        return Promise.resolve({
          data: [
            {
              outcome: 'DEBIT_CREATED',
              operation_id: opId,
              operation_status: 'DEBITED',
              debit_transaction_id: `tx_${mockState.dbOps.length}`,
              balance_credits: mockState.walletBalance,
              total_consumed: mockState.walletConsumed,
              result_payload: null,
            },
          ],
          error: null,
        });
      }
      if (fnName === 'transition_ai_credit_operation_state') {
        const a = (args || {}) as Record<string, unknown>;
        const opId = String(a.p_operation_id || '');
        const nextStatus = String(a.p_next_status || '');
        for (const op of mockState.operations.values()) {
          if (op.id === opId) {
            const prev = op.status;
            op.status = nextStatus;
            if (a.p_result_payload) op.resultPayload = a.p_result_payload;
            return Promise.resolve({
              data: [
                {
                  outcome: 'TRANSITIONED',
                  operation_id: op.id,
                  previous_status: prev,
                  current_status: nextStatus,
                },
              ],
              error: null,
            });
          }
        }
        return Promise.resolve({ data: [{ outcome: 'NOT_FOUND' }], error: null });
      }
      if (fnName === 'compensate_ai_credits_atomic') {
        const a = (args || {}) as Record<string, unknown>;
        const key = String(a.p_idempotency_key || '');
        const op = mockState.operations.get(key);
        if (!op) return Promise.resolve({ data: [{ outcome: 'DEBIT_NOT_FOUND' }], error: null });
        if (op.status === 'COMPENSATED') {
          return Promise.resolve({
            data: [
              {
                outcome: 'ALREADY_COMPENSATED',
                operation_id: op.id,
                operation_status: 'COMPENSATED',
                balance_credits: mockState.walletBalance,
                total_consumed: mockState.walletConsumed,
              },
            ],
            error: null,
          });
        }
        if (op.status !== 'FAILED') {
          return Promise.resolve({
            data: [{ outcome: 'NOT_ELIGIBLE', operation_id: op.id, operation_status: op.status }],
            error: null,
          });
        }
        op.status = 'COMPENSATED';
        mockState.walletBalance += op.cost;
        mockState.walletConsumed = Math.max(0, mockState.walletConsumed - op.cost);
        return Promise.resolve({
          data: [
            {
              outcome: 'COMPENSATED',
              operation_id: op.id,
              operation_status: 'COMPENSATED',
              compensation_transaction_id: `comp_${op.id}`,
              balance_credits: mockState.walletBalance,
              total_consumed: mockState.walletConsumed,
            },
          ],
          error: null,
        });
      }
      return Promise.resolve({ data: null, error: null });
    },
    from(table: string) {
      const filters: Array<(row: Record<string, unknown>) => boolean> = [];
      let pendingInsert: Record<string, unknown> | null = null;

      const execSelect = () => {
        const rows: Array<Record<string, unknown>> =
          table === 'ai_provider_rate_cards'
            ? rateCards
            : table === 'exchange_rates'
            ? exchangeRates
            : table === 'products'
            ? products
            : table === 'whiteboard_projects'
            ? whiteboardProjects
            : table === 'ai_credit_wallets'
            ? [
                {
                  user_id: CREATOR_ID,
                  plan_tier: 'STARTER',
                  balance_credits: mockState.walletBalance,
                  monthly_allowance: 30,
                  total_consumed: mockState.walletConsumed,
                },
              ]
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
          if (table === 'ai_credit_wallets' && typeof payload.balance_credits === 'number') {
            mockState.walletBalance = payload.balance_credits;
            if (typeof payload.total_consumed === 'number') {
              mockState.walletConsumed = payload.total_consumed;
            }
          }
          mockState.dbOps.push({ target: table, op: 'upsert', payload });
          return builder;
        },
        single() {
          if (pendingInsert) return Promise.resolve({ data: pendingInsert, error: null });
          const res = execSelect();
          return Promise.resolve({ data: res.data[0] ?? null, error: null });
        },
        maybeSingle() {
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

const VALID_POLISHED_CHAPTER = `## Fundamentos Práticos de Vendas Digitais em Angola

A consolidação de um negócio digital rentável em Luanda e em toda a CPLP exige estrutura clara, oferta irresistível e meios de pagamento imediatos como o Multicaixa Express.

> 💡 DICA DE OURO: Valide sempre a dor do seu cliente com conversas reais antes de gravar ou escrever o produto final.

Com processos mensuráveis, atendimento ágil pelo WhatsApp Business e acompanhamento semanal de conversão, qualquer produtor consegue transformar conhecimento técnico em receita recorrente e previsível.`;

const VALID_REVIEW_BODY = {
  bookTitle: 'Guia Prático de Infoprodutos em Angola',
  chapterTitle: 'Capítulo 1 — Fundamentos de Conversão',
  content:
    'Este capítulo apresenta as bases práticas de vendas digitais em Angola com Multicaixa Express e WhatsApp Business para produtores iniciantes.',
  language: 'pt-AO',
  marketPreset: 'ANGOLA_AOA',
};

function makeJsonRequest(body: Record<string, unknown>, headers: Record<string, string> = {}) {
  return new Request('http://localhost/api/v1/ai-studio/ebook/review', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

function mockGroqSuccess(content = VALID_POLISHED_CHAPTER) {
  return vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
    new Response(
      JSON.stringify({
        choices: [{ message: { content } }],
        usage: { prompt_tokens: 450, completion_tokens: 280, total_tokens: 730 },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    )
  );
}

describe('Etapa 8.2 / Momento 3 (Lote M) — eBook Review -> AI Core Gateway (RBAC pré-créditos, Ownership & Observabilidade)', () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    mockState.authUserId = CREATOR_ID;
    mockState.session = { id: CREATOR_ID, roles: ['CREATOR'] };
    mockState.walletBalance = 30;
    mockState.walletConsumed = 0;
    mockState.getUserCalls = 0;
    mockState.writes = [];
    mockState.dbOps = [];
    mockState.operations.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetAiTelemetry();
    process.env = { ...origEnv };
  });

  it('1. Fluxo CREATOR (2 créditos) e ADMIN (0 créditos) via AiCoreGateway (EBOOK_REVIEW, preferLongFormCloud=true, maxTokens=5000) + 1 evento ACTUAL', async () => {
    process.env.GROQ_API_KEY = 'gsk_rev_ok';
    const gwSpy = vi.spyOn(AiCoreGateway, 'execute');
    mockGroqSuccess();

    const res = await POST(
      makeJsonRequest({
        ...VALID_REVIEW_BODY,
        productId: OWNED_PRODUCT_ID,
        projectId: OWNED_PROJECT_ID,
      })
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.generatedBy).toBe('GROQ_AI');
    expect(json.remainingCredits).toBe(28);
    expect(mockState.walletBalance).toBe(28);

    expect(gwSpy).toHaveBeenCalledTimes(1);
    const firstCall = gwSpy.mock.calls[0]!;
    const reqObj = firstCall[0] as Record<string, unknown>;
    expect(reqObj.module).toBe('ebook-studio');
    expect(reqObj.operation).toBe('EBOOK_REVIEW');
    expect(reqObj.temperature).toBe(0.45);
    expect(reqObj.maxTokens).toBe(5000);
    expect(reqObj.preferLongFormCloud).toBe(true);
    expect(firstCall[1].identity.authSource).toBe('SUPABASE_AUTH');
    expect(firstCall[1].creditsConsumed).toBe(2);

    const costEvents = mockState.writes.filter((w) => w.table === 'ai_usage_cost_events');
    expect(costEvents).toHaveLength(1);
    expect(costEvents[0]!.payload.user_id).toBe(CREATOR_ID);
    expect(costEvents[0]!.payload.product_id).toBe(OWNED_PRODUCT_ID);
    expect(costEvents[0]!.payload.project_id).toBe(OWNED_PROJECT_ID);
    expect(costEvents[0]!.payload.credits_consumed).toBe(2);
    expect(costEvents[0]!.payload.cost_status).toBe('ACTUAL');

    // ADMIN -> 0 créditos consumidos e bypass de ownership
    mockState.writes = [];
    mockState.session = { id: CREATOR_ID, roles: ['ADMIN'] };
    mockGroqSuccess();
    const rAdmin = await POST(
      makeJsonRequest({
        ...VALID_REVIEW_BODY,
        productId: FOREIGN_PRODUCT_ID,
      })
    );
    expect(rAdmin.status).toBe(200);
    const jAdmin = await rAdmin.json();
    expect(jAdmin.remainingCredits).toBe(999999);
    const adminCostEvents = mockState.writes.filter((w) => w.table === 'ai_usage_cost_events');
    expect(adminCostEvents).toHaveLength(1);
    expect(adminCostEvents[0]!.payload.credits_consumed).toBe(0);
  });

  it('2. Saldo insuficiente (402) rejeita sem chamada LLM e sem eventos de custo', async () => {
    mockState.walletBalance = 1; // REVIEW_OR_EXPAND exige 2
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    const res = await POST(makeJsonRequest(VALID_REVIEW_BODY));
    expect(res.status).toBe(402);
    const json = await res.json();
    expect(json.remainingCredits).toBe(1);
    expect(mockState.walletBalance).toBe(1);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(mockState.writes).toHaveLength(0);
  });

  it('3. Segurança: Auth cruzada (401), JSON/UUID inválidos (400), RBAC pré-créditos (403) e Ownership pré-créditos (403) sem debitar créditos nem chamar LLM', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    // Não autenticado -> 401
    mockState.authUserId = null;
    expect((await POST(makeJsonRequest(VALID_REVIEW_BODY))).status).toBe(401);
    expect(mockState.getUserCalls).toBe(1);

    // Sessão divergente -> 401
    mockState.authUserId = CREATOR_ID;
    mockState.session = { id: OTHER_USER_ID, roles: ['CREATOR'] };
    expect((await POST(makeJsonRequest(VALID_REVIEW_BODY))).status).toBe(401);

    // JSON malformado -> 400
    mockState.session = { id: CREATOR_ID, roles: ['CREATOR'] };
    const rBadJson = await POST(
      new Request('http://localhost/api/v1/ai-studio/ebook/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{malformed',
      })
    );
    expect(rBadJson.status).toBe(400);

    // UUID inválido -> 400
    expect((await POST(makeJsonRequest({ ...VALID_REVIEW_BODY, productId: 'bad-uuid' }))).status).toBe(400);

    // BUYER e AFFILIATE -> 403 ANTES de consumir créditos (saldo intacto em 30!)
    for (const deniedRole of ['BUYER', 'AFFILIATE'] as const) {
      mockState.session = { id: CREATOR_ID, roles: [deniedRole] };
      const r403 = await POST(
        makeJsonRequest({
          ...VALID_REVIEW_BODY,
          userId: OTHER_USER_ID,
          roles: ['ADMIN'],
        })
      );
      expect(r403.status).toBe(403);
      const j403 = await r403.json();
      expect(j403.code).toBe('AUTHORIZATION_ERROR');
    }

    // Ownership inválido de productId (produto de outro criador) -> 403 sem debitar créditos
    mockState.session = { id: CREATOR_ID, roles: ['CREATOR'] };
    const rForeignProd = await POST(
      makeJsonRequest({ ...VALID_REVIEW_BODY, productId: FOREIGN_PRODUCT_ID })
    );
    expect(rForeignProd.status).toBe(403);

    // Ownership inválido de projectId (projeto de outro utilizador) -> 403 sem debitar créditos
    const rForeignProj = await POST(
      makeJsonRequest({ ...VALID_REVIEW_BODY, projectId: FOREIGN_PROJECT_ID })
    );
    expect(rForeignProj.status).toBe(403);

    expect(mockState.walletBalance).toBe(30);
    expect(mockState.writes).toHaveLength(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('4. Fallback EDITORIAL_TEMPLATE_ENGINE apenas em UNAVAILABLE, TIMEOUT e resposta curta; 401/403/400/500 NUNCA acionam fallback e são sanitizados', async () => {
    // 1. PROVIDER_UNAVAILABLE -> fallback EDITORIAL_TEMPLATE_ENGINE
    process.env.GROQ_API_KEY = 'gsk_invalid';
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENROUTER_API_KEY;
    delete process.env.OPENAI_API_KEY;
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('Unauthorized', { status: 401 }));

    const rUnav = await POST(makeJsonRequest(VALID_REVIEW_BODY));
    expect(rUnav.status).toBe(200);
    const jUnav = await rUnav.json();
    expect(jUnav.generatedBy).toBe('EDITORIAL_TEMPLATE_ENGINE');
    expect(jUnav.polishedContent).toBe(VALID_REVIEW_BODY.content);

    // 2. PROVIDER_TIMEOUT -> fallback EDITORIAL_TEMPLATE_ENGINE
    vi.spyOn(AiCoreGateway, 'execute').mockRejectedValueOnce(
      new AiCoreError({ code: 'PROVIDER_TIMEOUT', internalDiagnostics: 'Timeout simulado' })
    );
    const rTimeout = await POST(makeJsonRequest(VALID_REVIEW_BODY));
    expect(rTimeout.status).toBe(200);
    expect((await rTimeout.json()).generatedBy).toBe('EDITORIAL_TEMPLATE_ENGINE');

    // 3. Resposta curta (<= 200 chars) -> fallback EDITORIAL_TEMPLATE_ENGINE
    vi.restoreAllMocks();
    process.env.GROQ_API_KEY = 'gsk_short';
    mockGroqSuccess('Texto curto demais.');
    const rShort = await POST(makeJsonRequest(VALID_REVIEW_BODY));
    expect(rShort.status).toBe(200);
    expect((await rShort.json()).generatedBy).toBe('EDITORIAL_TEMPLATE_ENGINE');

    // 4. 401, 403, POLICY_VIOLATION (400) e 500 -> NUNCA acionam fallback e são sanitizados
    for (const [err, expectedStatus, expectedCode] of [
      [new AiCoreError({ code: 'AUTHENTICATION_ERROR' }), 401, 'AUTHENTICATION_ERROR'],
      [new AiCoreError({ code: 'AUTHORIZATION_ERROR' }), 403, 'AUTHORIZATION_ERROR'],
      [new AiCoreError({ code: 'POLICY_VIOLATION', internalDiagnostics: 'Bloqueado' }), 400, 'POLICY_VIOLATION'],
      [new Error('Crash gsk_secret_rev_999\n    at secret_rev.ts:55'), 500, 'INTERNAL_ERROR'],
    ] as const) {
      vi.spyOn(AiCoreGateway, 'execute').mockRejectedValueOnce(err);
      const rErr = await POST(makeJsonRequest(VALID_REVIEW_BODY));
      expect(rErr.status).toBe(expectedStatus);
      const jErr = await rErr.json();
      expect(jErr.polishedContent).toBeUndefined();
      expect(jErr.code).toBe(expectedCode);
      expect(jErr.error).not.toContain('gsk_secret');
      expect(jErr.error).not.toContain('secret_rev.ts');
    }
  });

  it('5. Integridade financeira (zero escritas no Ledger/pagamentos) e retrocompatibilidade do caminho legado', async () => {
    process.env.GROQ_API_KEY = 'gsk_rev_fin';
    mockGroqSuccess();

    await POST(makeJsonRequest(VALID_REVIEW_BODY));
    expect(
      mockState.dbOps.filter((op) =>
        /ledger|order|payment|offer|price|withdrawal|refund/i.test(op.target)
      )
    ).toHaveLength(0);
    expect(AI_PLANS.find((p) => p.id === 'PRO')?.priceAoa).toBe(9900);
    expect(AI_OPERATION_COSTS.REVIEW_OR_EXPAND).toBe(2);

    // Caminho legado sem executeLlm
    vi.restoreAllMocks();
    const fetchSpy = mockGroqSuccess();
    const legacy = await WhiteboardService.reviewAndPolishChapter({
      ...VALID_REVIEW_BODY,
      groqApiKey: 'gsk_legacy_rev',
    });
    expect(legacy.generatedBy).toBe('GROQ_AI');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('6. Subfase M3: compensação em PROVIDER_UNAVAILABLE, UNKNOWN sem compensação em PROVIDER_TIMEOUT, replay em cache e 409 IDEMPOTENCY_CONFLICT', async () => {
    // 1. PROVIDER_UNAVAILABLE -> devolve os 2 créditos (saldo volta a 30)
    vi.spyOn(AiCoreGateway, 'execute').mockRejectedValueOnce(
      new AiCoreError({ code: 'PROVIDER_UNAVAILABLE', internalDiagnostics: '503 upstream' })
    );
    const rUnav = await POST(makeJsonRequest(VALID_REVIEW_BODY, { 'x-idempotency-key': 'm3-unav-key-01' }));
    expect(rUnav.status).toBe(200);
    const jUnav = await rUnav.json();
    expect(jUnav.creditsCompensated).toBe(true);
    expect(jUnav.remainingCredits).toBe(30);
    expect(mockState.walletBalance).toBe(30);

    // 2. PROVIDER_TIMEOUT -> marca UNKNOWN e NÃO compensa automaticamente (saldo fica 28)
    vi.spyOn(AiCoreGateway, 'execute').mockRejectedValueOnce(
      new AiCoreError({ code: 'PROVIDER_TIMEOUT', internalDiagnostics: 'timeout 45s' })
    );
    const rTo = await POST(makeJsonRequest(VALID_REVIEW_BODY, { 'x-idempotency-key': 'm3-timeout-key-01' }));
    expect(rTo.status).toBe(200);
    const jTo = await rTo.json();
    expect(jTo.creditsCompensated).toBe(false);
    expect(jTo.remainingCredits).toBe(28);
    expect(mockState.walletBalance).toBe(28);

    // 3. Sucesso + Replay com a mesma chave devolve cache sem cobrar nem chamar LLM
    process.env.GROQ_API_KEY = 'gsk_m3_ok';
    const gwSpy = vi.spyOn(AiCoreGateway, 'execute');
    mockGroqSuccess();
    const rOk = await POST(makeJsonRequest(VALID_REVIEW_BODY, { 'x-idempotency-key': 'm3-cache-key-01' }));
    expect(rOk.status).toBe(200);
    expect(mockState.walletBalance).toBe(26);
    expect(gwSpy).toHaveBeenCalledTimes(1);

    const rReplay = await POST(makeJsonRequest(VALID_REVIEW_BODY, { 'x-idempotency-key': 'm3-cache-key-01' }));
    expect(rReplay.status).toBe(200);
    const jReplay = await rReplay.json();
    expect(jReplay.cachedReplay).toBe(true);
    expect(mockState.walletBalance).toBe(26);
    expect(gwSpy).toHaveBeenCalledTimes(1);

    // 4. Conflito de idempotência (mesma chave + conteúdo diferente) -> 409
    const rConflict = await POST(
      makeJsonRequest(
        { ...VALID_REVIEW_BODY, bookTitle: 'Outro Livro Completamente Diferente' },
        { 'x-idempotency-key': 'm3-cache-key-01' }
      )
    );
    expect(rConflict.status).toBe(409);
    expect((await rConflict.json()).code).toBe('IDEMPOTENCY_CONFLICT');

    // 5. Chave inválida no cabeçalho -> 400
    expect((await POST(makeJsonRequest(VALID_REVIEW_BODY, { 'x-idempotency-key': 'short' }))).status).toBe(400);
    expect((await POST(makeJsonRequest(VALID_REVIEW_BODY, { 'x-idempotency-key': 'ephemeral:123456' }))).status).toBe(400);
  });
});
