export {
  AiCoreGateway,
  type AiGatewayExecutionOptions,
  type AiGatewayResponse,
} from './gateway/ai-core-gateway';

export {
  createTrustedAuthIdentity,
  isTrustedAuthIdentity,
  createAiRequestContext,
  type TrustedAuthIdentity,
  type TrustedAuthSource,
  type CreateTrustedIdentityInput,
  type AiRequestContext,
  type BuildAiRequestContextInput,
} from './context/request-context';

export {
  aiMessageSchema,
  aiGatewayRequestSchema,
  validateAiGatewayRequest,
  type AiGatewayRequest,
} from './validation/request-validator';

export {
  evaluateAiPolicy,
  type SupportedAiOperation,
  type AiPolicyDecision,
} from './policies/ai-policy-engine';

export {
  executeViaExistingProvider,
} from './execution/ai-execution-manager';

export {
  runWithinObservedAiContext,
} from './observability/ai-usage-observer';

export {
  AiCoreError,
  normalizeAiError,
  sanitizeDiagnosticText,
  type AiCoreErrorCode,
  type AiCorePublicError,
} from './errors/ai-core-errors';

export type {
  AiProviderId,
  AiCapability,
  AiMessage,
  AiUsageMetrics,
  AiModelDescriptor,
  AiProviderRequest,
  AiProviderResponse,
  AiProviderErrorInfo,
  AiProviderContract,
} from './providers/provider-contract';
