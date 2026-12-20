import { createHash, randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  isTrustedAuthIdentity,
  type TrustedAuthIdentity,
} from '@/modules/ai-core/context/request-context';

export type AiPlanTier = 'STARTER' | 'PRO' | 'AGENCY';

export type AiCreditOperationStatus =
  | 'RECEIVED'
  | 'DEBITED'
  | 'PROCESSING'
  | 'SUCCEEDED'
  | 'COMPENSATED'
  | 'FAILED'
  | 'UNKNOWN'
  | 'RECONCILIATION_REQUIRED';

export type AiCreditConsumeOutcome =
  | 'DEBIT_CREATED'
  | 'ALREADY_EXISTS'
  | 'INSUFFICIENT_CREDITS'
  | 'IDEMPOTENCY_CONFLICT'
  | 'INVALID_REQUEST'
  | 'UNLIMITED_BYPASS'
  | 'PERSISTENCE_ERROR';

export type AiCreditCompensateOutcome =
  | 'COMPENSATED'
  | 'ALREADY_COMPENSATED'
  | 'NOT_ELIGIBLE'
  | 'RECONCILIATION_REQUIRED'
  | 'DEBIT_NOT_FOUND'
  | 'INVALID_REQUEST'
  | 'UNAUTHORIZED_RECONCILIATION'
  | 'PERSISTENCE_ERROR';

export type AiCreditTransitionOutcome =
  | 'TRANSITIONED'
  | 'INVALID_TRANSITION'
  | 'NOT_FOUND'
  | 'INVALID_REQUEST'
  | 'PERSISTENCE_ERROR';

export type AiCreditExecutionFailureClassification = 'DEFINITIVE_FAILED' | 'UNCERTAIN_UNKNOWN';

export type AiCreditGrantType =
  | 'ADMIN_BONUS'
  | 'BILLING_SUBSCRIPTION'
  | 'BILLING_TOPUP'
  | 'ORDER_FULFILLMENT';

export type AiCreditGrantOutcome = 'GRANT_CREATED' | 'ALREADY_GRANTED';

export type AiCreditBillingProof =
  | {
      kind: 'ORDER';
      referenceId: string;
    }
  | {
      kind: 'LEDGER_TX';
      referenceId: string;
    };

export interface AiCreditGrantResult extends AiCreditWalletSummary {
  outcome: AiCreditGrantOutcome;
  grantTransactionId: string;
  idempotencyKey: string;
  requestHash: string;
}

export type AiCreditExecutionAction =
  | 'EXECUTE_NEW'
  | 'RETURN_CACHED_RESULT'
  | 'IN_PROGRESS_WAIT'
  | 'BLOCKED_DEBITED'
  | 'REQUIRE_RECONCILIATION'
  | 'BLOCKED_FAILED'
  | 'REJECTED_COMPENSATED'
  | 'REJECTED';

export class AiCreditServiceError extends Error {
  readonly code:
    | 'WALLET_READ_ERROR'
    | 'WALLET_CREATE_ERROR'
    | 'WALLET_INVALID_RESPONSE'
    | 'INVALID_USER_ID'
    | 'UNAUTHORIZED_GRANT'
    | 'INVALID_GRANT_TYPE'
    | 'COMPENSATION_BYPASS_BLOCKED'
    | 'MISSING_IDEMPOTENCY_KEY'
    | 'IDEMPOTENCY_CONFLICT'
    | 'MISSING_BILLING_PROOF'
    | 'UNVERIFIED_BILLING_PROOF'
    | 'DUPLICATE_GRANT'
    | 'GRANT_PERSISTENCE_ERROR';

  constructor(code: AiCreditServiceError['code'], message: string) {
    super(message);
    this.name = 'AiCreditServiceError';
    this.code = code;
  }
}

const VALID_GRANT_TYPES = new Set<AiCreditGrantType>([
  'ADMIN_BONUS',
  'BILLING_SUBSCRIPTION',
  'BILLING_TOPUP',
  'ORDER_FULFILLMENT',
]);
const ADMIN_GRANT_ROLES = new Set(['ADMIN', 'SUPER_ADMIN']);
const FULFILLMENT_GRANT_ROLES = new Set(['ADMIN', 'SUPER_ADMIN', 'FINANCE']);
const FORBIDDEN_COMPENSATION_META_KEYS = new Set([
  'debittransactionid',
  'originaldebittransactionid',
  'originaldebitkey',
  'operationid',
  'compensation',
  'refund',
  'estorno',
  'reembolso',
]);
const RECONCILIATION_OPERATOR_ROLES = new Set(['ADMIN', 'SUPER_ADMIN', 'FINANCE']);
const VALID_OPERATION_STATUSES = new Set<AiCreditOperationStatus>([
  'RECEIVED',
  'DEBITED',
  'PROCESSING',
  'SUCCEEDED',
  'COMPENSATED',
  'FAILED',
  'UNKNOWN',
  'RECONCILIATION_REQUIRED',
]);

function canonicalizeValue(value: unknown): unknown {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(canonicalizeValue);
  const record = value as Record<string, unknown>;
  const sorted: Record<string, unknown> = {};
  for (const key of Object.keys(record).sort()) {
    if (record[key] !== undefined) {
      sorted[key] = canonicalizeValue(record[key]);
    }
  }
  return sorted;
}

function unwrapSingleRpcRow(data: unknown): Record<string, unknown> | null {
  if (Array.isArray(data)) {
    const first = data[0];
    return first && typeof first === 'object' ? (first as Record<string, unknown>) : null;
  }
  if (data && typeof data === 'object') {
    return data as Record<string, unknown>;
  }
  return null;
}

