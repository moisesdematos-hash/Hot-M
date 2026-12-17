import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AiCoreError } from '@/modules/ai-core';

const mockGetUser = vi.fn();
const mockGetCurrentSession = vi.fn();
const mockGatewayExecute = vi.fn();
const mockStorageUpload = vi.fn();
const mockAdminFrom = vi.fn();
const mockAdminRpc = vi.fn();

const mockAdminClient = {
  from: (...args: unknown[]) => mockAdminFrom(...args),
  rpc: (...args: unknown[]) => mockAdminRpc(...args),
  storage: {
    createBucket: vi.fn(async () => ({ data: null, error: null })),
    from: vi.fn(() => ({
      upload: (...args: unknown[]) => mockStorageUpload(...args),
    })),
  },
};

vi.mock('@/core/database/supabase-server', () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    storage: mockAdminClient.storage,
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

vi.mock('@/modules/products/commercial-readiness', () => ({
  CommercialReadinessService: vi.fn().mockImplementation(() => ({
    evaluate: vi.fn(async () => ({ status: 'PRONTO', checks: [] })),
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

import { POST } from '@/app/api/v1/ai-studio/auto-prepare-product/route';

const CREATOR_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_USER_ID = '22222222-2222-4222-8222-222222222222';
const PRODUCT_ID = '33333333-3333-4333-8333-333333333333';

const VALID_SALES_COPY_JSON = JSON.stringify({
  headline: 'Domine Finanças PME em Angola',
  subheadline: 'Template completo com controlo em Kwanza',
  ctaText: 'Comprar Agora',
  benefits: ['B1', 'B2', 'B3', 'B4', 'B5'],
  faq: [{ question: 'Como recebo?', answer: 'Acesso imediato.' }],
});

const VALID_TEMPLATE_JSON = JSON.stringify({
  summary: 'Template comercial pronto.',
  rawContent: '# Template PME Angola\n\nConteúdo completo e estruturado com mais de quarenta caracteres para validação.',
  sections: [{ name: 'Caixa', purpose: 'Controlo em AOA' }],
  buyerSetupSteps: ['Duplicar'],
});

function makeRequest(body: unknown, headers: Record<string, string> = {}) {
  return new Request('http://localhost:2009/api/v1/ai-studio/auto-prepare-product', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

describe('Lote P — POST /api/v1/ai-studio/auto-prepare-product -> AiCoreGateway (ASSISTANT_PREPARE) + Ciclo Atómico', () => {
  let walletBalance = 30;
  let productRow: Record<string, unknown>;
  let salesPageRow: Record<string, unknown> | null;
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
    salesPageRow = null;
    productRow = {
      id: PRODUCT_ID,
      title: '[Template] Painel Financeiro PME',
      slug: 'template-painel-financeiro',
      description: 'Planilha e workspace para PMEs em Luanda',
      creator_id: CREATOR_ID,
      product_type: 'TEMPLATE',
      cover_image_url: null,
      asset_file_url: null,
    };

    mockGetUser.mockResolvedValue({ data: { user: { id: CREATOR_ID } } });
    mockGetCurrentSession.mockResolvedValue({ id: CREATOR_ID, roles: ['CREATOR'], fullName: 'Produtor Teste' });
    mockStorageUpload.mockResolvedValue({ data: { path: 'ebooks/ok.html' }, error: null });

    mockAdminFrom.mockImplementation((table: string) => {
      if (table === 'products') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: productRow, error: null }),
            }),
          }),
          update: () => ({
            eq: async () => ({ error: null }),
          }),
        };
      }
      if (table === 'product_sales_pages') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: salesPageRow, error: null }),
            }),
          }),
          upsert: () => ({
            select: () => ({
              single: async () => ({
                data: {
                  id: 'sp-1',
                  product_id: PRODUCT_ID,
                  headline: 'H',
                  subheadline: 'S',
                  cta_text: 'CTA',
                  accent_color: '#ea580c',
                  guarantee_days: 7,
                  benefits: [],
                  faq: [],
                  is_published: true,
                },
                error: null,
              }),
            }),
          }),
        };
      }
      return {
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
        insert: async () => ({ error: null }),
      };
    });

    mockAdminRpc.mockImplementation(async (fn: string, params: Record<string, unknown>) => {
      if (fn === 'consume_ai_credits_atomic') {
        const key = String(params.p_idempotency_key);
        const hash = String(params.p_request_hash ?? '');
        const cost = Number(params.p_cost ?? 15);
        const existing = opStore.get(key);
        if (existing) {
          if (existing.request_hash !== hash) {
            return {
              data: [
                {
                  outcome: 'IDEMPOTENCY_CONFLICT',
                  operation_id: existing.operation_id,
                  operation_status: existing.status,
                  balance_credits: walletBalance,
                  total_consumed: 30 - walletBalance,
                },
              ],
              error: null,
            };
          }
          return {
            data: [
              {
                outcome: 'ALREADY_EXISTS',
                operation_id: existing.operation_id,
                operation_status: existing.status,
                debit_transaction_id: `tx_${existing.operation_id}`,
                balance_credits: walletBalance,
                total_consumed: 30 - walletBalance,
                result_payload: existing.result_payload,
              },
            ],
            error: null,
          };
        }
        if (walletBalance < cost) {
          return {
            data: [{ outcome: 'INSUFFICIENT_CREDITS', balance_credits: walletBalance, total_consumed: 30 - walletBalance }],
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
            if (params.p_result_payload) op.result_payload = params.p_result_payload as Record<string, unknown>;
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

  it('1. Rejeita unauthenticated (401), BUYER (403) e produto de outro criador (403) antes de debitar créditos', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: null } });
    expect((await POST(makeRequest({ productId: PRODUCT_ID }))).status).toBe(401);

    mockGetCurrentSession.mockResolvedValueOnce({ id: CREATOR_ID, roles: ['BUYER'] });
    expect((await POST(makeRequest({ productId: PRODUCT_ID }))).status).toBe(403);

    productRow.creator_id = OTHER_USER_ID;
    expect((await POST(makeRequest({ productId: PRODUCT_ID }))).status).toBe(403);

    expect(mockAdminRpc).not.toHaveBeenCalled();
    expect(mockGatewayExecute).not.toHaveBeenCalled();
  });

  it('2. Produto já preparado (force=false) devolve skipped=true sem debitar créditos nem chamar Gateway', async () => {
    productRow.asset_file_url = 'ebooks/existing.html';
    salesPageRow = { id: 'sp-1', is_published: true };

    const res = await POST(makeRequest({ productId: PRODUCT_ID, force: false }));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.skipped).toBe(true);
    expect(mockAdminRpc).not.toHaveBeenCalled();
    expect(mockGatewayExecute).not.toHaveBeenCalled();
  });

  it('3. Executa todas as etapas via AiCoreGateway (ASSISTANT_PREPARE), contabiliza 15 créditos 1x, faz replay em cache e rejeita conflito 409', async () => {
    mockGatewayExecute
      .mockResolvedValueOnce({ content: VALID_SALES_COPY_JSON, provider: 'GROQ', model: 'openai/gpt-oss-120b' })
      .mockResolvedValueOnce({ content: VALID_TEMPLATE_JSON, provider: 'GROQ', model: 'openai/gpt-oss-120b' });

    const key = 'lote_p_prep_ok_001';
    const res1 = await POST(makeRequest({ productId: PRODUCT_ID }, { 'x-idempotency-key': key }));
    expect(res1.status).toBe(200);
    const j1 = await res1.json();
    expect(j1.success).toBe(true);
    expect(j1.deliverableKind).toBe('TEMPLATE');
    expect(j1.remainingCredits).toBe(15);

    expect(mockGatewayExecute).toHaveBeenCalledTimes(2);
    expect(mockGatewayExecute.mock.calls[0][0].operation).toBe('ASSISTANT_PREPARE');
    expect(mockGatewayExecute.mock.calls[0][1].creditsConsumed).toBe(15);
    expect(mockGatewayExecute.mock.calls[1][1].creditsConsumed).toBe(0);

    // Replay idempotente
    const res2 = await POST(makeRequest({ productId: PRODUCT_ID }, { 'x-idempotency-key': key }));
    expect(res2.status).toBe(200);
    const j2 = await res2.json();
    expect(j2.cachedReplay).toBe(true);
    expect(mockGatewayExecute).toHaveBeenCalledTimes(2);

    // Conflito 409
    const resConflict = await POST(makeRequest({ productId: PRODUCT_ID, force: true }, { 'x-idempotency-key': key }));
    expect(resConflict.status).toBe(409);
  });

  it('4. Falha no Storage upload após débito compensa atomicamente os 15 créditos (30 -> 15 -> 30)', async () => {
    mockGatewayExecute
      .mockResolvedValueOnce({ content: VALID_SALES_COPY_JSON, provider: 'GROQ', model: 'openai/gpt-oss-120b' })
      .mockResolvedValueOnce({ content: VALID_TEMPLATE_JSON, provider: 'GROQ', model: 'openai/gpt-oss-120b' });
    mockStorageUpload.mockResolvedValueOnce({ data: null, error: { message: 'bucket full' } });

    const key = 'lote_p_storage_fail_001';
    const res = await POST(makeRequest({ productId: PRODUCT_ID }, { 'x-idempotency-key': key }));
    expect(res.status).toBe(500);
    const json = await res.json();
    expect(json.creditsCompensated).toBe(true);
    expect(json.remainingCredits).toBe(30);
    expect(opStore.get(key)?.status).toBe('COMPENSATED');
  });

  it('5. PROVIDER_UNAVAILABLE em todas as etapas compensa os 15 créditos; PROVIDER_TIMEOUT marca UNKNOWN sem compensação', async () => {
    mockGatewayExecute
      .mockRejectedValueOnce(new AiCoreError({ code: 'PROVIDER_UNAVAILABLE', internalDiagnostics: '503' }))
      .mockRejectedValueOnce(new AiCoreError({ code: 'PROVIDER_UNAVAILABLE', internalDiagnostics: '503' }));

    const keyComp = 'lote_p_unavail_001';
    const resComp = await POST(makeRequest({ productId: PRODUCT_ID }, { 'x-idempotency-key': keyComp }));
    expect(resComp.status).toBe(200);
    const jComp = await resComp.json();
    expect(jComp.creditsCompensated).toBe(true);
    expect(jComp.remainingCredits).toBe(30);
    expect(opStore.get(keyComp)?.status).toBe('COMPENSATED');

    mockGatewayExecute
      .mockRejectedValueOnce(new AiCoreError({ code: 'PROVIDER_TIMEOUT', internalDiagnostics: 'timeout' }))
      .mockRejectedValueOnce(new AiCoreError({ code: 'PROVIDER_TIMEOUT', internalDiagnostics: 'timeout' }));

    const keyTo = 'lote_p_timeout_001';
    const resTo = await POST(makeRequest({ productId: PRODUCT_ID }, { 'x-idempotency-key': keyTo }));
    expect(resTo.status).toBe(200);
    const jTo = await resTo.json();
    expect(jTo.creditsCompensated).toBe(false);
    expect(jTo.remainingCredits).toBe(15);
    expect(opStore.get(keyTo)?.status).toBe('UNKNOWN');
  });
});
