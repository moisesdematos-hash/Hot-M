/**
 * HOT-M AI Core — Standardized Errors & Secret-Safe Normalizer (Etapa 8.2 / Momento 2)
 * Separa rigorosamente a mensagem pública (segura para o cliente, nunca expõe
 * segredos, stack traces ou mensagens brutas de fornecedores) do diagnóstico interno sanitizado.
 */

export type AiCoreErrorCode =
  | 'VALIDATION_ERROR'
  | 'AUTHENTICATION_ERROR'
  | 'AUTHORIZATION_ERROR'
  | 'POLICY_VIOLATION'
  | 'PROVIDER_ERROR'
  | 'PROVIDER_TIMEOUT'
  | 'PROVIDER_UNAVAILABLE'
  | 'INTERNAL_ERROR'
  | 'CANCELLED';

export interface AiCorePublicError {
  code: AiCoreErrorCode;
  message: string;
  retryable: boolean;
  requestId?: string;
}

const PUBLIC_MESSAGES: Record<AiCoreErrorCode, string> = {
  VALIDATION_ERROR: 'Os parâmetros do pedido de IA são inválidos.',
  AUTHENTICATION_ERROR: 'Identidade autenticada obrigatória para executar operações de IA.',
  AUTHORIZATION_ERROR: 'Sem permissão para executar esta operação de IA neste contexto.',
  POLICY_VIOLATION: 'A operação solicitada viola as políticas técnicas do AI Core.',
  PROVIDER_ERROR: 'O fornecedor de IA não conseguiu processar o pedido.',
  PROVIDER_TIMEOUT: 'O pedido de IA excedeu o tempo limite configurado.',
  PROVIDER_UNAVAILABLE: 'Os serviços de IA estão temporariamente indisponíveis.',
  INTERNAL_ERROR: 'Erro interno ao processar o pedido de IA.',
  CANCELLED: 'A operação de IA foi cancelada.',
};

const RETRYABLE_CODES = new Set<AiCoreErrorCode>([
  'PROVIDER_TIMEOUT',
  'PROVIDER_UNAVAILABLE',
]);

/**
 * Remove segredos, chaves API, tokens Bearer/JWT, credenciais em URLs e stack traces
 * antes de qualquer armazenamento ou diagnóstico interno.
 */
export function sanitizeDiagnosticText(raw: string): string {
  if (!raw) return '';
  const withoutStack = raw.split(/\r?\n\s+at\s+/)[0] || raw;
  return withoutStack
    // Bearer / JWT / API keys comuns (Groq, OpenAI, Gemini, Anthropic, Supabase)
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/\b(gsk_[A-Za-z0-9_-]{8,}|sk-[A-Za-z0-9_-]{8,}|AIza[0-9A-Za-z_-]{10,}|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)\b/g, '[REDACTED_SECRET]')
    .replace(/(api[_-]?key|token|secret|password|authorization)\s*[:=]\s*['"]?[^\s'",;]+['"]?/gi, '$1=[REDACTED]')
    .replace(/(https?:\/\/)([^:@\s]+):([^@\s]+)@/gi, '$1[REDACTED]:[REDACTED]@')
    .slice(0, 400);
}

export class AiCoreError extends Error {
  public readonly code: AiCoreErrorCode;
  public readonly retryable: boolean;
  public readonly publicMessage: string;
  public readonly internalDiagnostics?: string;
  public readonly requestId?: string;

  constructor(params: {
    code: AiCoreErrorCode;
    publicMessage?: string;
    internalDiagnostics?: string;
    retryable?: boolean;
    requestId?: string;
  }) {
    const safePublic = params.publicMessage
      ? sanitizeDiagnosticText(params.publicMessage)
      : PUBLIC_MESSAGES[params.code];
    super(safePublic);
    this.name = 'AiCoreError';
    this.code = params.code;
    this.publicMessage = safePublic;
    this.retryable = params.retryable ?? RETRYABLE_CODES.has(params.code);
    this.internalDiagnostics = params.internalDiagnostics
      ? sanitizeDiagnosticText(params.internalDiagnostics)
      : undefined;
    this.requestId = params.requestId;
  }

  toPublicError(): AiCorePublicError {
    return {
      code: this.code,
      message: this.publicMessage,
      retryable: this.retryable,
      ...(this.requestId ? { requestId: this.requestId } : {}),
    };
  }
}

export function normalizeAiError(err: unknown, requestId?: string): AiCoreError {
  if (err instanceof AiCoreError) {
    if (requestId && !err.requestId) {
      return new AiCoreError({
        code: err.code,
        publicMessage: err.publicMessage,
        internalDiagnostics: err.internalDiagnostics,
        retryable: err.retryable,
        requestId,
      });
    }
    return err;
  }

  const rawMsg = err instanceof Error ? err.message : String(err ?? 'Unknown error');
  const errName = err instanceof Error ? err.name : '';

  if (errName === 'AbortError' || /\baborted\b|\bcancelled\b|\bcanceled\b/i.test(rawMsg)) {
    return new AiCoreError({
      code: 'CANCELLED',
      internalDiagnostics: rawMsg,
      retryable: false,
      requestId,
    });
  }

  if (/\btimeout\b|\btimed out\b|ETIMEDOUT/i.test(rawMsg)) {
    return new AiCoreError({
      code: 'PROVIDER_TIMEOUT',
      internalDiagnostics: rawMsg,
      retryable: true,
      requestId,
    });
  }

  if (/429|rate.?limit|503|unavailable|overloaded/i.test(rawMsg)) {
    return new AiCoreError({
      code: 'PROVIDER_UNAVAILABLE',
      internalDiagnostics: rawMsg,
      retryable: true,
      requestId,
    });
  }

  // Nunca expõe rawMsg do fornecedor na mensagem pública (vai apenas sanitizada para internalDiagnostics)
  return new AiCoreError({
    code: 'INTERNAL_ERROR',
    internalDiagnostics: rawMsg,
    retryable: false,
    requestId,
  });
}