function parseOperationStatus(value: unknown): AiCreditOperationStatus | null {
  return typeof value === 'string' && VALID_OPERATION_STATUSES.has(value as AiCreditOperationStatus)
    ? (value as AiCreditOperationStatus)
    : null;
}

export type AiCreditOperation =
  | 'WHITEBOARD'
  | 'COURSE'
  | 'EBOOK_CHAPTER'
  | 'REVIEW_OR_EXPAND'
  | 'MARKETING_360'
  | 'AUTO_PREPARE'
  | 'AVATAR_RENDER'
  | 'IMAGE_GENERATION'
  | 'BRAND_DNA_KIT';

export const AI_OPERATION_COSTS: Record<AiCreditOperation, number> = {
  WHITEBOARD: 3,
  COURSE: 10,
  EBOOK_CHAPTER: 5,
  REVIEW_OR_EXPAND: 2,
  MARKETING_360: 5,
  AUTO_PREPARE: 15,
  AVATAR_RENDER: 25,
  IMAGE_GENERATION: 2,
  BRAND_DNA_KIT: 10,
};

export const AI_PLANS = [
  {
    id: 'STARTER',
    tier: 'STARTER' as AiPlanTier,
    kind: 'SUBSCRIPTION' as const,
    name: 'Starter (Grátis)',
    priceAoa: 0,
    priceLabel: '0 Kz / mês',
    monthlyCredits: 30,
    productId: null,
    highlights: [
      '30 créditos grátis no Estúdio IA',
      'Whiteboard Studio 2.0 (720p/1080p)',
      'Estúdio Editorial (eBooks até 3 capítulos)',
    ],
  },
  {
    id: 'PRO',
    tier: 'PRO' as AiPlanTier,
    kind: 'SUBSCRIPTION' as const,
    name: 'HOT-M PRO',
    priceAoa: 9900,
    priceLabel: '9.900 Kz / mês',
    monthlyCredits: 300,
    productId: 'e0000001-0000-0000-0000-000000000001',
    highlights: [
      '300 créditos/mês no Estúdio IA',
      'Whiteboard 2.0 em 4K + Voz Neural HD no MP4',
      'Estúdio Editorial + YouTube → eBook + 8 Agentes IA',
    ],
  },
  {
    id: 'STUDIO',
    tier: 'AGENCY' as AiPlanTier,
    kind: 'SUBSCRIPTION' as const,
    name: 'HOT-M Studio & Agência',
    priceAoa: 24900,
    priceLabel: '24.900 Kz / mês',
    monthlyCredits: 1200,
    productId: 'e0000001-0000-0000-0000-000000000001',
    highlights: [
      '1.200 créditos/mês + prioridade na fila IA',
      'API Gateway (/dashboard/developer) + White-Label',
      'Suporte prioritário para equipas, escolas e agências',
    ],
  },
  {
    id: 'TOPUP_50',
    tier: 'STARTER' as AiPlanTier,
    kind: 'TOPUP' as const,
    name: 'Recarga Rápida (+50 Créditos)',
    priceAoa: 2500,
    priceLabel: '2.500 Kz (único)',
    monthlyCredits: 50,
    productId: 'e0000001-0000-0000-0000-000000000002',
    highlights: ['+50 créditos imediatos', 'Sem mensalidade', 'Ativação por Saldo ou Multicaixa'],
  },
  {
    id: 'TOPUP_200',
    tier: 'PRO' as AiPlanTier,
    kind: 'TOPUP' as const,
    name: 'Pacote Escala (+200 Créditos)',
    priceAoa: 8000,
    priceLabel: '8.000 Kz (único)',
    monthlyCredits: 200,
    productId: 'e0000001-0000-0000-0000-000000000002',
    highlights: ['+200 créditos imediatos (20% desc.)', 'Sem validade', 'Ativação por Saldo ou Multicaixa'],
  },
];

export interface AiCreditWalletSummary {
  userId: string;
  planTier: AiPlanTier;
  balanceCredits: number;
  monthlyAllowance: number;
  totalConsumed: number;
  isUnlimited: boolean;
}

export class AiCreditsService {
  static isUnlimitedRole(roles: string[] = []): boolean {
    return roles.some((r) => r === 'ADMIN' || r === 'SUPER_ADMIN');
  }

  static getOperationCost(operation: AiCreditOperation): number {
    return AI_OPERATION_COSTS[operation] ?? 1;
  }

