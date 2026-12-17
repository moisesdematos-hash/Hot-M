import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { UserRole } from '@/core/security/rbac';
import type { ReferenceCurrency } from '@/modules/analytics/product-economics-service';
import { AiCoreError } from '@/modules/ai-core/errors/ai-core-errors';

/**
 * Marca privada (Symbol) que garante que a identidade foi emitida por uma camada
 * autenticada validada (ex: Supabase Auth / AuthService) e nunca forjada a partir
 * de um objeto plano enviado pelo cliente (ex: { userId: "..." }).
 */
const TRUSTED_IDENTITY_BRAND = Symbol('HOTM_TRUSTED_AUTH_IDENTITY');

export type TrustedAuthSource = 'SUPABASE_AUTH' | 'SERVER_VERIFIED';

export interface TrustedAuthIdentity {
  readonly [TRUSTED_IDENTITY_BRAND]: true;
  readonly userId: string;
  readonly roles: readonly UserRole[];
  readonly authSource: TrustedAuthSource;
  readonly verifiedAt: string;
}

export interface CreateTrustedIdentityInput {
  userId: string;
  roles: UserRole[];
  authSource: TrustedAuthSource;
}

const VALID_ROLES = new Set<UserRole>([
  'BUYER',
  'CREATOR',
  'AFFILIATE',
  'SUPPORT',
  'COMPLIANCE',
  'FINANCE',
  'ADMIN',
  'SUPER_ADMIN',
]);

/**
 * Constrói uma identidade confiável selada após validação real de autenticação no servidor.
 * Rejeita userId vazio, roles vazias ou inválidas.
 */
export function createTrustedAuthIdentity(
  input: CreateTrustedIdentityInput
): TrustedAuthIdentity {
  const cleanUserId = typeof input.userId === 'string' ? input.userId.trim() : '';
  if (!cleanUserId || cleanUserId.length < 3) {
    throw new AiCoreError({
      code: 'AUTHENTICATION_ERROR',
      internalDiagnostics: 'userId autenticado ausente ou inválido.',
    });
  }

  const validRoles = Array.isArray(input.roles)
    ? input.roles.filter((r): r is UserRole => VALID_ROLES.has(r))
    : [];
  if (validRoles.length === 0) {
    throw new AiCoreError({
      code: 'AUTHENTICATION_ERROR',
      internalDiagnostics: 'Identidade autenticada sem papéis RBAC válidos.',
    });
  }

  if (input.authSource !== 'SUPABASE_AUTH' && input.authSource !== 'SERVER_VERIFIED') {
    throw new AiCoreError({
      code: 'AUTHENTICATION_ERROR',
      internalDiagnostics: 'Origem de autenticação não reconhecida.',
    });
  }

  return Object.freeze({
    [TRUSTED_IDENTITY_BRAND]: true as const,
    userId: cleanUserId,
    roles: Object.freeze([...validRoles]),
    authSource: input.authSource,
    verifiedAt: new Date().toISOString(),
  });
}

export function isTrustedAuthIdentity(value: unknown): value is TrustedAuthIdentity {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<TrustedAuthIdentity>;
  return (
    candidate[TRUSTED_IDENTITY_BRAND] === true &&
    typeof candidate.userId === 'string' &&
    candidate.userId.trim().length > 0 &&
    Array.isArray(candidate.roles) &&
    candidate.roles.length > 0
  );
}

export interface AiRequestContext {
  readonly requestId: string;
  readonly identity: TrustedAuthIdentity;
  readonly module: string;
  readonly operation: string;
  readonly timestamp: string;
  readonly productId: string | null;
  readonly projectId: string | null;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly supabaseClient?: SupabaseClient;
  readonly creditsConsumed?: number;
  readonly referenceCurrency?: ReferenceCurrency;
}

export interface BuildAiRequestContextInput {
  requestId?: string;
  identity: TrustedAuthIdentity;
  module: string;
  operation: string;
  productId?: string | null;
  projectId?: string | null;
  metadata?: Record<string, unknown>;
  supabaseClient?: SupabaseClient;
  creditsConsumed?: number;
  referenceCurrency?: ReferenceCurrency;
}

export function createAiRequestContext(input: BuildAiRequestContextInput): AiRequestContext {
  if (!isTrustedAuthIdentity(input.identity)) {
    throw new AiCoreError({
      code: 'AUTHENTICATION_ERROR',
      internalDiagnostics:
        'Identidade não confiável: apenas TrustedAuthIdentity emitida após autenticação validada é aceite.',
      requestId: input.requestId,
    });
  }

  const requestId =
    typeof input.requestId === 'string' && input.requestId.trim().length > 0
      ? input.requestId.trim()
      : `aicore_${randomUUID()}`;

  return Object.freeze({
    requestId,
    identity: input.identity,
    module: input.module,
    operation: input.operation,
    timestamp: new Date().toISOString(),
    productId: input.productId ?? null,
    projectId: input.projectId ?? null,
    metadata: Object.freeze({ ...(input.metadata || {}) }),
    supabaseClient: input.supabaseClient,
    creditsConsumed: input.creditsConsumed,
    referenceCurrency: input.referenceCurrency,
  });
}
