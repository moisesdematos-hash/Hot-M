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

import { POST } from '@/app/api/v1/ai-studio/template-agent/route';

const CREATOR_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_USER_ID = '22222222-2222-4222-8222-222222222222';
const PRODUCT_ID = '33333333-3333-4333-8333-333333333333';

const TEMPLATE_BODY = {
  kind: 'TEMPLATE' as const,
  title: 'Painel Financeiro PME Angola',
  niche: 'Gestão Financeira em Kwanza',
  format: 'NOTION_WORKSPACE' as const,
  language: 'pt-AO' as const,
};

const AGENT_BODY = {
  kind: 'AI_AGENT' as const,
  title: 'Consultor Vendas Multicaixa',
  niche: 'Infoprodutos Angola',
  channel: 'WhatsApp Business',
  language: 'pt-AO' as const,
};

const VALID_TEMPLATE_JSON = JSON.stringify({
  summary: 'Workspace completo para gestão financeira diária em AOA.',
  rawContent:
    '# Painel Financeiro PME Angola\n\n## Controlo Diário\n| Data | Receita (Kz) | Despesa (Kz) | Lucro |\n| --- | --- | --- | --- |\n| 01/04 | 150.000 | 45.000 | 105.000 |',
  sections: [{ name: 'Fluxo de Caixa', purpose: 'Acompanhar entradas e saídas em Kz' }],
  buyerSetupSteps: ['Duplicar workspace', 'Inserir saldo inicial'],
});

const VALID_AGENT_JSON = JSON.stringify({
  summary: 'Agente comercial 24/7 para conversão via Multicaixa Express.',
  systemPrompt:
    'Você é o Consultor Vendas Multicaixa, especialista oficial em infoprodutos em Angola com foco em atendimento consultivo e conversão segura.',
  skills: [
    {
      name: 'qualificar_lead',
      trigger: 'Primeiro contacto',
      inputs: ['nome', 'objetivo'],
      steps: ['Saudar', 'Qualificar'],
      outputFormat: 'Resumo estruturado',
    },
  ],
  sampleDialogues: [{ customer: 'Aceitam Multicaixa?', agent: 'Sim, Multicaixa Express e Referência.' }],
  buyerSetupSteps: ['Copiar System Prompt', 'Configurar webhook'],
});