  static async getWallet(
    supabase: SupabaseClient,
    userId: string,
    roles: string[] = []
  ): Promise<AiCreditWalletSummary> {
    const cleanUserId = typeof userId === 'string' ? userId.trim() : '';
    if (!cleanUserId) {
      throw new AiCreditServiceError('INVALID_USER_ID', 'Identificador de utilizador inválido para consulta de carteira.');
    }

    const isUnlimited = AiCreditsService.isUnlimitedRole(roles);

    let existing: Record<string, unknown> | null = null;
    try {
      const { data, error } = await supabase
        .from('ai_credit_wallets')
        .select('user_id, plan_tier, balance_credits, monthly_allowance, total_consumed')
        .eq('user_id', cleanUserId)
        .maybeSingle();

      if (error) {
        throw new AiCreditServiceError(
          'WALLET_READ_ERROR',
          'Não foi possível consultar a carteira de créditos IA na base de dados.'
        );
      }
      existing = (data as Record<string, unknown> | null) ?? null;
    } catch (err: unknown) {
      if (err instanceof AiCreditServiceError) throw err;
      throw new AiCreditServiceError(
        'WALLET_READ_ERROR',
        'Erro de comunicação ao consultar a carteira de créditos IA.'
      );
    }

    if (!existing) {
      const defaultBalance = isUnlimited ? 999999 : 30;
      const defaultPlan: AiPlanTier = isUnlimited ? 'AGENCY' : 'STARTER';

      try {
        const { error: createError } = await supabase
          .from('ai_credit_wallets')
          .upsert(
            {
              user_id: cleanUserId,
              plan_tier: defaultPlan,
              balance_credits: defaultBalance,
              monthly_allowance: defaultBalance,
              total_consumed: 0,
            },
            { onConflict: 'user_id' }
          );

        if (createError) {
          throw new AiCreditServiceError(
            'WALLET_CREATE_ERROR',
            'Não foi possível inicializar a carteira de créditos IA na base de dados.'
          );
        }
      } catch (err: unknown) {
        if (err instanceof AiCreditServiceError) throw err;
        throw new AiCreditServiceError(
          'WALLET_CREATE_ERROR',
          'Erro de comunicação ao inicializar a carteira de créditos IA.'
        );
      }

      return {
        userId: cleanUserId,
        planTier: defaultPlan,
        balanceCredits: defaultBalance,
        monthlyAllowance: defaultBalance,
        totalConsumed: 0,
        isUnlimited,
      };
    }

    const rawBalance = existing.balance_credits;
    const rawAllowance = existing.monthly_allowance;
    const rawConsumed = existing.total_consumed;
    const parsedBalance = typeof rawBalance === 'number' ? rawBalance : Number(rawBalance);
    const parsedAllowance = typeof rawAllowance === 'number' ? rawAllowance : Number(rawAllowance);
    const parsedConsumed = typeof rawConsumed === 'number' ? rawConsumed : Number(rawConsumed);
    const planTier = existing.plan_tier;

    if (
      rawBalance === null ||
      rawBalance === undefined ||
      !Number.isFinite(parsedBalance) ||
      parsedBalance < 0 ||
      !Number.isFinite(parsedAllowance) ||
      !Number.isFinite(parsedConsumed) ||
      (planTier !== 'STARTER' && planTier !== 'PRO' && planTier !== 'AGENCY')
    ) {
      throw new AiCreditServiceError(
        'WALLET_INVALID_RESPONSE',
        'Resposta inválida ou corrompida ao ler a carteira de créditos IA.'
      );
    }

    return {
      userId: cleanUserId,
      planTier,
      balanceCredits: isUnlimited ? 999999 : parsedBalance,
      monthlyAllowance: isUnlimited ? 999999 : parsedAllowance,
      totalConsumed: parsedConsumed,
      isUnlimited,
    };
  }

  static computeRequestHash(payload: unknown): string {
    const serialized = JSON.stringify(canonicalizeValue(payload));
    return createHash('sha256').update(serialized).digest('hex');
  }

  /**
   * Classifica falhas de execução de IA de forma conservadora:
   * - PROVIDER_TIMEOUT, perda de ligação/socket ou falhas inesperadas após início da execução -> UNCERTAIN_UNKNOWN.
   * - Apenas falhas comprovadamente anteriores à execução cobrável ou fallback não-editorial -> DEFINITIVE_FAILED.
   */
  static classifyExecutionFailure(params: {
    errorCode?: string | null;
    dispatchedToProvider: boolean;
    confirmedNoProviderOutput?: boolean;
    isNonEditorialFallback?: boolean;
  }): AiCreditExecutionFailureClassification {
    if (params.isNonEditorialFallback) {
      return 'DEFINITIVE_FAILED';
    }
    if (!params.dispatchedToProvider) {
      return 'DEFINITIVE_FAILED';
    }
    const code = (params.errorCode || '').toUpperCase();
    if (code === 'PROVIDER_UNAVAILABLE' && params.confirmedNoProviderOutput === true) {
      return 'DEFINITIVE_FAILED';
    }
    // PROVIDER_TIMEOUT, INTERNAL_ERROR, socket/network drop ou resultado incerto pós-envio
    return 'UNCERTAIN_UNKNOWN';
  }

