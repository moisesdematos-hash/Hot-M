import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockGetUser = vi.fn();
const mockGetCurrentSession = vi.fn();
const mockRpc = vi.fn();
const mockAdminFrom = vi.fn();

vi.mock('@/core/database/supabase-server', () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          eq: vi.fn(async () => ({ data: [], error: null })),
        })),
      })),
    })),
  })),
}));

vi.mock('@/core/database/supabase-admin', () => ({
  createAdminSupabaseClient: vi.fn(() => ({
    rpc: mockRpc,
    from: mockAdminFrom,
  })),
}));

vi.mock('@/modules/auth/auth-service', () => ({
  AuthService: vi.fn().mockImplementation(() => ({
    getCurrentSession: mockGetCurrentSession,
  })),
}));

import { POST } from '@/app/api/v1/billing/activate/route';
import {
  isValidatedActivationSuccess,
  prepareBillingIntent,
  settleBillingIntent,
  type StorageLike,
} from '@/app/dashboard/billing/billing-idempotency-store';

const AUTH_USER_ID = '11111111-1111-4111-8111-111111111111';

function buildRequest(
  body: unknown,
  headers: Record<string, string> = { 'x-idempotency-key': 'idem-key-001' }
): Request {
  const rawBody = typeof body === 'string' ? body : JSON.stringify(body);
  return new Request('http://127.0.0.1:2009/api/v1/billing/activate', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...headers,
    },
    body: rawBody,
  });
}

function mockAuthenticatedUser(userId = AUTH_USER_ID, sessionId = AUTH_USER_ID) {
  mockGetUser.mockResolvedValue({ data: { user: { id: userId } }, error: null });
  mockGetCurrentSession.mockResolvedValue({
    id: sessionId,
    email: 'creator@hotm.ao',
    roles: ['CREATOR'],
  });
}

