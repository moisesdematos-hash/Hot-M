export const BILLING_INTENT_STORAGE_PREFIX = 'hotm:billing:intent:v1:';
export const BILLING_INTENT_TTL_MS = 15 * 60 * 1000; // 15 minutos
export const BILLING_INTENT_MAX_FUTURE_SKEW_MS = 2 * 60 * 1000; // Tolerância máxima de relógio futuro: 2 minutos

export type BillingIntentStatus = 'IN_FLIGHT' | 'RETRY_PENDING' | 'CONFLICT';

export interface StoredBillingIntent {
  key: string;
  userId: string;
  planId: string;
  createdAt: number;
  status: BillingIntentStatus;
}

export interface ListedBillingIntent extends StoredBillingIntent {
  isExpired: boolean;
  isFutureTimestamp: boolean;
}

export interface StorageLike {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export class BillingIntentStorageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BillingIntentStorageError';
  }
}

export type ResolveIntentResult =
  | {
      kind: 'REUSED';
      intent: StoredBillingIntent;
    }
  | {
      kind: 'CREATED';
      intent: StoredBillingIntent;
    }
  | {
      kind: 'EXPIRED_NEEDS_CONFIRMATION';
      expiredKey: string;
      reason: 'TTL_EXPIRED' | 'FUTURE_TIMESTAMP';
    }
  | {
      kind: 'CONFLICT_BLOCKED';
      intent: StoredBillingIntent;
    }
  | {
      kind: 'STORAGE_UNAVAILABLE';
      reason: 'SESSION_STORAGE_UNAVAILABLE' | 'SESSION_STORAGE_READ_FAILED' | 'SESSION_STORAGE_WRITE_FAILED';
    };

export type SettleIntentOutcome =
  | 'CLEARED'
  | 'KEPT_FOR_RETRY'
  | 'MARKED_CONFLICT'
  | 'STORAGE_ERROR';

export interface BillingHttpResponsePayload {
  success?: unknown;
  outcome?: unknown;
  code?: unknown;
}

const SAFE_DEFINITIVE_REJECTIONS: ReadonlyArray<{ status: number; code: string }> = [
  { status: 400, code: 'INVALID_REQUEST' },
  { status: 409, code: 'PLAN_DOWNGRADE_NOT_ALLOWED' },
  { status: 422, code: 'INSUFFICIENT_BALANCE' },
  { status: 422, code: 'CREATOR_ACCOUNT_NOT_FOUND' },
];

function getSafeSessionStorage(customStorage?: StorageLike | null): StorageLike | null {
  if (customStorage !== undefined) return customStorage;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function buildBillingIntentStorageKey(userId: string, planId: string): string {
  return `${BILLING_INTENT_STORAGE_PREFIX}${userId.trim()}:${planId.trim().toUpperCase()}`;
}

export function generateBillingIdempotencyKey(planId: string): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  return `bill_${planId.trim().toLowerCase()}_${randomPart}`;
}

function parseStoredIntent(raw: string | null): StoredBillingIntent | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredBillingIntent>;
    if (
      typeof parsed.key === 'string' &&
      parsed.key.trim().length >= 4 &&
      typeof parsed.userId === 'string' &&
      parsed.userId.trim().length > 0 &&
      typeof parsed.planId === 'string' &&
      parsed.planId.trim().length > 0 &&
      typeof parsed.createdAt === 'number' &&
      Number.isFinite(parsed.createdAt) &&
      parsed.createdAt > 0 &&
      (parsed.status === 'IN_FLIGHT' ||
        parsed.status === 'RETRY_PENDING' ||
        parsed.status === 'CONFLICT')
    ) {
      return {
        key: parsed.key,
        userId: parsed.userId,
        planId: parsed.planId,
        createdAt: parsed.createdAt,
        status: parsed.status,
      };
    }
  } catch {
    return null;
  }
  return null;
}

export function isValidatedActivationSuccess(
  httpStatus: number | null,
  isValidJson: boolean,
  responseBody?: BillingHttpResponsePayload | null
): boolean {
  return (
    httpStatus === 200 &&
    isValidJson &&
    responseBody !== null &&
    responseBody !== undefined &&
    responseBody.success === true &&
    (responseBody.outcome === 'ACTIVATED' || responseBody.outcome === 'ALREADY_ACTIVATED')
  );
}

/**
 * Remove de sessionStorage intenções pertencentes a outros utilizadores (protegido contra excepções).
 */