  static async consumeCredits(params: {
    supabase: SupabaseClient;
    userId: string;
    roles?: string[];
    operation: AiCreditOperation;
    idempotencyKey?: string;
    requestHash?: string;
    productId?: string | null;
    projectId?: string | null;
    metadata?: Record<string, unknown>;
  }): Promise<{
    allowed: boolean;
    cost: number;
    remainingCredits: number;
    isUnlimited: boolean;
    outcome: AiCreditConsumeOutcome;
    executionAction: AiCreditExecutionAction;
    idempotencyGuaranteed: boolean;
    canReturnCachedResult?: boolean;
    operationId?: string | null;
    operationStatus?: AiCreditOperationStatus | null;
    debitTransactionId?: string | null;
    idempotencyKey?: string;
    requestHash?: string;
    resultPayload?: unknown;
    error?: string;
  }> {
    const cost = AiCreditsService.getOperationCost(params.operation);
    const isUnlimited = AiCreditsService.isUnlimitedRole(params.roles);

    if (isUnlimited) {
      return {
        allowed: true,
        cost: 0,
        remainingCredits: 999999,
        isUnlimited: true,
        outcome: 'UNLIMITED_BYPASS',
        executionAction: 'EXECUTE_NEW',
        idempotencyGuaranteed: Boolean(params.idempotencyKey?.trim()),
      };
    }

    const cleanUserId = typeof params.userId === 'string' ? params.userId.trim() : '';
    if (!cleanUserId || !Number.isInteger(cost) || cost <= 0) {
      return {
        allowed: false,
        cost: 0,
        remainingCredits: 0,
        isUnlimited: false,
        outcome: 'INVALID_REQUEST',
        executionAction: 'REJECTED',
        idempotencyGuaranteed: false,
        error: 'Parâmetros inválidos para consumo de créditos IA.',
      };
    }

    const hasStableKey =
      typeof params.idempotencyKey === 'string' && params.idempotencyKey.trim().length > 0;
    const idempotencyKey = hasStableKey
      ? params.idempotencyKey!.trim()
      : `ephemeral:${randomUUID()}`;

    const productId =
      params.productId ??
      (typeof params.metadata?.productId === 'string' ? params.metadata.productId : null);
    const projectId =
      params.projectId ??
      (typeof params.metadata?.projectId === 'string' ? params.metadata.projectId : null);

    const requestHash =
      typeof params.requestHash === 'string' && params.requestHash.trim().length > 0
        ? params.requestHash.trim()
        : AiCreditsService.computeRequestHash({
            userId: cleanUserId,
            operation: params.operation,
            productId,
            projectId,
            metadata: params.metadata || {},
          });

    try {
      const { data, error } = await params.supabase.rpc('consume_ai_credits_atomic', {
        p_user_id: cleanUserId,
        p_operation: params.operation,
        p_cost: cost,
        p_idempotency_key: idempotencyKey,
        p_request_hash: requestHash,
        p_product_id: productId,
        p_project_id: projectId,
        p_metadata: params.metadata || {},
      });

      if (error) {
        return {
          allowed: false,
          cost: 0,
          remainingCredits: 0,
          isUnlimited: false,
          outcome: 'PERSISTENCE_ERROR',
          executionAction: 'REJECTED',
          idempotencyGuaranteed: hasStableKey,
          idempotencyKey,
          requestHash,
          error: 'Falha ao confirmar débito atómico de créditos IA.',
        };
      }

      const row = unwrapSingleRpcRow(data);
      const outcome = typeof row?.outcome === 'string' ? row.outcome : null;
      const balance = typeof row?.balance_credits === 'number' ? row.balance_credits : null;
      const operationId = typeof row?.operation_id === 'string' ? row.operation_id : null;
      const operationStatus = parseOperationStatus(row?.operation_status);
      const debitTransactionId =
        typeof row?.debit_transaction_id === 'string' ? row.debit_transaction_id : null;

      if (outcome === 'DEBIT_CREATED' && balance !== null && operationId && debitTransactionId) {
        return {
          allowed: true,
          cost,
          remainingCredits: balance,
          isUnlimited: false,
          outcome: 'DEBIT_CREATED',
          executionAction: 'EXECUTE_NEW',
          idempotencyGuaranteed: hasStableKey,
          operationId,
          operationStatus: operationStatus || 'DEBITED',
          debitTransactionId,
          idempotencyKey,
          requestHash,
          resultPayload: row?.result_payload ?? null,
        };
      }

      // M2-AUD-04: ALREADY_EXISTS NUNCA autoriza nova execução paga (allowed: false em TODOS os estados)
      if (outcome === 'ALREADY_EXISTS' && balance !== null && operationId && operationStatus) {
        const base = {
          allowed: false as const,
          cost: 0,
          remainingCredits: balance,
          isUnlimited: false as const,
          outcome: 'ALREADY_EXISTS' as const,
          idempotencyGuaranteed: hasStableKey,
          operationId,
          operationStatus,
          debitTransactionId,
          idempotencyKey,
          requestHash,
        };

        switch (operationStatus) {
          case 'SUCCEEDED':
            return {
              ...base,
              executionAction: 'RETURN_CACHED_RESULT',
              canReturnCachedResult: true,
              resultPayload: row?.result_payload ?? null,
            };
          case 'PROCESSING':
            return {
              ...base,
              executionAction: 'IN_PROGRESS_WAIT',
              error: 'Operação já em curso para esta chave idempotente; nova execução bloqueada.',
            };
          case 'DEBITED':
            return {
              ...base,
              executionAction: 'BLOCKED_DEBITED',
              error: 'Débito já registado para esta chave; nova execução automática não autorizada.',
            };
          case 'UNKNOWN':
            return {
              ...base,
              executionAction: 'REQUIRE_RECONCILIATION',
              error: 'Operação em estado UNKNOWN; exige reconciliação antes de qualquer nova acção.',
            };
          case 'RECONCILIATION_REQUIRED':
            return {
              ...base,
              executionAction: 'REQUIRE_RECONCILIATION',
              error: 'Operação bloqueada até reconciliação autorizada por operador.',
            };
          case 'FAILED':
            return {
              ...base,
              executionAction: 'BLOCKED_FAILED',
              error: 'Operação anterior falhou definitivamente; utilize nova chave idempotente.',
            };
          case 'COMPENSATED':
            return {
              ...base,
              executionAction: 'REJECTED_COMPENSATED',
              error: 'Operação já compensada; reutilização da chave para nova execução rejeitada.',
            };
          default:
            return {
              ...base,
              executionAction: 'REJECTED',
              error: 'Estado existente da operação não permite nova execução.',
            };
        }
      }

      if (outcome === 'INSUFFICIENT_CREDITS' && balance !== null) {
        return {
          allowed: false,
          cost,
          remainingCredits: balance,
          isUnlimited: false,
          outcome: 'INSUFFICIENT_CREDITS',
          executionAction: 'REJECTED',
          idempotencyGuaranteed: hasStableKey,
          idempotencyKey,
          requestHash,
          error: `Saldo insuficiente de créditos IA (${balance} disponíveis, esta operação requer ${cost} créditos). Faça upgrade para o Plano Pro ou recarregue créditos!`,
        };
      }

      if (outcome === 'IDEMPOTENCY_CONFLICT') {
        return {
          allowed: false,
          cost: 0,
          remainingCredits: balance ?? 0,
          isUnlimited: false,
          outcome: 'IDEMPOTENCY_CONFLICT',
          executionAction: 'REJECTED',
          idempotencyGuaranteed: hasStableKey,
          operationId,
          operationStatus,
          debitTransactionId,
          idempotencyKey,
          requestHash,
          error: 'Chave de idempotência já utilizada com parâmetros diferentes.',
        };
      }

      if (outcome === 'INVALID_REQUEST') {
        return {
          allowed: false,
          cost: 0,
          remainingCredits: 0,
          isUnlimited: false,
          outcome: 'INVALID_REQUEST',
          executionAction: 'REJECTED',
          idempotencyGuaranteed: hasStableKey,
          idempotencyKey,
          requestHash,
          error: 'Pedido de consumo de créditos rejeitado por parâmetros inválidos.',
        };
      }

      // Fail-closed: resposta desconhecida ou incompleta da RPC nunca autoriza consumo
      return {
        allowed: false,
        cost: 0,
        remainingCredits: 0,
        isUnlimited: false,
        outcome: 'PERSISTENCE_ERROR',
        executionAction: 'REJECTED',
        idempotencyGuaranteed: hasStableKey,
        idempotencyKey,
        requestHash,
        error: 'Resposta inválida do serviço de créditos IA.',
      };
    } catch {
      // Fail-closed: erro de comunicação ou excepção da BD NUNCA devolve allowed: true
      return {
        allowed: false,
        cost: 0,
        remainingCredits: 0,
        isUnlimited: false,
        outcome: 'PERSISTENCE_ERROR',
        executionAction: 'REJECTED',
        idempotencyGuaranteed: hasStableKey,
        idempotencyKey,
        requestHash,
        error: 'Serviço de créditos IA temporariamente indisponível.',
      };
    }
  }