describe('Fase 1B-TEST — Testes Unitários da Rota POST /api/v1/billing/activate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthenticatedUser();
    mockAdminFrom.mockImplementation(() => {
      throw new Error('DIRECT_TABLE_MUTATION_FORBIDDEN: rota deve usar apenas activate_ai_plan_atomic');
    });
  });

  // =========================================================================
  // 1. AUTENTICAÇÃO
  // =========================================================================
  describe('Autenticação', () => {
    it('rejeita utilizador não autenticado com 401', async () => {
      mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
      const res = await POST(buildRequest({ planId: 'PRO' }));
      expect(res.status).toBe(401);
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it('rejeita erro de getUser() com 401', async () => {
      mockGetUser.mockResolvedValue({ data: { user: null }, error: { message: 'jwt expired' } });
      const res = await POST(buildRequest({ planId: 'PRO' }));
      expect(res.status).toBe(401);
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it('rejeita sessão inexistente com 401', async () => {
      mockGetCurrentSession.mockResolvedValue(null);
      const res = await POST(buildRequest({ planId: 'PRO' }));
      expect(res.status).toBe(401);
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it('rejeita identidade autenticada divergente da sessão validada com 401', async () => {
      mockAuthenticatedUser(AUTH_USER_ID, '22222222-2222-4222-8222-222222222222');
      const res = await POST(buildRequest({ planId: 'PRO' }));
      expect(res.status).toBe(401);
      expect(mockRpc).not.toHaveBeenCalled();
    });
  });

  // =========================================================================
  // 2. VALIDAÇÃO DE ENTRADA E IDEMPOTÊNCIA
  // =========================================================================
  describe('Validação', () => {
    it('rejeita JSON inválido com 400', async () => {
      const res = await POST(buildRequest('{invalid-json'));
      expect(res.status).toBe(400);
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it('rejeita body vazio, planId ausente, plano desconhecido e tipo incorrecto com 400', async () => {
      for (const payload of [{}, { planId: '' }, { planId: 'STARTER' }, { planId: 'UNKNOWN' }, { planId: 123 }]) {
        const res = await POST(buildRequest(payload));
        expect(res.status).toBe(400);
        expect(mockRpc).not.toHaveBeenCalled();
      }
    });

    it('exige chave de idempotência válida e rejeita ausente, espaços, efémera ou headers conflituantes com 400', async () => {
      // Sem header nem body idempotencyKey
      const rMissing = await POST(buildRequest({ planId: 'PRO' }, {}));
      expect(rMissing.status).toBe(400);

      // Chave vazia/espaços
      const rBlank = await POST(buildRequest({ planId: 'PRO' }, { 'x-idempotency-key': '   ' }));
      expect(rBlank.status).toBe(400);

      // Chave efémera
      const rEph = await POST(buildRequest({ planId: 'PRO' }, { 'x-idempotency-key': 'ephemeral:abc' }));
      expect(rEph.status).toBe(400);

      // Chave demasiado curta (< 8 chars — contrato uniformizado {8,160})
      const rShort = await POST(buildRequest({ planId: 'PRO' }, { 'x-idempotency-key': 'short1' }));
      expect(rShort.status).toBe(400);

      // Chave enviada apenas no corpo (sem cabeçalho X-Idempotency-Key obrigatório)
      const rBodyOnly = await POST(buildRequest({ planId: 'PRO', idempotencyKey: 'body-only-key-123' }, {}));
      expect(rBodyOnly.status).toBe(400);

      // Header e body incompatíveis
      const rMismatch = await POST(
        buildRequest({ planId: 'PRO', idempotencyKey: 'key-body-1234' }, { 'x-idempotency-key': 'key-header-1234' })
      );
      expect(rMismatch.status).toBe(400);
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it('ignora propriedades comerciais (priceAoa, credits, tier, userId) enviadas pelo cliente e chama activate_ai_plan_atomic', async () => {
      mockRpc.mockResolvedValue({
        data: [
          {
            outcome: 'ACTIVATED',
            activation_id: 'act-1',
            ledger_transaction_id: 'ltx-1',
            credit_transaction_id: 'ctx-1',
            amount_minor: 990000,
            currency: 'AOA',
            credits_granted: 300,
            available_before_minor: 2000000,
            available_after_minor: 1010000,
            balance_credits: 330,
            plan_tier: 'PRO',
            monthly_allowance: 300,
            total_consumed: 0,
          },
        ],
        error: null,
      });

      const res = await POST(
        buildRequest(
          {
            planId: 'PRO',
            userId: '99999999-9999-4999-8999-999999999999',
            priceAoa: 1,
            credits: 999999,
            planTier: 'AGENCY',
            currency: 'USD',
          },
          { 'x-idempotency-key': 'key-safe-1' }
        )
      );

      expect(res.status).toBe(200);
      expect(mockRpc).toHaveBeenCalledTimes(1);
      const [rpcName, rpcArgs] = mockRpc.mock.calls[0] as [string, Record<string, unknown>];
      expect(rpcName).toBe('activate_ai_plan_atomic');
      expect(rpcArgs.p_user_id).toBe(AUTH_USER_ID);
      expect(rpcArgs.p_plan_id).toBe('PRO');
      expect(rpcArgs.p_idempotency_key).toBe('key-safe-1');
      expect(typeof rpcArgs.p_request_hash).toBe('string');
      expect((rpcArgs.p_request_hash as string).length).toBeGreaterThanOrEqual(32);
      expect(rpcArgs).not.toHaveProperty('p_price_minor');
      expect(rpcArgs).not.toHaveProperty('p_credits');
      expect(mockAdminFrom).not.toHaveBeenCalled();
    });
  });

  // =========================================================================
  // 3. HASH DETERMINÍSTICO E IDEMPOTÊNCIA
  // =========================================================================
  describe('Hash determinístico', () => {
    it('gera hash determinístico vinculado a (userId, planId) e distinto para planos diferentes', async () => {
      mockRpc.mockResolvedValue({
        data: [
          {
            outcome: 'ACTIVATED',
            activation_id: 'act-h',
            ledger_transaction_id: 'ltx-h',
            credit_transaction_id: 'ctx-h',
            amount_minor: 990000,
            currency: 'AOA',
            credits_granted: 300,
            available_before_minor: 2000000,
            available_after_minor: 1010000,
            balance_credits: 330,
            plan_tier: 'PRO',
            monthly_allowance: 300,
            total_consumed: 0,
          },
        ],
        error: null,
      });

      await POST(buildRequest({ planId: 'PRO' }, { 'x-idempotency-key': 'key-det-001' }));
      await POST(buildRequest({ planId: 'PRO' }, { 'x-idempotency-key': 'key-det-001' }));
      await POST(buildRequest({ planId: 'STUDIO' }, { 'x-idempotency-key': 'key-det-001' }));

      expect(mockRpc).toHaveBeenCalledTimes(3);
      const hash1 = (mockRpc.mock.calls[0]?.[1] as Record<string, unknown>)?.p_request_hash;
      const hash2 = (mockRpc.mock.calls[1]?.[1] as Record<string, unknown>)?.p_request_hash;
      const hash3 = (mockRpc.mock.calls[2]?.[1] as Record<string, unknown>)?.p_request_hash;

      expect(hash1).toBe(hash2);
      expect(hash1).not.toBe(hash3);
    });
  });

  // =========================================================================
  // 4. TODOS OS 7 OUTCOMES DA RPC
  // =========================================================================
  describe('Mapeamento de todos os outcomes da RPC', () => {
    const cases: Array<{ outcome: string; expectedStatus: number }> = [
      { outcome: 'ACTIVATED', expectedStatus: 200 },
      { outcome: 'ALREADY_ACTIVATED', expectedStatus: 200 },
      { outcome: 'IDEMPOTENCY_CONFLICT', expectedStatus: 409 },
      { outcome: 'PLAN_DOWNGRADE_NOT_ALLOWED', expectedStatus: 409 },
      { outcome: 'INSUFFICIENT_BALANCE', expectedStatus: 422 },
      { outcome: 'CREATOR_ACCOUNT_NOT_FOUND', expectedStatus: 422 },
      { outcome: 'INVALID_REQUEST', expectedStatus: 400 },
    ];

    for (const c of cases) {
      it(`mapeia outcome ${c.outcome} para HTTP ${c.expectedStatus} com Cache-Control: no-store`, async () => {
        mockRpc.mockResolvedValue({
          data: [
            {
              outcome: c.outcome,
              activation_id: c.outcome === 'ACTIVATED' || c.outcome === 'ALREADY_ACTIVATED' ? 'act-1' : null,
              ledger_transaction_id: c.outcome === 'ACTIVATED' || c.outcome === 'ALREADY_ACTIVATED' ? 'ltx-1' : null,
              credit_transaction_id: c.outcome === 'ACTIVATED' || c.outcome === 'ALREADY_ACTIVATED' ? 'ctx-1' : null,
              amount_minor: 990000,
              currency: 'AOA',
              credits_granted: c.outcome === 'ACTIVATED' || c.outcome === 'ALREADY_ACTIVATED' ? 300 : 0,
              available_before_minor: 1000000,
              available_after_minor: 10000,
              balance_credits: 330,
              plan_tier: 'PRO',
              monthly_allowance: 300,
              total_consumed: 0,
            },
          ],
          error: null,
        });

        const res = await POST(buildRequest({ planId: 'PRO' }, { 'x-idempotency-key': `key-${c.outcome}` }));
        expect(res.status).toBe(c.expectedStatus);
        expect(res.headers.get('cache-control')).toMatch(/no-store/i);
      });
    }
  });

  // =========================================================================
  // 5. ERROS E SEGURANÇA HTTP
  // =========================================================================
  describe('Erros e Segurança HTTP', () => {
    it('falha fail-closed (500) sem expor segredos/stack/erro SQL quando RPC falha ou devolve estrutura inválida', async () => {
      const errorPayloads = [
        { data: null, error: { message: 'FATAL: password authentication failed for service_role_secret_xyz' } },
        { data: null, error: null },
        { data: [], error: null },
        { data: [{ outcome: 'ACTIVATED' }, { outcome: 'ACTIVATED' }], error: null },
        { data: [{ unexpected: true }], error: null },
      ];

      for (const payload of errorPayloads) {
        mockRpc.mockResolvedValueOnce(payload);
        const res = await POST(buildRequest({ planId: 'PRO' }, { 'x-idempotency-key': 'key-err-001' }));
        expect(res.status).toBe(500);
        const rawText = await res.text();
        expect(rawText).not.toContain('service_role_secret_xyz');
        expect(rawText).not.toMatch(/at\s+\S+\s+\(/); // sem stack trace
        expect(res.headers.get('cache-control')).toMatch(/no-store/i);
      }
    });

    it('trata ALREADY_ACTIVATED com o shape exacto da RPC (available_before_minor: null, available_after_minor: null, bigint string) e compatível com o frontend', async () => {
      mockRpc.mockResolvedValueOnce({
        data: [
          {
            outcome: 'ALREADY_ACTIVATED',
            activation_id: 'act-replay-1',
            ledger_transaction_id: 'ltx-replay-1',
            credit_transaction_id: 'ctx-replay-1',
            amount_minor: '990000',
            currency: 'AOA',
            credits_granted: 300,
            available_before_minor: null,
            available_after_minor: null,
            balance_credits: 330,
            plan_tier: 'PRO',
            monthly_allowance: 300,
            total_consumed: 0,
          },
        ],
        error: null,
      });

      const res = await POST(buildRequest({ planId: 'PRO' }, { 'x-idempotency-key': 'key-replay-exact-01' }));
      expect(res.status).toBe(200);
      expect(res.headers.get('cache-control')).toMatch(/no-store/i);

      const json = (await res.json()) as Record<string, unknown>;
      expect(json).toEqual({
        success: true,
        outcome: 'ALREADY_ACTIVATED',
        activationId: 'act-replay-1',
        ledgerTransactionId: 'ltx-replay-1',
        creditTransactionId: 'ctx-replay-1',
        planId: 'PRO',
        planName: 'HOT-M PRO',
        amountMinor: 990000,
        currency: 'AOA',
        creditsAdded: 300,
        availableBeforeMinor: null,
        availableAfterMinor: null,
        wallet: {
          userId: AUTH_USER_ID,
          planTier: 'PRO',
          balanceCredits: 330,
          monthlyAllowance: 300,
          totalConsumed: 0,
          isUnlimited: false,
        },
      });

      // Confirmar compatibilidade directa com o store do frontend
      expect(isValidatedActivationSuccess(res.status, true, json)).toBe(true);
      const map = new Map<string, string>();
      const memStorage: StorageLike = {
        get length() {
          return map.size;
        },
        key: (i) => Array.from(map.keys())[i] ?? null,
        getItem: (k) => map.get(k) ?? null,
        setItem: (k, v) => {
          map.set(k, v);
        },
        removeItem: (k) => {
          map.delete(k);
        },
      };
      prepareBillingIntent({
        userId: AUTH_USER_ID,
        planId: 'PRO',
        now: 10_000,
        storage: memStorage,
        keyGenerator: () => 'key-replay-exact-01',
      });
      expect(
        settleBillingIntent({
          userId: AUTH_USER_ID,
          planId: 'PRO',
          httpStatus: res.status,
          isValidJson: true,
          responseBody: json,
          idempotencyKey: 'key-replay-exact-01',
          storage: memStorage,
        })
      ).toBe('CLEARED');
    });

    it('rejeita com 500 fail-closed qualquer resposta ACTIVATED ou ALREADY_ACTIVATED incompleta (nunca apresenta como activação concluída)', async () => {
      const validBase = {
        outcome: 'ACTIVATED',
        activation_id: 'act-1',
        ledger_transaction_id: 'ltx-1',
        credit_transaction_id: 'ctx-1',
        amount_minor: 990000,
        currency: 'AOA',
        credits_granted: 300,
        available_before_minor: 2000000,
        available_after_minor: 1010000,
        balance_credits: 330,
        plan_tier: 'PRO',
        monthly_allowance: 300,
        total_consumed: 0,
      };

      const invalidRows = [
        { ...validBase, activation_id: null },
        { ...validBase, ledger_transaction_id: null },
        { ...validBase, credit_transaction_id: null },
        { ...validBase, credits_granted: null },
        { ...validBase, balance_credits: null },
        { ...validBase, plan_tier: 'ENTERPRISE_INVALID' },
        { ...validBase, monthly_allowance: null },
        { ...validBase, total_consumed: null },
        { ...validBase, outcome: 'ALREADY_ACTIVATED', activation_id: null, available_before_minor: null, available_after_minor: null },
        { ...validBase, amount_minor: -100 },
        { ...validBase, available_after_minor: 12.5 },
        { ...validBase, outcome: 'PARTIAL_SUCCESS' },
      ];

      for (const row of invalidRows) {
        mockRpc.mockResolvedValueOnce({ data: [row], error: null });
        const res = await POST(buildRequest({ planId: 'PRO' }, { 'x-idempotency-key': 'key-incomplete-01' }));
        expect(res.status).toBe(500);
        expect(res.headers.get('cache-control')).toMatch(/no-store/i);
        const body = (await res.json()) as Record<string, unknown>;
        expect(body.success).not.toBe(true);
        expect(typeof body.error).toBe('string');
      }
    });

    it('rejeita excepção lançada pela RPC com 500 sanitizado (sem vazar segredos nem stack trace)', async () => {
      mockRpc.mockRejectedValueOnce(new Error('FATAL: connection refused postgres://secret_token_999'));
      const res = await POST(buildRequest({ planId: 'PRO' }, { 'x-idempotency-key': 'key-throw-01' }));
      expect(res.status).toBe(500);
      expect(res.headers.get('cache-control')).toMatch(/no-store/i);
      const rawText = await res.text();
      expect(rawText).not.toContain('secret_token_999');
      expect(rawText).not.toMatch(/at\s+\S+\s+\(/);
    });
  });
});
