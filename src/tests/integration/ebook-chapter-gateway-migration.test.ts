import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AiCoreError } from '@/modules/ai-core';

const mockGetUser = vi.fn();
const mockGetCurrentSession = vi.fn();
const mockGatewayExecute = vi.fn();
const mockAdminFrom = vi.fn();
const mockAdminRpc = vi.fn();

const mockAdminClient = {
  from: (...args: unknown[]) => mockAdminFrom(...args),
  rpc: (...args: unknown[]) => mockAdminRpc(...args),
};

vi.mock('@/core/database/supabase-server', () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
  })),
}));

vi.mock('@/core/database/supabase-admin', () => ({
  getAdminOrFallbackClient: vi.fn(() => mockAdminClient),
}));

vi.mock('@/modules/auth/auth-service', () => ({
  AuthService: vi.fn().mockImplementation(() => ({
    getCurrentSession: mockGetCurrentSession,
  })),
}));

vi.mock('@/modules/ai-core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/modules/ai-core')>();
  return {
    ...actual,
    AiCoreGateway: {
      ...actual.AiCoreGateway,
      execute: (...args: unknown[]) => mockGatewayExecute(...args),
    },
  };
});

import { POST } from '@/app/api/v1/ai-studio/ebook/chapter/route';

const CREATOR_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_USER_ID = '22222222-2222-4222-8222-222222222222';
const PRODUCT_ID = '33333333-3333-4333-8333-333333333333';
const PROJECT_ID = '44444444-4444-4444-8444-444444444444';

const VALID_BODY = {
  bookTitle: 'Domínio de Vendas Digitais em Angola',
  topic: 'Estratégias de vendas digitais e funis de conversão no mercado angolano',
  chapterNumber: 1,
  totalChapters: 5,
  chapterTitle: 'Fundamentos da Conversão em Kwanza',
  minWordsPerChapter: 1500,
  language: 'pt-AO',
  marketPreset: 'ANGOLA_AOA',
};

const LONG_CHAPTER_TEXT = `## Fundamentos da Conversão em Kwanza\n\n${Array.from(
  { length: 220 },
  (_, i) => `Parágrafo ${i + 1} com conteúdo editorial prático, profundo e aplicável para produtores angolanos.`
).join(' ')}`;