  static async compensateCredits(params: {
    supabase: SupabaseClient;
    userId: string;
    operation: AiCreditOperation | string;
    idempotencyKey: string;
    reason: string;
    metadata?: Record<string, unknown>;
    reconciled?: boolean;
    operatorIdentity?: TrustedAuthIdentity;
    reconciliationNote?: string;
  }): Promise<{
    compensated: boolean;
    alreadyCompensated: boolean;
    outcome: AiCreditCompensateOutcome;
    operationId?: string | null;
    operationStatus?: AiCreditOperationStatus | null;
    compensationTransactionId?: string | null;
    remainingCredits?: number | null;
    totalConsumed?: number | null;
    error?: string;
  }> {
    const cleanUserId = typeof params.userId === 'string' ? params.userId.trim() : '';
    const cleanOp = typeof params.operation === 'string' ? params.operation.trim() : '';
    const cleanKey = typeof params.idempotencyKey === 'string' ? params.idempotencyKey.trim() : '';
    const cleanReason = typeof params.reason === 'string' ? params.reason.trim() : '';
    const isReconciled = params.reconciled === true;

    if (!cleanUserId || !cleanOp || !cleanKey || !cleanReason) {
      return {
        compensated: false,
        alreadyCompensated: false,
        outcome: 'INVALID_REQUEST',
        error: 'Parâmetros obrigatórios em falta para compensação de créditos IA.',
      };
    }

    let reconciledBy: string | null = null;
    let reconciliationNote: string | null = null;

    if (isReconciled) {
      // p_reconciled_by só pode vir de TrustedAuthIdentity emitida no servidor com papel de operador autorizado
      if (
        !isTrustedAuthIdentity(params.operatorIdentity) ||
        !params.operatorIdentity.roles.some((r) => RECONCILIATION_OPERATOR_ROLES.has(r))
      ) {
        return {
          compensated: false,
          alreadyCompensated: false,
          outcome: 'UNAUTHORIZED_RECONCILIATION',
          error: 'Reconciliação de créditos requer identidade confiável de operador autorizado.',
        };
      }

      const note = typeof params.reconciliationNote === 'string' ? params.reconciliationNote.trim() : '';
      if (note.length < 5) {
        return {
          compensated: false,
          alreadyCompensated: false,
          outcome: 'INVALID_REQUEST',
          error: 'Nota de reconciliação obrigatória (mínimo 5 caracteres).',
        };
      }

      reconciledBy = params.operatorIdentity.userId;
      reconciliationNote = note;
    }

    try {
      const { data, error } = await params.supabase.rpc('compensate_ai_credits_atomic', {
        p_user_id: cleanUserId,
        p_operation: cleanOp,
        p_idempotency_key: cleanKey,
        p_reason: cleanReason,
        p_metadata: params.metadata || {},
        p_reconciled: isReconciled,
        p_reconciled_by: reconciledBy,
        p_reconciliation_note: reconciliationNote,
      });

      if (error) {
        return {
          compensated: false,
          alreadyCompensated: false,
          outcome: 'PERSISTENCE_ERROR',
          error: 'Falha ao executar compensação atómica de créditos IA.',
        };
      }

      const row = unwrapSingleRpcRow(data);
      const outcome = typeof row?.outcome === 'string' ? row.outcome : null;
      const operationId = typeof row?.operation_id === 'string' ? row.operation_id : null;
      const operationStatus = parseOperationStatus(row?.operation_status);
      const compensationTransactionId =
        typeof row?.compensation_transaction_id === 'string'
          ? row.compensation_transaction_id
          : null;
      const remainingCredits = typeof row?.balance_credits === 'number' ? row.balance_credits : null;
      const totalConsumed = typeof row?.total_consumed === 'number' ? row.total_consumed : null;

      if (outcome === 'COMPENSATED' && compensationTransactionId && remainingCredits !== null) {
        return {
          compensated: true,
          alreadyCompensated: false,
          outcome: 'COMPENSATED',
          operationId,
          operationStatus: operationStatus || 'COMPENSATED',
          compensationTransactionId,
          remainingCredits,
          totalConsumed,
        };
      }

      if (outcome === 'ALREADY_COMPENSATED') {
        return {
          compensated: true,
          alreadyCompensated: true,
          outcome: 'ALREADY_COMPENSATED',
          operationId,
          operationStatus: operationStatus || 'COMPENSATED',
          compensationTransactionId,
          remainingCredits,
          totalConsumed,
        };
      }

      if (
        outcome === 'NOT_ELIGIBLE' ||
        outcome === 'RECONCILIATION_REQUIRED' ||
        outcome === 'DEBIT_NOT_FOUND' ||
        outcome === 'INVALID_REQUEST'
      ) {
        return {
          compensated: false,
          alreadyCompensated: false,
          outcome,
          operationId,
          operationStatus,
          remainingCredits,
          totalConsumed,
          error: `Compensação não aplicada (${outcome}).`,
        };
      }

      return {
        compensated: false,
        alreadyCompensated: false,
        outcome: 'PERSISTENCE_ERROR',
        error: 'Resposta inválida da RPC de compensação de créditos IA.',
      };
    } catch {
      return {
        compensated: false,
        alreadyCompensated: false,
        outcome: 'PERSISTENCE_ERROR',
        error: 'Falha de comunicação ao compensar créditos IA.',
      };
    }
  }