export function purgeOtherUserBillingIntents(
  currentUserId: string,
  customStorage?: StorageLike | null
): number {
  const storage = getSafeSessionStorage(customStorage);
  const cleanUserId = typeof currentUserId === 'string' ? currentUserId.trim() : '';
  if (!storage || !cleanUserId) return 0;

  try {
    const keysToRemove: string[] = [];
    const length = storage.length;
    for (let i = 0; i < length; i += 1) {
      const storageKey = storage.key(i);
      if (!storageKey || !storageKey.startsWith(BILLING_INTENT_STORAGE_PREFIX)) continue;
      const raw = storage.getItem(storageKey);
      // Uma leitura nula/corrompida ou falhada nunca autoriza remoção.
      const parsed = parseStoredIntent(raw);
      if (!parsed || parsed.status === 'CONFLICT') continue;
      // Só remover se chave e conteúdo concordarem e pertencerem comprovadamente a outro utilizador.
      if (
        parsed.userId !== cleanUserId &&
        storageKey === buildBillingIntentStorageKey(parsed.userId, parsed.planId)
      ) {
        keysToRemove.push(storageKey);
      }
    }

    let removed = 0;
    for (const storageKey of keysToRemove) {
      try {
        storage.removeItem(storageKey);
        removed += 1;
      } catch {
        // Falha individual: preservar e continuar sem declarar remoção.
      }
    }
    return removed;
  } catch {
    // Falha em length/key/getItem: nenhuma chave não inspeccionada será removida.
    return 0;
  }
}

/**
 * Lista todas as intenções pendentes do utilizador actual.
 * - NUNCA elimina registos CONFLICT (mesmo após TTL de 15 min).
 * - NUNCA elimina silenciosamente intenções expiradas ou com timestamp futuro:
 *   sinaliza `isExpired` / `isFutureTimestamp` para que a UI peça confirmação explícita.
 * - Protegido contra excepções de leitura no sessionStorage.
 */
export function listPendingBillingIntents(
  userId: string,
  now = Date.now(),
  customStorage?: StorageLike | null
): ListedBillingIntent[] {
  const cleanUserId = typeof userId === 'string' ? userId.trim() : '';
  if (!cleanUserId || !Number.isFinite(now) || now <= 0) {
    throw new BillingIntentStorageError('Parâmetros inválidos ao listar intenções de billing.');
  }
  const storage = getSafeSessionStorage(customStorage);
  if (!storage) throw new BillingIntentStorageError('sessionStorage indisponível.');

  try {
    const expectedPrefix = `${BILLING_INTENT_STORAGE_PREFIX}${cleanUserId}:`;
    const pending: ListedBillingIntent[] = [];
    const length = storage.length;

    for (let i = 0; i < length; i += 1) {
      const storageKey = storage.key(i);
      if (!storageKey || !storageKey.startsWith(expectedPrefix)) continue;
      const raw = storage.getItem(storageKey);
      if (raw === null) throw new BillingIntentStorageError('Intenção desapareceu durante a leitura.');
      const parsed = parseStoredIntent(raw);
      if (!parsed || parsed.userId !== cleanUserId || storageKey !== buildBillingIntentStorageKey(parsed.userId, parsed.planId)) {
        throw new BillingIntentStorageError('Intenção persistida inválida; requer inspecção manual.');
      }
      const isFutureTimestamp = parsed.createdAt - now > BILLING_INTENT_MAX_FUTURE_SKEW_MS;
      const isExpired = parsed.status !== 'CONFLICT' && now - parsed.createdAt > BILLING_INTENT_TTL_MS;
      pending.push({ ...parsed, isExpired, isFutureTimestamp });
    }
    return pending.sort((a, b) => b.createdAt - a.createdAt);
  } catch (error) {
    if (error instanceof BillingIntentStorageError) throw error;
    throw new BillingIntentStorageError('Falha ao ler intenções pendentes do sessionStorage.');
  }
}

/**
 * Resolve e persiste a intenção de activação ANTES do pedido HTTP.
 * - Falha em segurança (STORAGE_UNAVAILABLE) se sessionStorage estiver indisponível ou falhar leitura/escrita.
 * - Nunca desbloqueia automaticamente um registo CONFLICT (mesmo após TTL ou allowFreshAfterExpiry).
 * - Preserva registos expirados ou com timestamp futuro até confirmação explícita (allowFreshAfterExpiry: true).
 */