function makeRequest(body: unknown, headers: Record<string, string> = {}) {
  return new Request('http://localhost:2009/api/v1/ai-studio/template-agent', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

describe('Lote O — POST /api/v1/ai-studio/template-agent -> AiCoreGateway (TEMPLATE_GENERATION) + Ciclo Atómico', () => {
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
            if (table === 'products') return { data: { id, creator_id: CREATOR_ID }, error: null };
            if (table === 'ai_studio_projects') return { data: { id, user_id: CREATOR_ID }, error: null };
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

  it('1. Rejeita unauthenticated (401), sessão divergente (401), BUYER/AFFILIATE (403) e ownership alheio (403)', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: null } });
    expect((await POST(makeRequest(TEMPLATE_BODY))).status).toBe(401);

    mockGetCurrentSession.mockResolvedValueOnce({ id: OTHER_USER_ID, roles: ['CREATOR'] });
    expect((await POST(makeRequest(TEMPLATE_BODY))).status).toBe(401);

    mockGetCurrentSession.mockResolvedValueOnce({ id: CREATOR_ID, roles: ['BUYER'] });
    expect((await POST(makeRequest(TEMPLATE_BODY))).status).toBe(403);

    mockAdminFrom.mockImplementationOnce(() => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: { id: PRODUCT_ID, creator_id: OTHER_USER_ID }, error: null }),
        }),
      }),
    }));
    expect((await POST(makeRequest({ ...TEMPLATE_BODY, productId: PRODUCT_ID }))).status).toBe(403);

    expect(mockAdminRpc).not.toHaveBeenCalled();
    expect(mockGatewayExecute).not.toHaveBeenCalled();
  });

  it('2. Gera TEMPLATE e AI_AGENT via AiCoreGateway (TEMPLATE_GENERATION), debita 5 créditos, faz replay em cache e rejeita conflito 409', async () => {
    mockGatewayExecute
      .mockResolvedValueOnce({ content: VALID_TEMPLATE_JSON, provider: 'GROQ', model: 'openai/gpt-oss-120b' })
      .mockResolvedValueOnce({ content: VALID_AGENT_JSON, provider: 'GROQ', model: 'openai/gpt-oss-120b' });

    const keyT = 'lote_o_tmpl_ok_001';
    const resT = await POST(makeRequest(TEMPLATE_BODY, { 'x-idempotency-key': keyT }));
    expect(resT.status).toBe(200);
    const jT = await resT.json();
    expect(jT.asset.kind).toBe('TEMPLATE');
    expect(jT.asset.generatedBy).toBe('GROQ_AI');
    expect(jT.remainingCredits).toBe(25);
    expect(mockGatewayExecute.mock.calls[0][0].operation).toBe('TEMPLATE_GENERATION');
    expect(mockGatewayExecute.mock.calls[0][1].identity.authSource).toBe('SUPABASE_AUTH');

    // Replay em cache
    const resReplay = await POST(makeRequest(TEMPLATE_BODY, { 'x-idempotency-key': keyT }));
    expect(resReplay.status).toBe(200);
    const jReplay = await resReplay.json();
    expect(jReplay.cachedReplay).toBe(true);
    expect(jReplay.asset.kind).toBe('TEMPLATE');
    expect(mockGatewayExecute).toHaveBeenCalledTimes(1);

    // Conflito 409
    const resConflict = await POST(makeRequest({ ...TEMPLATE_BODY, title: 'Outro Nome' }, { 'x-idempotency-key': keyT }));
    expect(resConflict.status).toBe(409);

    // AI_AGENT
    const resA = await POST(makeRequest(AGENT_BODY, { 'x-idempotency-key': 'lote_o_agent_ok_001' }));
    expect(resA.status).toBe(200);
    const jA = await resA.json();
    expect(jA.asset.kind).toBe('AI_AGENT');
    expect(jA.asset.generatedBy).toBe('GROQ_AI');
    expect(jA.remainingCredits).toBe(20);
  });

  it('3. PROVIDER_UNAVAILABLE activa fallback determinístico e compensa atomicamente os 5 créditos', async () => {
    mockGatewayExecute.mockRejectedValueOnce(
      new AiCoreError({ code: 'PROVIDER_UNAVAILABLE', internalDiagnostics: '503 upstream' })
    );

    const key = 'lote_o_comp_001';
    const res = await POST(makeRequest(TEMPLATE_BODY, { 'x-idempotency-key': key }));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.asset.generatedBy).toBe('HOTM_BUILDER_ENGINE');
    expect(json.creditsCompensated).toBe(true);
    expect(json.remainingCredits).toBe(30);
    expect(opStore.get(key)?.status).toBe('COMPENSATED');
  });

  it('4. PROVIDER_TIMEOUT marca UNKNOWN e NUNCA compensa automaticamente', async () => {
    mockGatewayExecute.mockRejectedValueOnce(
      new AiCoreError({ code: 'PROVIDER_TIMEOUT', internalDiagnostics: '55s timeout' })
    );

    const key = 'lote_o_to_001';
    const res = await POST(makeRequest(AGENT_BODY, { 'x-idempotency-key': key }));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.asset.generatedBy).toBe('HOTM_BUILDER_ENGINE');
    expect(json.creditsCompensated).toBe(false);
    expect(json.remainingCredits).toBe(25);
    expect(opStore.get(key)?.status).toBe('UNKNOWN');
  });

  it('5. Erros de segurança (AUTHORIZATION_ERROR) NÃO accionam fallback e devolvem 403', async () => {
    mockGatewayExecute.mockRejectedValueOnce(
      new AiCoreError({ code: 'AUTHORIZATION_ERROR', internalDiagnostics: 'RBAC denied' })
    );

    const res = await POST(makeRequest(TEMPLATE_BODY, { 'x-idempotency-key': 'lote_o_sec_001' }));
    expect(res.status).toBe(403);
  });
});
