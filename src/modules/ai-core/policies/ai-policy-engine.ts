import type { UserRole } from '@/core/security/rbac';
import type { AiRequestContext } from '@/modules/ai-core/context/request-context';
import type { AiGatewayRequest } from '@/modules/ai-core/validation/request-validator';

export type SupportedAiOperation =
  | 'CHAT_COMPLETION'
  | 'EBOOK_GENERATION'
  | 'EBOOK_CHAPTER'
  | 'EBOOK_IDEATION'
  | 'EBOOK_REVIEW'
  | 'WHITEBOARD_GENERATION'
  | 'AGENT_MISSION'
  | 'ASSISTANT_HELP'
  | 'ASSISTANT_PREPARE'
  | 'LMS_TUTOR'
  | 'SALES_PAGE_COPY'
  | 'TEMPLATE_GENERATION'
  | 'COURSE_GENERATION'
  | 'MARKETING_360'
  | 'CREATIVE_AGENT_GENERATE'
  | 'CREATIVE_AGENT_DESIGN'
  | 'ADMIN_DIAGNOSTIC';

interface OperationPolicyRule {
  allowedRoles: readonly UserRole[];
  maxTokensLimit: number;
  maxTimeoutMs: number;
}

const ALL_AUTHENTICATED_ROLES: readonly UserRole[] = [
  'BUYER',
  'CREATOR',
  'AFFILIATE',
  'SUPPORT',
  'COMPLIANCE',
  'FINANCE',
  'ADMIN',
  'SUPER_ADMIN',
];

const CREATOR_AND_ADMIN_ROLES: readonly UserRole[] = [
  'CREATOR',
  'ADMIN',
  'SUPER_ADMIN',
];

const ADMIN_ONLY_ROLES: readonly UserRole[] = ['ADMIN', 'SUPER_ADMIN'];

const OPERATION_POLICY_MATRIX: Record<SupportedAiOperation, OperationPolicyRule> = {
  CHAT_COMPLETION: { allowedRoles: ALL_AUTHENTICATED_ROLES, maxTokensLimit: 8_192, maxTimeoutMs: 45_000 },
  EBOOK_GENERATION: { allowedRoles: CREATOR_AND_ADMIN_ROLES, maxTokensLimit: 8_192, maxTimeoutMs: 55_000 },
  EBOOK_CHAPTER: { allowedRoles: CREATOR_AND_ADMIN_ROLES, maxTokensLimit: 8_192, maxTimeoutMs: 55_000 },
  EBOOK_IDEATION: { allowedRoles: CREATOR_AND_ADMIN_ROLES, maxTokensLimit: 4_096, maxTimeoutMs: 45_000 },
  EBOOK_REVIEW: { allowedRoles: CREATOR_AND_ADMIN_ROLES, maxTokensLimit: 8_192, maxTimeoutMs: 55_000 },
  WHITEBOARD_GENERATION: { allowedRoles: CREATOR_AND_ADMIN_ROLES, maxTokensLimit: 8_192, maxTimeoutMs: 55_000 },
  AGENT_MISSION: { allowedRoles: CREATOR_AND_ADMIN_ROLES, maxTokensLimit: 4_096, maxTimeoutMs: 45_000 },
  ASSISTANT_HELP: { allowedRoles: ALL_AUTHENTICATED_ROLES, maxTokensLimit: 2_048, maxTimeoutMs: 30_000 },
  ASSISTANT_PREPARE: { allowedRoles: CREATOR_AND_ADMIN_ROLES, maxTokensLimit: 4_096, maxTimeoutMs: 45_000 },
  LMS_TUTOR: { allowedRoles: ALL_AUTHENTICATED_ROLES, maxTokensLimit: 2_048, maxTimeoutMs: 30_000 },
  SALES_PAGE_COPY: { allowedRoles: CREATOR_AND_ADMIN_ROLES, maxTokensLimit: 4_096, maxTimeoutMs: 45_000 },
  TEMPLATE_GENERATION: { allowedRoles: CREATOR_AND_ADMIN_ROLES, maxTokensLimit: 8_192, maxTimeoutMs: 55_000 },
  COURSE_GENERATION: { allowedRoles: CREATOR_AND_ADMIN_ROLES, maxTokensLimit: 8_192, maxTimeoutMs: 55_000 },
  MARKETING_360: { allowedRoles: CREATOR_AND_ADMIN_ROLES, maxTokensLimit: 4_096, maxTimeoutMs: 45_000 },
  CREATIVE_AGENT_GENERATE: { allowedRoles: CREATOR_AND_ADMIN_ROLES, maxTokensLimit: 8_192, maxTimeoutMs: 55_000 },
  CREATIVE_AGENT_DESIGN: { allowedRoles: CREATOR_AND_ADMIN_ROLES, maxTokensLimit: 4_096, maxTimeoutMs: 45_000 },
  ADMIN_DIAGNOSTIC: { allowedRoles: ADMIN_ONLY_ROLES, maxTokensLimit: 512, maxTimeoutMs: 15_000 },
};

export interface AiPolicyDecision {
  allowed: boolean;
  denialCode?: 'POLICY_VIOLATION' | 'AUTHORIZATION_ERROR';
  reason: string;
  appliedLimits?: {
    maxTokens: number;
    timeoutMs: number;
  };
  evaluatedAt: string;
}

/**
 * Avalia políticas técnicas e de autorização RBAC para uma operação do AI Core.
 * Não implementa regras comerciais de planos, preços ou créditos.
 */
export function evaluateAiPolicy(
  request: AiGatewayRequest,
  context: AiRequestContext
): AiPolicyDecision {
  const evaluatedAt = new Date().toISOString();
  const opKey = request.operation.toUpperCase() as SupportedAiOperation;
  const rule = OPERATION_POLICY_MATRIX[opKey];

  if (!rule) {
    return {
      allowed: false,
      denialCode: 'POLICY_VIOLATION',
      reason: `Operação de IA não suportada pela política do AI Core: ${request.operation}`,
      evaluatedAt,
    };
  }

  const hasAuthorizedRole = context.identity.roles.some((r) => rule.allowedRoles.includes(r));
  if (!hasAuthorizedRole) {
    return {
      allowed: false,
      denialCode: 'AUTHORIZATION_ERROR',
      reason: `Papel RBAC não autorizado para a operação ${opKey}.`,
      evaluatedAt,
    };
  }

  const effectiveMaxTokens = request.maxTokens
    ? Math.min(request.maxTokens, rule.maxTokensLimit)
    : rule.maxTokensLimit;

  const effectiveTimeoutMs = request.timeoutMs
    ? Math.min(request.timeoutMs, rule.maxTimeoutMs)
    : rule.maxTimeoutMs;

  return {
    allowed: true,
    reason: `Operação ${opKey} autorizada dentro dos limites técnicos.`,
    appliedLimits: {
      maxTokens: effectiveMaxTokens,
      timeoutMs: effectiveTimeoutMs,
    },
    evaluatedAt,
  };
}