export function prepareBillingIntent(params: {
  userId: string;
  planId: string;
  now?: number;
  allowFreshAfterExpiry?: boolean;
  storage?: StorageLike | null;
  keyGenerator?: (planId: string) => string;
}): ResolveIntentResult {
  const now = params.now ?? Date.now();
  const cleanUserId = typeof params.userId === 'string' ? params.userId.trim() : '';
  const cleanPlanId = typeof params.planId === 'string' ? params.planId.trim().toUpperCase() : '';
  const storage = getSafeSessionStorage(params.storage);

  if (!cleanUserId || !cleanPlanId || !Number.isFinite(now) || now <= 0) {
    return { kind: 'STORAGE_UNAVAILABLE', reason: 'SESSION_STORAGE_READ_FAILED' };
  }

  if (!storage) {
    return { kind: 'STORAGE_UNAVAILABLE', reason: 'SESSION_STORAGE_UNAVAILABLE' };
  }

  const storageKey = buildBillingIntentStorageKey(cleanUserId, cleanPlanId);

  let rawExisting: string | null;
  try {
    rawExisting = storage.getItem(storageKey);
  } catch {
    return { kind: 'STORAGE_UNAVAILABLE', reason: 'SESSION_STORAGE_READ_FAILED' };
  }

  const existing = parseStoredIntent(rawExisting);
  if (rawExisting !== null && !existing) {
    return { kind: 'STORAGE_UNAVAILABLE', reason: 'SESSION_STORAGE_READ_FAILED' };
  }
  if (existing && (existing.userId !== cleanUserId || existing.planId !== cleanPlanId)) {
    return { kind: 'STORAGE_UNAVAILABLE', reason: 'SESSION_STORAGE_READ_FAILED' };
  }
  if (existing && existing.userId === cleanUserId && existing.planId === cleanPlanId) {
    // P0-A: CONFLICT nunca expira nem pode ser ultrapassado automaticamente
    if (existing.status === 'CONFLICT') {
      return { kind: 'CONFLICT_BLOCKED', intent: existing };
    }

    // P1-E: Timestamp futuro fora da tolerância de relógio (2 min) -> nunca desbloquear silenciosamente
    const isFutureTimestamp = existing.createdAt - now > BILLING_INTENT_MAX_FUTURE_SKEW_MS;
    if (isFutureTimestamp) {
      if (!params.allowFreshAfterExpiry) {
        return {
          kind: 'EXPIRED_NEEDS_CONFIRMATION',
          expiredKey: existing.key,
          reason: 'FUTURE_TIMESTAMP',
        };
      }
    } else {
      const isExpired = now - existing.createdAt > BILLING_INTENT_TTL_MS;
      if (!isExpired) {
        const updated: StoredBillingIntent = {
          ...existing,
          status: 'IN_FLIGHT',
        };
        try {
          storage.setItem(storageKey, JSON.stringify(updated));
        } catch {
          return { kind: 'STORAGE_UNAVAILABLE', reason: 'SESSION_STORAGE_WRITE_FAILED' };
        }
        return { kind: 'REUSED', intent: updated };
      }

      // P1-G: Expirado (> 15 min) -> exigir confirmação explícita antes de substituir a chave
      if (!params.allowFreshAfterExpiry) {
        return {
          kind: 'EXPIRED_NEEDS_CONFIRMATION',
          expiredKey: existing.key,
          reason: 'TTL_EXPIRED',
        };
      }
    }
  }

  let key: string;
  try {
    key = (params.keyGenerator ?? generateBillingIdempotencyKey)(cleanPlanId);
  } catch {
    return { kind: 'STORAGE_UNAVAILABLE', reason: 'SESSION_STORAGE_WRITE_FAILED' };
  }
  // Compatível com o contrato HTTP X-Idempotency-Key da rota (8–200 caracteres).
  if (typeof key !== 'string' || !/^[A-Za-z0-9._:-]{8,160}$/.test(key)) {
    return { kind: 'STORAGE_UNAVAILABLE', reason: 'SESSION_STORAGE_WRITE_FAILED' };
  }
  const created: StoredBillingIntent = {
    key,
    userId: cleanUserId,
    planId: cleanPlanId,
    createdAt: now,
    status: 'IN_FLIGHT',
  };

  try {
    storage.setItem(storageKey, JSON.stringify(created));
  } catch {
    return { kind: 'STORAGE_UNAVAILABLE', reason: 'SESSION_STORAGE_WRITE_FAILED' };
  }

  return { kind: 'CREATED', intent: created };
}

/**
 * Classifica explicitamente a resposta HTTP e actualiza o estado em sessionStorage.
 * - P0-C: Só limpa em 200 com JSON válido + success === true + outcome ACTIVATED | ALREADY_ACTIVATED.
 * - P0-A: Em 409 + IDEMPOTENCY_CONFLICT marca CONFLICT e nunca limpa automaticamente.
 * - P1-D: Só limpa em rejeições definitivas explicitamente classificadas (400 INVALID_REQUEST,
 *   409 PLAN_DOWNGRADE_NOT_ALLOWED, 422 INSUFFICIENT_BALANCE, 422 CREATOR_ACCOUNT_NOT_FOUND).
 * - Qualquer erro de rede, 500+, 200 inválido/ambíguo ou 4xx não classificado -> preserva como RETRY_PENDING.
 * - P1-F: Erro em setItem/removeItem devolve STORAGE_ERROR (nunca reporta CLEARED falsamente).
 */