  static async transitionOperationState(params: {
    supabase: SupabaseClient;
    operationId: string;
    userId: string;
    nextStatus: AiCreditOperationStatus;
    resultPayload?: Record<string, unknown> | null;
    errorCode?: string | null;
  }): Promise<{
    transitioned: boolean;
    outcome: AiCreditTransitionOutcome;
    operationId?: string | null;
    previousStatus?: AiCreditOperationStatus | null;
    currentStatus?: AiCreditOperationStatus | null;
    error?: string;
  }> {
    if (
      !params.operationId?.trim() ||
      !params.userId?.trim() ||
      !VALID_OPERATION_STATUSES.has(params.nextStatus)
    ) {
      return {
        transitioned: false,
        outcome: 'INVALID_REQUEST',
        error: 'Parâmetros inválidos para transição de estado da operação.',
      };
    }

    try {
      const { data, error } = await params.supabase.rpc('transition_ai_credit_operation_state', {
        p_operation_id: params.operationId.trim(),
        p_user_id: params.userId.trim(),
        p_next_status: params.nextStatus,
        p_result_payload: params.resultPayload ?? null,
        p_error_code: params.errorCode ?? null,
      });

      if (error) {
        return {
          transitioned: false,
          outcome: 'PERSISTENCE_ERROR',
          error: 'Falha ao persistir transição de estado da operação.',
        };
      }

      const row = unwrapSingleRpcRow(data);
      const outcome = typeof row?.outcome === 'string' ? row.outcome : null;
      const previousStatus = parseOperationStatus(row?.previous_status);
      const currentStatus = parseOperationStatus(row?.current_status);
      const operationId = typeof row?.operation_id === 'string' ? row.operation_id : params.operationId;

      if (outcome === 'TRANSITIONED' && currentStatus) {
        return {
          transitioned: true,
          outcome: 'TRANSITIONED',
          operationId,
          previousStatus,
          currentStatus,
        };
      }

      if (outcome === 'INVALID_TRANSITION' || outcome === 'NOT_FOUND' || outcome === 'INVALID_REQUEST') {
        return {
          transitioned: false,
          outcome,
          operationId,
          previousStatus,
          currentStatus,
          error: `Transição de estado rejeitada (${outcome}).`,
        };
      }

      return {
        transitioned: false,
        outcome: 'PERSISTENCE_ERROR',
        error: 'Resposta inválida da RPC de transição de estado.',
      };
    } catch {
      return {
        transitioned: false,
        outcome: 'PERSISTENCE_ERROR',
        error: 'Falha de comunicação ao transitar estado da operação.',
      };
    }
  }

