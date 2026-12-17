import { describe, it, expect } from 'vitest';
import {
  BILLING_INTENT_MAX_FUTURE_SKEW_MS,
  BILLING_INTENT_TTL_MS,
  buildBillingIntentStorageKey,
  clearBillingIntentExplicitly,
  isValidatedActivationSuccess,
  listPendingBillingIntents,
  prepareBillingIntent,
  purgeOtherUserBillingIntents,
  settleBillingIntent,
  type StorageLike,
} from '@/app/dashboard/billing/billing-idempotency-store';

function createMemorySessionStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
  };
}

describe('Fase 1B — Correcções P0/P1 de Idempotência Pós-Refresh (20 Cenários Obrigatórios)', () => {
  const USER_A = '11111111-1111-4111-8111-111111111111';
  const USER_B = '22222222-2222-4222-8222-222222222222';

  it('1, 2 e 3. CONFLICT permanece mesmo depois de 15 min, não é eliminado na sincronização e bloqueia nova compra', () => {
    const storage = createMemorySessionStorage();
    const t0 = 1_000_000;

    prepareBillingIntent({ userId: USER_A, planId: 'STUDIO', now: t0, storage, keyGenerator: () => 'k_conflict_1' });
    const settled = settleBillingIntent({
      userId: USER_A,
      planId: 'STUDIO',
      httpStatus: 409,
      isValidJson: true,
      responseBody: { code: 'IDEMPOTENCY_CONFLICT' },
      storage,
    });
    expect(settled).toBe('MARKED_CONFLICT');

    // Após > 15 minutos (ex.: +2 horas): listPendingBillingIntents NÃO remove CONFLICT
    const tLater = t0 + BILLING_INTENT_TTL_MS + 2 * 60 * 60 * 1000;
    const listed = listPendingBillingIntents(USER_A, tLater, storage);
    expect(listed).toHaveLength(1);
    expect(listed[0]?.status).toBe('CONFLICT');
    expect(listed[0]?.isExpired).toBe(false);

    // Nova tentativa (mesmo com allowFreshAfterExpiry: true) permanece bloqueada!
    const blocked1 = prepareBillingIntent({ userId: USER_A, planId: 'STUDIO', now: tLater, storage });
    const blocked2 = prepareBillingIntent({
      userId: USER_A,
      planId: 'STUDIO',
      now: tLater,
      allowFreshAfterExpiry: true,
      storage,
    });
    expect(blocked1.kind).toBe('CONFLICT_BLOCKED');
    expect(blocked2.kind).toBe('CONFLICT_BLOCKED');

    // Só limpeza explícita remove o conflito
    expect(clearBillingIntentExplicitly(USER_A, 'STUDIO', storage)).toBe(true);
    expect(listPendingBillingIntents(USER_A, tLater, storage)).toHaveLength(0);
  });

  it('4. sessionStorage indisponível impede a activação (STORAGE_UNAVAILABLE)', () => {
    const res = prepareBillingIntent({
      userId: USER_A,
      planId: 'PRO',
      now: 1000,
      storage: null,
    });
    expect(res).toEqual({
      kind: 'STORAGE_UNAVAILABLE',
      reason: 'SESSION_STORAGE_UNAVAILABLE',
    });
  });

  it('5. Erro no setItem impede a activação (SESSION_STORAGE_WRITE_FAILED)', () => {
    const brokenWrite: StorageLike = {
      length: 0,
      key: () => null,
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {},
    };

    const res = prepareBillingIntent({
      userId: USER_A,
      planId: 'PRO',
      now: 1000,
      storage: brokenWrite,
    });
    expect(res).toEqual({
      kind: 'STORAGE_UNAVAILABLE',
      reason: 'SESSION_STORAGE_WRITE_FAILED',
    });
  });

  it('6. Erro no getItem é tratado em segurança (SESSION_STORAGE_READ_FAILED e lista segura)', () => {
    const brokenRead: StorageLike = {
      length: 1,
      key: () => buildBillingIntentStorageKey(USER_A, 'PRO'),
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {},
      removeItem: () => {},
    };

    const res = prepareBillingIntent({
      userId: USER_A,
      planId: 'PRO',
      now: 1000,
      storage: brokenRead,
    });
    expect(res).toEqual({
      kind: 'STORAGE_UNAVAILABLE',
      reason: 'SESSION_STORAGE_READ_FAILED',
    });
    expect(() => listPendingBillingIntents(USER_A, 1000, brokenRead)).toThrow();
  });

  it('7. Erro no removeItem não é apresentado como sucesso (STORAGE_ERROR / false)', () => {
    const storage = createMemorySessionStorage();
    prepareBillingIntent({ userId: USER_A, planId: 'PRO', now: 1000, storage, keyGenerator: () => 'k_rm_fail' });

    const brokenRemove: StorageLike = {
      get length() {
        return storage.length;
      },
      key: (i) => storage.key(i),
      getItem: (k) => storage.getItem(k),
      setItem: (k, v) => storage.setItem(k, v),
      removeItem: () => {
        throw new Error('StorageLockedError');
      },
    };

    const settled = settleBillingIntent({
      userId: USER_A,
      planId: 'PRO',
      httpStatus: 200,
      isValidJson: true,
      responseBody: { success: true, outcome: 'ACTIVATED' },
      storage: brokenRemove,
    });
    expect(settled).toBe('STORAGE_ERROR');
    expect(clearBillingIntentExplicitly(USER_A, 'PRO', brokenRemove)).toBe(false);
  });

  it('8, 9 e 10. HTTP 200 com JSON inválido, sem success: true ou com outcome desconhecido preserva a chave como RETRY_PENDING', () => {
    const storage = createMemorySessionStorage();
    const cases: Array<{ isValidJson: boolean; body: { success?: unknown; outcome?: unknown } | null }> = [
      { isValidJson: false, body: null },
      { isValidJson: true, body: { success: false, outcome: 'ACTIVATED' } },
      { isValidJson: true, body: { outcome: 'ACTIVATED' } },
      { isValidJson: true, body: { success: true, outcome: 'UNKNOWN_OUTCOME' } },
    ];

    for (const [idx, c] of cases.entries()) {
      const plan = 'PRO';
      clearBillingIntentExplicitly(USER_A, plan, storage);
      prepareBillingIntent({
        userId: USER_A,
        planId: plan,
        now: 1000 + idx,
        storage,
        keyGenerator: () => `k_amb_00${idx}`,
      });

      expect(isValidatedActivationSuccess(200, c.isValidJson, c.body)).toBe(false);
      const settled = settleBillingIntent({
        userId: USER_A,
        planId: plan,
        httpStatus: 200,
        isValidJson: c.isValidJson,
        responseBody: c.body,
        storage,
      });
      expect(settled).toBe('KEPT_FOR_RETRY');

      const pending = listPendingBillingIntents(USER_A, 2000 + idx, storage);
      expect(pending).toHaveLength(1);
      expect(pending[0]?.key).toBe(`k_amb_00${idx}`);
      expect(pending[0]?.status).toBe('RETRY_PENDING');
    }
  });

  it('11 e 12. HTTP 200 com ACTIVATED válido ou ALREADY_ACTIVATED válido limpa a chave', () => {
    const storage = createMemorySessionStorage();

    for (const outcome of ['ACTIVATED', 'ALREADY_ACTIVATED'] as const) {
      prepareBillingIntent({ userId: USER_A, planId: 'PRO', now: 1000, storage, keyGenerator: () => `k_${outcome}` });
      expect(isValidatedActivationSuccess(200, true, { success: true, outcome })).toBe(true);
      const settled = settleBillingIntent({
        userId: USER_A,
        planId: 'PRO',
        httpStatus: 200,
        isValidJson: true,
        responseBody: { success: true, outcome },
        storage,
      });
      expect(settled).toBe('CLEARED');
      expect(listPendingBillingIntents(USER_A, 1500, storage)).toHaveLength(0);
    }
  });

  it('13, 14, 15 e 16. IDEMPOTENCY_CONFLICT bloqueia; 500, rede e 4xx desconhecido preservam a chave; 4xx classificados limpam', () => {
    const storage = createMemorySessionStorage();

    // 500 e erro de rede -> KEPT_FOR_RETRY
    prepareBillingIntent({ userId: USER_A, planId: 'PRO', now: 1000, storage, keyGenerator: () => 'k_500_retry' });
    expect(
      settleBillingIntent({ userId: USER_A, planId: 'PRO', httpStatus: 500, isValidJson: true, responseBody: {}, storage })
    ).toBe('KEPT_FOR_RETRY');
    expect(
      settleBillingIntent({ userId: USER_A, planId: 'PRO', httpStatus: null, isValidJson: false, responseBody: null, storage })
    ).toBe('KEPT_FOR_RETRY');

    // 4xx desconhecidos (401, 403, 429, 400 sem code INVALID_REQUEST, 409 sem code conhecido) -> KEPT_FOR_RETRY
    for (const unknown4xx of [
      { status: 401, code: undefined },
      { status: 403, code: 'FORBIDDEN' },
      { status: 429, code: 'RATE_LIMITED' },
      { status: 400, code: undefined },
      { status: 409, code: 'OTHER_CONFLICT' },
    ]) {
      expect(
        settleBillingIntent({
          userId: USER_A,
          planId: 'PRO',
          httpStatus: unknown4xx.status,
          isValidJson: true,
          responseBody: { code: unknown4xx.code },
          storage,
        })
      ).toBe('KEPT_FOR_RETRY');
    }

    // 4xx definitivos explicitamente classificados -> CLEARED
    for (const def of [
      { status: 400, code: 'INVALID_REQUEST' },
      { status: 409, code: 'PLAN_DOWNGRADE_NOT_ALLOWED' },
      { status: 422, code: 'INSUFFICIENT_BALANCE' },
      { status: 422, code: 'CREATOR_ACCOUNT_NOT_FOUND' },
    ]) {
      prepareBillingIntent({ userId: USER_A, planId: 'TOPUP_50', now: 2000, storage, keyGenerator: () => `k_${def.code}` });
      expect(
        settleBillingIntent({
          userId: USER_A,
          planId: 'TOPUP_50',
          httpStatus: def.status,
          isValidJson: true,
          responseBody: { code: def.code },
          storage,
        })
      ).toBe('CLEARED');
    }
  });

  it('17 e 18. Intenção expirada (> 15 min) e timestamp futuro (> 2 min) não são apagados na listagem e exigem confirmação explícita', () => {
    const storage = createMemorySessionStorage();
    const t0 = 10_000_000;

    // Expirada (> 15 min)
    prepareBillingIntent({ userId: USER_A, planId: 'PRO', now: t0, storage, keyGenerator: () => 'k_exp_001' });
    const tExpired = t0 + BILLING_INTENT_TTL_MS + 1000;

    // listPendingBillingIntents NÃO apaga silenciosamente a intenção expirada!
    const listedExp = listPendingBillingIntents(USER_A, tExpired, storage);
    expect(listedExp).toHaveLength(1);
    expect(listedExp[0]?.isExpired).toBe(true);
    expect(listedExp[0]?.key).toBe('k_exp_001');

    // prepareBillingIntent sem confirmação devolve EXPIRED_NEEDS_CONFIRMATION sem criar nova chave
    const needConfirm = prepareBillingIntent({ userId: USER_A, planId: 'PRO', now: tExpired, storage });
    expect(needConfirm).toEqual({
      kind: 'EXPIRED_NEEDS_CONFIRMATION',
      expiredKey: 'k_exp_001',
      reason: 'TTL_EXPIRED',
    });

    // Timestamp futuro inválido (> 2 min no futuro) -> bloqueia desbloqueio inseguro
    const futureStorageKey = buildBillingIntentStorageKey(USER_A, 'TOPUP_200');
    storage.setItem(
      futureStorageKey,
      JSON.stringify({
        key: 'k_future_1',
        userId: USER_A,
        planId: 'TOPUP_200',
        createdAt: t0 + BILLING_INTENT_MAX_FUTURE_SKEW_MS + 60_000,
        status: 'RETRY_PENDING',
      })
    );
    const listedFuture = listPendingBillingIntents(USER_A, t0, storage);
    const futureEntry = listedFuture.find((i) => i.planId === 'TOPUP_200');
    expect(futureEntry?.isFutureTimestamp).toBe(true);

    const futureRes = prepareBillingIntent({ userId: USER_A, planId: 'TOPUP_200', now: t0, storage });
    expect(futureRes).toEqual({
      kind: 'EXPIRED_NEEDS_CONFIRMATION',
      expiredKey: 'k_future_1',
      reason: 'FUTURE_TIMESTAMP',
    });

    // Só com confirmação explícita (allowFreshAfterExpiry: true) cria nova chave
    const fresh = prepareBillingIntent({
      userId: USER_A,
      planId: 'TOPUP_200',
      now: t0,
      allowFreshAfterExpiry: true,
      storage,
      keyGenerator: () => 'k_fresh_confirmed',
    });
    expect(fresh.kind).toBe('CREATED');
    if (fresh.kind === 'CREATED') {
      expect(fresh.intent.key).toBe('k_fresh_confirmed');
    }
  });

  it('19 e 20. Refresh e retry reutilizam exactamente a mesma chave; mudança de utilizador purga chaves de outro utilizador', () => {
    const storage = createMemorySessionStorage();
    const t0 = 5_000_000;

    const first = prepareBillingIntent({
      userId: USER_A,
      planId: 'PRO',
      now: t0,
      storage,
      keyGenerator: () => 'k_stable_pro',
    });
    expect(first.kind).toBe('CREATED');

    // Refresh + retry dentro do TTL -> mesma chave
    const afterRefresh = prepareBillingIntent({
      userId: USER_A,
      planId: 'PRO',
      now: t0 + 20_000,
      storage,
      keyGenerator: () => 'k_must_not_replace',
    });
    expect(afterRefresh.kind).toBe('REUSED');
    if (afterRefresh.kind === 'REUSED') {
      expect(afterRefresh.intent.key).toBe('k_stable_pro');
    }

    // Mudança de utilizador purga chaves do USER_A
    expect(purgeOtherUserBillingIntents(USER_B, storage)).toBe(1);
    expect(listPendingBillingIntents(USER_A, t0 + 25_000, storage)).toHaveLength(0);
    expect(listPendingBillingIntents(USER_B, t0 + 25_000, storage)).toHaveLength(0);
  });

  it('P0: mudança de utilizador nunca elimina CONFLICT de outro utilizador', () => {
    const storage = createMemorySessionStorage();
    const t0 = 9_000_000;
    prepareBillingIntent({ userId: USER_A, planId: 'PRO', now: t0, storage, keyGenerator: () => 'conflict_user_a_1' });
    expect(settleBillingIntent({
      userId: USER_A, planId: 'PRO', httpStatus: 409, isValidJson: true,
      responseBody: { code: 'IDEMPOTENCY_CONFLICT' }, storage,
    })).toBe('MARKED_CONFLICT');

    expect(purgeOtherUserBillingIntents(USER_B, storage)).toBe(0);
    const preserved = listPendingBillingIntents(USER_A, t0 + 60_000, storage);
    expect(preserved).toHaveLength(1);
    expect(preserved[0]?.status).toBe('CONFLICT');
  });

  it('P1: 409 IDEMPOTENCY_CONFLICT sem registo não pode declarar MARKED_CONFLICT', () => {
    const storage = createMemorySessionStorage();
    expect(settleBillingIntent({
      userId: USER_A, planId: 'PRO', httpStatus: 409, isValidJson: true,
      responseBody: { code: 'IDEMPOTENCY_CONFLICT' }, storage,
    })).toBe('STORAGE_ERROR');
  });

  it('P1: conflito sem registo é reconstruído com a chave original e persistido', () => {
    const storage = createMemorySessionStorage();
    const result = settleBillingIntent({
      userId: USER_A, planId: 'PRO', httpStatus: 409, isValidJson: true,
      responseBody: { code: 'IDEMPOTENCY_CONFLICT' }, idempotencyKey: 'original_key_123', storage,
    });
    expect(result).toBe('MARKED_CONFLICT');
    const listed = listPendingBillingIntents(USER_A, Date.now() + 1000, storage);
    expect(listed).toHaveLength(1);
    expect(listed[0]?.key).toBe('original_key_123');
    expect(listed[0]?.status).toBe('CONFLICT');
  });

  it('P1: registo corrompido de outro utilizador não é eliminado automaticamente', () => {
    const storage = createMemorySessionStorage();
    const corruptKey = buildBillingIntentStorageKey(USER_A, 'PRO');
    storage.setItem(corruptKey, '{invalid-json');
    expect(purgeOtherUserBillingIntents(USER_B, storage)).toBe(0);
    expect(() => listPendingBillingIntents(USER_A, 10_000_000, storage)).toThrow();
  });

  it('P1: rejeita timestamps e identificadores inválidos sem escrever', () => {
    const storage = createMemorySessionStorage();
    for (const now of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(prepareBillingIntent({ userId: USER_A, planId: 'PRO', now, storage }).kind).toBe('STORAGE_UNAVAILABLE');
    }
    expect(prepareBillingIntent({ userId: ' ', planId: 'PRO', now: 1000, storage }).kind).toBe('STORAGE_UNAVAILABLE');
    expect(prepareBillingIntent({ userId: USER_A, planId: ' ', now: 1000, storage }).kind).toBe('STORAGE_UNAVAILABLE');
    expect(storage.length).toBe(0);
  });

  it('P1: rejeita chave gerada incompatível com o contrato da API', () => {
    const storage = createMemorySessionStorage();
    const result = prepareBillingIntent({
      userId: USER_A, planId: 'PRO', now: 1000, storage, keyGenerator: () => 'bad key',
    });
    expect(result.kind).toBe('STORAGE_UNAVAILABLE');
    expect(storage.length).toBe(0);
  });

  it('P1: falhas em length e key fazem a listagem falhar explicitamente', () => {
    const brokenLength: StorageLike = {
      get length(): number { throw new Error('length blocked'); },
      key: () => null, getItem: () => null, setItem: () => {}, removeItem: () => {},
    };
    const brokenKey: StorageLike = {
      length: 1, key: () => { throw new Error('key blocked'); },
      getItem: () => null, setItem: () => {}, removeItem: () => {},
    };
    expect(() => listPendingBillingIntents(USER_A, 1000, brokenLength)).toThrow();
    expect(() => listPendingBillingIntents(USER_A, 1000, brokenKey)).toThrow();
  });

  it('Auditoria Fase 1B: payload exacto da RPC/rota para ALREADY_ACTIVATED (com availableBeforeMinor/availableAfterMinor = null) limpa a intenção; erro/incompleto preserva', () => {
    const storage = createMemorySessionStorage();
    prepareBillingIntent({
      userId: USER_A,
      planId: 'PRO',
      now: 10_000,
      storage,
      keyGenerator: () => 'key_already_exact_01',
    });

    const exactAlreadyActivatedPayload = {
      success: true,
      outcome: 'ALREADY_ACTIVATED',
      activationId: 'act-exact-1',
      ledgerTransactionId: 'ltx-exact-1',
      creditTransactionId: 'ctx-exact-1',
      planId: 'PRO',
      planName: 'HOT-M PRO',
      amountMinor: 990000,
      currency: 'AOA',
      creditsAdded: 300,
      availableBeforeMinor: null,
      availableAfterMinor: null,
      wallet: {
        userId: USER_A,
        planTier: 'PRO',
        balanceCredits: 330,
        monthlyAllowance: 300,
        totalConsumed: 0,
        isUnlimited: false,
      },
    };

    expect(isValidatedActivationSuccess(200, true, exactAlreadyActivatedPayload)).toBe(true);
    const cleared = settleBillingIntent({
      userId: USER_A,
      planId: 'PRO',
      httpStatus: 200,
      isValidJson: true,
      responseBody: exactAlreadyActivatedPayload,
      idempotencyKey: 'key_already_exact_01',
      storage,
    });
    expect(cleared).toBe('CLEARED');
    expect(listPendingBillingIntents(USER_A, 11_000, storage)).toHaveLength(0);

    // Se o servidor devolver 500 (ex. erro RPC) ou 200 sem success:true, a chave permanece preservada para retry
    prepareBillingIntent({
      userId: USER_A,
      planId: 'PRO',
      now: 12_000,
      storage,
      keyGenerator: () => 'key_already_exact_02',
    });
    expect(
      settleBillingIntent({
        userId: USER_A,
        planId: 'PRO',
        httpStatus: 200,
        isValidJson: true,
        responseBody: { ...exactAlreadyActivatedPayload, success: false },
        idempotencyKey: 'key_already_exact_02',
        storage,
      })
    ).toBe('KEPT_FOR_RETRY');
    const rpcErrorPayload = { error: 'Resposta incompleta ao confirmar activação do plano.' } as Record<string, unknown>;
    expect(
      settleBillingIntent({
        userId: USER_A,
        planId: 'PRO',
        httpStatus: 500,
        isValidJson: true,
        responseBody: rpcErrorPayload,
        idempotencyKey: 'key_already_exact_02',
        storage,
      })
    ).toBe('KEPT_FOR_RETRY');
    const pending = listPendingBillingIntents(USER_A, 13_000, storage);
    expect(pending).toHaveLength(1);
    expect(pending[0]?.key).toBe('key_already_exact_02');
    expect(pending[0]?.status).toBe('RETRY_PENDING');
  });

});