export function settleBillingIntent(params: {
  userId: string;
  planId: string;
  httpStatus: number | null;
  isValidJson?: boolean;
  responseBody?: BillingHttpResponsePayload | null;
  idempotencyKey?: string;
  storage?: StorageLike | null;
}): SettleIntentOutcome {
  const storage = getSafeSessionStorage(params.storage);
  const storageKey = buildBillingIntentStorageKey(params.userId, params.planId);
  const isValidJson = params.isValidJson ?? false;
  const body = params.responseBody ?? null;
  const errorCode = typeof body?.code === 'string' ? body.code : null;

  if (!storage) {
    return 'STORAGE_ERROR';
  }

  // 1. Sucesso validado (200 + JSON válido + success === true + ACTIVATED | ALREADY_ACTIVATED)
  if (isValidatedActivationSuccess(params.httpStatus, isValidJson, body)) {
    try {
      storage.removeItem(storageKey);
      return 'CLEARED';
    } catch {
      return 'STORAGE_ERROR';
    }
  }

  // 2. Conflito de idempotência (409 + IDEMPOTENCY_CONFLICT) -> marcar CONFLICT, nunca limpar
  if (params.httpStatus === 409 && isValidJson && errorCode === 'IDEMPOTENCY_CONFLICT') {
    try {
      const raw = storage.getItem(storageKey);
      const existing = parseStoredIntent(raw);
      if (raw !== null && !existing) return 'STORAGE_ERROR';
      const cleanUserId = params.userId.trim();
      const cleanPlanId = params.planId.trim().toUpperCase();
      if (existing && (existing.userId !== cleanUserId || existing.planId !== cleanPlanId)) {
        return 'STORAGE_ERROR';
      }
      const conflictIntent: StoredBillingIntent | null = existing
        ? { ...existing, status: 'CONFLICT' }
        : typeof params.idempotencyKey === 'string' && /^[A-Za-z0-9._:-]{8,160}$/.test(params.idempotencyKey)
          ? { key: params.idempotencyKey, userId: cleanUserId, planId: cleanPlanId, createdAt: Date.now(), status: 'CONFLICT' }
          : null;
      if (!conflictIntent || !Number.isFinite(conflictIntent.createdAt) || conflictIntent.createdAt <= 0) {
        return 'STORAGE_ERROR';
      }
      storage.setItem(storageKey, JSON.stringify(conflictIntent));
      const persisted = parseStoredIntent(storage.getItem(storageKey));
      return persisted?.status === 'CONFLICT' ? 'MARKED_CONFLICT' : 'STORAGE_ERROR';
    } catch {
      return 'STORAGE_ERROR';
    }
  }

  // 3. Rejeições definitivas explicitamente classificadas -> limpar intenção com segurança
  const isSafeDefinitiveRejection =
    params.httpStatus !== null &&
    isValidJson &&
    errorCode !== null &&
    SAFE_DEFINITIVE_REJECTIONS.some(
      (rule) => rule.status === params.httpStatus && rule.code === errorCode
    );

  if (isSafeDefinitiveRejection) {
    try {
      storage.removeItem(storageKey);
      return 'CLEARED';
    } catch {
      return 'STORAGE_ERROR';
    }
  }

  // 4. Erro de rede, 500+, 200 inválido/ambíguo ou 4xx não classificado -> preservar como RETRY_PENDING
  try {
    const raw = storage.getItem(storageKey);
    const existing = parseStoredIntent(raw);
    if (!existing || existing.userId !== params.userId.trim() || existing.planId !== params.planId.trim().toUpperCase()) {
      return 'STORAGE_ERROR';
    }
    if (existing.status !== 'CONFLICT') {
      storage.setItem(
        storageKey,
        JSON.stringify({ ...existing, status: 'RETRY_PENDING' satisfies BillingIntentStatus })
      );
      const persisted = parseStoredIntent(storage.getItem(storageKey));
      if (persisted?.status !== 'RETRY_PENDING') return 'STORAGE_ERROR';
    }
    return 'KEPT_FOR_RETRY';
  } catch {
    return 'STORAGE_ERROR';
  }
}

export function clearBillingIntentExplicitly(
  userId: string,
  planId: string,
  customStorage?: StorageLike | null
): boolean {
  const storage = getSafeSessionStorage(customStorage);
  if (!storage) return false;
  try {
    storage.removeItem(buildBillingIntentStorageKey(userId, planId));
    return true;
  } catch {
    return false;
  }
}