function makeRequest(body: unknown, headers: Record<string, string> = {}) {
  return new Request('http://localhost:2009/api/v1/ai-studio/ebook/chapter', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

describe('Lote N — POST /api/v1/ai-studio/ebook/chapter -> AiCoreGateway (EBOOK_CHAPTER) + Ciclo Atómico', () => {
  let walletBalance = 30;
  let opStore = new Map<
    string,
    {
      operation_id: string;
      status: string;
      request_hash: string;
      result_payload: Record<string, unknown> | null;
      cost_credits: number;
    }
  >();

  beforeEach(() => {
    vi.clearAllMocks();
    walletBalance = 30;
    opStore = new Map();

    mockGetUser.mockResolvedValue({ data: { user: { id: CREATOR_ID } } });
    mockGetCurrentSession.mockResolvedValue({ id: CREATOR_ID, roles: ['CREATOR'] });

    mockAdminFrom.mockImplementation((table: string) => ({
      select: () => ({
        eq: (_col: string, id: string) => ({
          maybeSingle: async () => {
            if (table === 'products') {
              return { data: { id, creator_id: CREATOR_ID }, error: null };
            }
            if (table === 'ai_studio_projects') {
              return { data: { id, user_id: CREATOR_ID }, error: null };
            }
            return { data: null, error: null };
          },
        }),
      }),
    }));

    mockAdminRpc.mockImplementation(async (fn: string, params: Record<string, unknown>) => {
      if (fn === 'consume_ai_credits_atomic') {
        const key = String(params.p_idempotency_key);
        const hash = String(params.p_request_hash ?? '');
        const cost = Number(params.p_cost ?? 5);
        const existing = opStore.get(key);
        if (existing) {
          if (existing.request_hash !== hash) {
            return {
              data: [
                {
                  outcome: 'IDEMPOTENCY_CONFLICT',
                  allowed: false,
                  operation_id: existing.operation_id,
                  operation_status: existing.status,
                  balance_credits: walletBalance,
                  result_payload: null,
                },
              ],
              error: null,
            };
          }
          return {
            data: [
              {
                outcome: 'ALREADY_EXISTS',
                allowed: existing.status === 'SUCCEEDED',
                operation_id: existing.operation_id,
                operation_status: existing.status,
                balance_credits: walletBalance,
                result_payload: existing.result_payload,
              },
            ],
            error: null,
          };
        }

        if (walletBalance < cost) {
          return {
            data: [
              {
                outcome: 'INSUFFICIENT_CREDITS',
                allowed: false,
                operation_id: null,
                operation_status: null,
                balance_credits: walletBalance,
                result_payload: null,
              },
            ],
            error: null,
          };
        }

        walletBalance -= cost;
        const opId = `op-${opStore.size + 1}`;
        opStore.set(key, {
          operation_id: opId,
          status: 'DEBITED',
          request_hash: hash,
          result_payload: null,
          cost_credits: cost,
        });
        return {
          data: [
            {
              outcome: 'DEBIT_CREATED',
              operation_id: opId,
              operation_status: 'DEBITED',
              debit_transaction_id: `tx_${opId}`,
              balance_credits: walletBalance,
              total_consumed: 30 - walletBalance,
              result_payload: null,
            },
          ],
          error: null,
        };
      }

      if (fn === 'transition_ai_credit_operation_state') {
        const opId = String(params.p_operation_id);
        const nextStatus = String(params.p_next_status);
        for (const op of opStore.values()) {
          if (op.operation_id === opId) {
            const prev = op.status;
            op.status = nextStatus;
            if (params.p_result_payload) {
              op.result_payload = params.p_result_payload as Record<string, unknown>;
            }
            return {
              data: [{ outcome: 'TRANSITIONED', operation_id: opId, previous_status: prev, current_status: nextStatus }],
              error: null,
            };
          }
        }
        return { data: [{ outcome: 'NOT_FOUND' }], error: null };
      }

      if (fn === 'compensate_ai_credits_atomic') {
        const key = String(params.p_idempotency_key ?? '');
        const op = opStore.get(key);
        if (!op || op.status !== 'FAILED') {
          return { data: [{ outcome: 'NOT_ELIGIBLE', balance_credits: walletBalance }], error: null };
        }
        walletBalance += op.cost_credits;
        op.status = 'COMPENSATED';
        return {
          data: [
            {
              outcome: 'COMPENSATED',
              operation_id: op.operation_id,
              operation_status: 'COMPENSATED',
              compensation_transaction_id: `comp_${op.operation_id}`,
              refunded_credits: op.cost_credits,
              balance_credits: walletBalance,
              total_consumed: 30 - walletBalance,
            },
          ],
          error: null,
        };
      }

      return { data: null, error: { message: `Unknown RPC ${fn}` } };
    });
  });

  it('1. Rejeita unauthenticated (401), sessão divergente (401), BUYER/AFFILIATE (403) e ownership alheio (403) antes de debitar créditos ou chamar Gateway', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: null } });
    expect((await POST(makeRequest(VALID_BODY))).status).toBe(401);

    mockGetCurrentSession.mockResolvedValueOnce({ id: OTHER_USER_ID, roles: ['CREATOR'] });
    expect((await POST(makeRequest(VALID_BODY))).status).toBe(401);

    mockGetCurrentSession.mockResolvedValueOnce({ id: CREATOR_ID, roles: ['BUYER'] });
    expect((await POST(makeRequest(VALID_BODY))).status).toBe(403);

    mockGetCurrentSession.mockResolvedValueOnce({ id: CREATOR_ID, roles: ['AFFILIATE'] });
    expect((await POST(makeRequest(VALID_BODY))).status).toBe(403);

    mockAdminFrom.mockImplementationOnce(() => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: { id: PRODUCT_ID, creator_id: OTHER_USER_ID }, error: null }),
        }),
      }),
    }));
    expect((await POST(makeRequest({ ...VALID_BODY, productId: PRODUCT_ID }))).status).toBe(403);

    expect(mockAdminRpc).not.toHaveBeenCalled();
    expect(mockGatewayExecute).not.toHaveBeenCalled();
  });

  it('2. Rejeita JSON malformado (400), payload inválido (400) e X-Idempotency-Key inválido/ephemeral (400)', async () => {
    expect((await POST(makeRequest('{bad-json'))).status).toBe(400);
    expect((await POST(makeRequest({ bookTitle: 'x' }))).status).toBe(400);
    expect((await POST(makeRequest(VALID_BODY, { 'x-idempotency-key': 'short' }))).status).toBe(400);
    expect((await POST(makeRequest(VALID_BODY, { 'x-idempotency-key': 'ephemeral:12345678' }))).status).toBe(400);
    expect(mockGatewayExecute).not.toHaveBeenCalled();
  });

  it('3. Executa via AiCoreGateway (EBOOK_CHAPTER), credita 1 única vez entre Pass 1 e Pass 2, marca SUCCEEDED e suporta replay em cache + conflito 409', async () => {
    mockGatewayExecute
      .mockResolvedValueOnce({
        content: '## Parte 1\n\nTexto inicial curto para acionar Pass 2.',
        provider: 'GROQ',
        model: 'openai/gpt-oss-120b',
      })
      .mockResolvedValueOnce({
        content: LONG_CHAPTER_TEXT,
        provider: 'GROQ',
        model: 'openai/gpt-oss-120b',
      });

    const key = 'lote_n_chap_ok_001';
    const res1 = await POST(
      makeRequest({ ...VALID_BODY, productId: PRODUCT_ID, projectId: PROJECT_ID }, { 'x-idempotency-key': key })
    );
    expect(res1.status).toBe(200);
    const j1 = await res1.json();
    expect(j1.success).toBe(true);
    expect(j1.generatedBy).toBe('GROQ_AI');
    expect(j1.remainingCredits).toBe(25);
    expect(j1.creditsCompensated).toBe(false);

    // Gateway chamado 2x (Pass 1 + Pass 2), mas creditsConsumed=5 só no Pass 1 e 0 no Pass 2
    expect(mockGatewayExecute).toHaveBeenCalledTimes(2);
    expect(mockGatewayExecute.mock.calls[0][0].operation).toBe('EBOOK_CHAPTER');
    expect(mockGatewayExecute.mock.calls[0][1].creditsConsumed).toBe(5);
    expect(mockGatewayExecute.mock.calls[0][1].identity.authSource).toBe('SUPABASE_AUTH');
    expect(mockGatewayExecute.mock.calls[1][1].creditsConsumed).toBe(0);

    // Replay idempotente -> devolve cache sem chamar Gateway novamente
    const res2 = await POST(
      makeRequest({ ...VALID_BODY, productId: PRODUCT_ID, projectId: PROJECT_ID }, { 'x-idempotency-key': key })
    );
    expect(res2.status).toBe(200);
    const j2 = await res2.json();
    expect(j2.cachedReplay).toBe(true);
    expect(j2.remainingCredits).toBe(25);
    expect(mockGatewayExecute).toHaveBeenCalledTimes(2);

    // Mesma chave com payload diferente -> 409 IDEMPOTENCY_CONFLICT
    const resConflict = await POST(
      makeRequest({ ...VALID_BODY, chapterTitle: 'Outro Título' }, { 'x-idempotency-key': key })
    );
    expect(resConflict.status).toBe(409);
  });

  it('4. PROVIDER_UNAVAILABLE devolve 503 e compensa atomicamente os 5 créditos (30 -> 25 -> 30)', async () => {
    mockGatewayExecute.mockRejectedValueOnce(
      new AiCoreError({ code: 'PROVIDER_UNAVAILABLE', internalDiagnostics: '503 groq' })
    );

    const key = 'lote_n_chap_comp_001';
    const res = await POST(makeRequest(VALID_BODY, { 'x-idempotency-key': key }));
    expect(res.status).toBe(503);
    const json = await res.json();
    expect(json.creditsCompensated).toBe(true);
    expect(json.remainingCredits).toBe(30);
    expect(opStore.get(key)?.status).toBe('COMPENSATED');
  });

  it('5. PROVIDER_TIMEOUT devolve 503, marca UNKNOWN e NUNCA compensa automaticamente os créditos', async () => {
    mockGatewayExecute.mockRejectedValueOnce(
      new AiCoreError({ code: 'PROVIDER_TIMEOUT', internalDiagnostics: '55s timeout' })
    );

    const key = 'lote_n_chap_to_001';
    const res = await POST(makeRequest(VALID_BODY, { 'x-idempotency-key': key }));
    expect(res.status).toBe(503);
    const json = await res.json();
    expect(json.creditsCompensated).toBe(false);
    expect(json.remainingCredits).toBe(25);
    expect(opStore.get(key)?.status).toBe('UNKNOWN');
  });

  it('6. Erros de segurança/política (AUTHORIZATION_ERROR) NÃO accionam fallback 503 e devolvem 403', async () => {
    mockGatewayExecute.mockRejectedValueOnce(
      new AiCoreError({ code: 'AUTHORIZATION_ERROR', internalDiagnostics: 'RBAC denied in gateway' })
    );

    const res = await POST(makeRequest(VALID_BODY, { 'x-idempotency-key': 'lote_n_chap_sec_001' }));
    expect(res.status).toBe(403);
  });
});