  /**
   * M2-D: Concessão administrativa/comercial atómica, verificável e obrigatoriamente idempotente.
   * - M2-D-01: Executa transacção única via RPC PostgreSQL `grant_ai_credits_atomic` (SELECT ... FOR UPDATE).
   * - M2-D-02: Concessões comerciais (`BILLING_SUBSCRIPTION`, `BILLING_TOPUP`, `ORDER_FULFILLMENT`)
   *   exigem identidade `SERVER_VERIFIED` privilegiada + prova verificável na base de dados (`billingProof`).
   *   A identidade do utilizador (`SUPABASE_AUTH`) nunca constitui prova de pagamento.
   * - M2-D-03: `idempotencyKey` é obrigatório para todas as concessões; repetição com o mesmo hash
   *   devolve `ALREADY_GRANTED` sem crédito duplicado e payload divergente rejeita com `IDEMPOTENCY_CONFLICT`.
   */
  static async grantCredits(params: {
    supabase: SupabaseClient;
    userId: string;
    amount: number;
    reason: string;
    planTier?: AiPlanTier;
    grantType?: AiCreditGrantType;
    actorIdentity?: TrustedAuthIdentity;
    idempotencyKey?: string;
    billingProof?: AiCreditBillingProof;
    metadata?: Record<string, unknown>;
  }): Promise<AiCreditGrantResult> {
    const cleanUserId = typeof params.userId === 'string' ? params.userId.trim() : '';
    const cleanAmount = Number.isFinite(params.amount) ? Math.floor(params.amount) : 0;
    const cleanReason = typeof params.reason === 'string' ? params.reason.trim() : '';

    if (!cleanUserId || cleanAmount <= 0 || !cleanReason) {
      throw new AiCreditServiceError(
        'INVALID_GRANT_TYPE',
        'Parâmetros inválidos para concessão de créditos IA.'
      );
    }

    if (
      params.planTier !== undefined &&
      params.planTier !== 'STARTER' &&
      params.planTier !== 'PRO' &&
      params.planTier !== 'AGENCY'
    ) {
      throw new AiCreditServiceError(
        'INVALID_GRANT_TYPE',
        'Plano (planTier) inválido para concessão de créditos IA.'
      );
    }

    // 1. Exigir TrustedAuthIdentity emitida no servidor (nunca aceitar ausência ou objecto plano)
    if (!isTrustedAuthIdentity(params.actorIdentity)) {
      throw new AiCreditServiceError(
        'UNAUTHORIZED_GRANT',
        'Concessão de créditos requer identidade confiável (TrustedAuthIdentity) emitida no servidor.'
      );
    }

    // 2. Exigir grantType explícito na allowlist
    if (!params.grantType || !VALID_GRANT_TYPES.has(params.grantType)) {
      throw new AiCreditServiceError(
        'INVALID_GRANT_TYPE',
        'Tipo de concessão (grantType) obrigatório e restrito a ADMIN_BONUS, BILLING_SUBSCRIPTION, BILLING_TOPUP ou ORDER_FULFILLMENT.'
      );
    }

    // 3. M2-D-03: Exigir idempotencyKey obrigatório e estável para TODAS as concessões
    const cleanIdempotencyKey =
      typeof params.idempotencyKey === 'string' ? params.idempotencyKey.trim() : '';
    if (!cleanIdempotencyKey || cleanIdempotencyKey.toLowerCase().startsWith('ephemeral:')) {
      throw new AiCreditServiceError(
        'MISSING_IDEMPOTENCY_KEY',
        'idempotencyKey obrigatório e estável para todas as concessões de créditos IA.'
      );
    }

    // 4. Bloquear estruturalmente qualquer tentativa de usar grantCredits como compensação/estorno
    if (/(COMPENSAT|REFUND|ESTORNO|REEMBOLSO|REVERSAL|ROLLBACK)/i.test(cleanReason)) {
      throw new AiCreditServiceError(
        'COMPENSATION_BYPASS_BLOCKED',
        'grantCredits não pode ser utilizado para compensação ou estorno; utilize AiCreditsService.compensateCredits().'
      );
    }
    if (params.metadata) {
      for (const key of Object.keys(params.metadata)) {
        if (FORBIDDEN_COMPENSATION_META_KEYS.has(key.toLowerCase())) {
          throw new AiCreditServiceError(
            'COMPENSATION_BYPASS_BLOCKED',
            'Metadados de compensação/débito não são permitidos em grantCredits(); utilize compensateCredits().'
          );
        }
      }
    }

    // 5. M2-D-02: Autorização RBAC e prova comercial verificável por grantType
    const actor = params.actorIdentity;
    let sourceReference: string | null = null;

    if (params.grantType === 'ADMIN_BONUS') {
      if (!actor.roles.some((r) => ADMIN_GRANT_ROLES.has(r))) {
        throw new AiCreditServiceError(
          'UNAUTHORIZED_GRANT',
          'Concessão ADMIN_BONUS restrita a administradores autorizados.'
        );
      }
    } else {
      // BILLING_SUBSCRIPTION, BILLING_TOPUP e ORDER_FULFILLMENT exigem SERVER_VERIFIED privilegiado
      if (
        actor.authSource !== 'SERVER_VERIFIED' ||
        !actor.roles.some((r) => FULFILLMENT_GRANT_ROLES.has(r))
      ) {
        throw new AiCreditServiceError(
          'UNAUTHORIZED_GRANT',
          `Concessão ${params.grantType} requer contexto SERVER_VERIFIED privilegiado; identidade de utilizador não constitui prova de pagamento.`
        );
      }

      const proof = params.billingProof;
      const proofRef = typeof proof?.referenceId === 'string' ? proof.referenceId.trim() : '';
      if (!proof || !proofRef || (proof.kind !== 'ORDER' && proof.kind !== 'LEDGER_TX')) {
        throw new AiCreditServiceError(
          'MISSING_BILLING_PROOF',
          `Concessão ${params.grantType} exige prova verificável de pagamento/faturação (billingProof).`
        );
      }

      if (params.grantType === 'ORDER_FULFILLMENT' && proof.kind !== 'ORDER') {
        throw new AiCreditServiceError(
          'MISSING_BILLING_PROOF',
          'Concessão ORDER_FULFILLMENT exige billingProof do tipo ORDER.'
        );
      }

      // Verificação real na base de dados da prova comercial (fail-closed)
      if (proof.kind === 'ORDER') {
        const { data: orderRow, error: orderErr } = await params.supabase
          .from('orders')
          .select('id, buyer_id, status')
          .eq('id', proofRef)
          .maybeSingle();

        if (orderErr) {
          throw new AiCreditServiceError(
            'GRANT_PERSISTENCE_ERROR',
            'Falha ao verificar pedido comercial na base de dados.'
          );
        }
        if (
          !orderRow ||
          orderRow.status !== 'PAID' ||
          orderRow.buyer_id !== cleanUserId
        ) {
          throw new AiCreditServiceError(
            'UNVERIFIED_BILLING_PROOF',
            'Pedido comercial não confirmado (inexistente, não pago ou beneficiário divergente).'
          );
        }
        sourceReference = `order:${proofRef}`;
      } else {
        const { data: ledgerTx, error: txCheckErr } = await params.supabase
          .from('ledger_transactions')
          .select('id')
          .eq('id', proofRef)
          .maybeSingle();

        if (txCheckErr) {
          throw new AiCreditServiceError(
            'GRANT_PERSISTENCE_ERROR',
            'Falha ao verificar transacção de faturação no Ledger.'
          );
        }
        if (!ledgerTx) {
          throw new AiCreditServiceError(
            'UNVERIFIED_BILLING_PROOF',
            'Transacção de faturação não encontrada no Ledger.'
          );
        }

        const { data: debitEntry, error: debitCheckErr } = await params.supabase
          .from('ledger_entries')
          .select('id, direction, amount_minor')
          .eq('transaction_id', proofRef)
          .eq('direction', 'DEBIT')
          .limit(1)
          .maybeSingle();

        if (debitCheckErr) {
          throw new AiCreditServiceError(
            'GRANT_PERSISTENCE_ERROR',
            'Falha ao verificar débito confirmado no Ledger.'
          );
        }
        const debitMinor =
          debitEntry && debitEntry.amount_minor !== null && debitEntry.amount_minor !== undefined
            ? Number(debitEntry.amount_minor)
            : 0;
        if (!debitEntry || !Number.isFinite(debitMinor) || debitMinor <= 0) {
          throw new AiCreditServiceError(
            'UNVERIFIED_BILLING_PROOF',
            'Débito financeiro correspondente não confirmado no Ledger.'
          );
        }
        sourceReference = `ledger_tx:${proofRef}`;
      }
    }

    // 6. Calcular requestHash determinístico vinculado ao pedido completo
    const requestHash = AiCreditsService.computeRequestHash({
      userId: cleanUserId,
      amount: cleanAmount,
      grantType: params.grantType,
      reason: cleanReason,
      planTier: params.planTier ?? null,
      sourceReference,
    });

    // 7. M2-D-01: Executar concessão atómica numa única transacção PostgreSQL
    const { data, error } = await params.supabase.rpc('grant_ai_credits_atomic', {
      p_user_id: cleanUserId,
      p_amount: cleanAmount,
      p_grant_type: params.grantType,
      p_reason: cleanReason,
      p_idempotency_key: cleanIdempotencyKey,
      p_request_hash: requestHash,
      p_granted_by: actor.userId,
      p_source_reference: sourceReference,
      p_plan_tier: params.planTier ?? null,
      p_metadata: {
        ...(params.metadata || {}),
        grantedBySource: actor.authSource,
        ...(params.billingProof
          ? {
              billingProofKind: params.billingProof.kind,
              billingProofReferenceId: params.billingProof.referenceId.trim(),
            }
          : {}),
      },
    });

    if (error) {
      throw new AiCreditServiceError(
        'GRANT_PERSISTENCE_ERROR',
        'Falha ao executar concessão atómica de créditos IA.'
      );
    }

    const row = unwrapSingleRpcRow(data);
    const outcome = typeof row?.outcome === 'string' ? row.outcome : null;

    if (outcome === 'IDEMPOTENCY_CONFLICT') {
      throw new AiCreditServiceError(
        'IDEMPOTENCY_CONFLICT',
        'Conflito de idempotência: chave já utilizada com parâmetros distintos.'
      );
    }
    if (outcome === 'COMPENSATION_BYPASS_BLOCKED') {
      throw new AiCreditServiceError(
        'COMPENSATION_BYPASS_BLOCKED',
        'grantCredits não pode ser utilizado para compensação ou estorno.'
      );
    }
    if (outcome === 'MISSING_BILLING_PROOF') {
      throw new AiCreditServiceError(
        'MISSING_BILLING_PROOF',
        'Prova de faturação obrigatória para concessão comercial.'
      );
    }
    if (outcome === 'INVALID_REQUEST') {
      throw new AiCreditServiceError(
        'INVALID_GRANT_TYPE',
        'Pedido de concessão rejeitado por validação na base de dados.'
      );
    }

    if (
      (outcome === 'GRANT_CREATED' || outcome === 'ALREADY_GRANTED') &&
      typeof row?.grant_transaction_id === 'string' &&
      typeof row?.balance_credits === 'number' &&
      (row.plan_tier === 'STARTER' || row.plan_tier === 'PRO' || row.plan_tier === 'AGENCY') &&
      typeof row?.monthly_allowance === 'number' &&
      typeof row?.total_consumed === 'number'
    ) {
      return {
        outcome,
        grantTransactionId: row.grant_transaction_id,
        idempotencyKey: cleanIdempotencyKey,
        requestHash,
        userId: cleanUserId,
        planTier: row.plan_tier,
        balanceCredits: row.balance_credits,
        monthlyAllowance: row.monthly_allowance,
        totalConsumed: row.total_consumed,
        isUnlimited: false,
      };
    }

    throw new AiCreditServiceError(
      'GRANT_PERSISTENCE_ERROR',
      'Resposta inválida da RPC de concessão atómica de créditos IA.'
    );
  }
}
