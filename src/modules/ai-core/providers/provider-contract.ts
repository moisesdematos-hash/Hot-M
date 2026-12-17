/**
 * HOT-M AI Core — Provider Integration Contract (Etapa 8.2 / Momento 2)
 * Contratos tipados independentes de fornecedor para futuros adaptadores
 * (OpenAI, Gemini, Anthropic, OpenRouter, Groq, Media).
 * Nenhuma chamada externa ou SDK proprietário é importado aqui.
 */

export type AiProviderId = 'GROQ' | 'GEMINI' | 'OPENROUTER' | 'OPENAI' | 'ANTHROPIC' | (string & {});

export type AiCapability =
  | 'TEXT_GENERATION'
  | 'STRUCTURED_JSON'
  | 'REASONING'
  | 'STREAMING'
  | 'TOOL_CALLING'
  | 'VISION'
  | 'AUDIO_TTS'
  | 'AUDIO_TRANSCRIPTION'
  | 'IMAGE_GENERATION'
  | 'VIDEO_GENERATION'
  | 'EMBEDDINGS'
  | 'LONG_CONTEXT';

export interface AiMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface AiUsageMetrics {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
}

export interface AiModelDescriptor {
  id: string;
  apiModelId: string;
  providerId: AiProviderId;
  capabilities: AiCapability[];
  contextWindow?: number;
  maxOutputTokens?: number;
  status: 'ACTIVE' | 'DEPRECATED' | 'RETIRED';
}

export interface AiProviderRequest {
  messages: AiMessage[];
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
  preferredModel?: string;
  timeoutMs?: number;
  preferLongFormCloud?: boolean;
  signal?: AbortSignal;
  providerExtensions?: Record<string, unknown>;
}

export interface AiProviderResponse {
  content: string;
  modelUsed: string;
  providerUsed: AiProviderId;
  usage?: AiUsageMetrics;
  latencyMs: number;
}

export interface AiProviderErrorInfo {
  providerId: AiProviderId;
  statusCode?: number;
  retryable: boolean;
  authFailure: boolean;
  rateLimited: boolean;
  modelDeprecated: boolean;
  safeMessage: string;
}

export interface AiProviderContract {
  readonly providerId: AiProviderId;
  supports(capability: AiCapability): boolean;
  execute(request: AiProviderRequest): Promise<AiProviderResponse>;
  classifyError(error: unknown): AiProviderErrorInfo;
}
