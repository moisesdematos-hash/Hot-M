/**
 * Enterprise Self-Healing & Multi-Cloud AI Client (HOT-M)
 *
 * Guarantees near-zero AI failures across all HOT-M modules by combining 4 shields:
 * 1. Auto-discovery & failover when Groq deprecates/decommissions a model.
 * 2. Per-model failover on 429 (Rate Limit) and 5xx/timeout errors (since Groq limits are per-model).
 * 3. JSON auto-recovery & sanitizer (recovers from `json_validate_failed` and strips ```json fences).
 * 4. Multi-Cloud automatic backup: Groq -> Google Gemini (GEMINI_API_KEY) -> OpenRouter -> OpenAI.
 */

type AiUsageObserver = (result: GroqChatResult) => Promise<void> | void;
let aiUsageObserver: AiUsageObserver | null = null;

export function registerAiUsageObserver(observer: AiUsageObserver | null): void {
  aiUsageObserver = observer;
}

export interface GroqChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface GroqChatOptions {
  messages: GroqChatMessage[];
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
  apiKey?: string;
  preferredModel?: string;
  timeoutMs?: number;
  preferLongFormCloud?: boolean;
}

export interface AiTokenUsage {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
}

export interface GroqChatResult {
  content: string;
  modelUsed: string;
  providerUsed?: 'GROQ' | 'GEMINI' | 'OPENROUTER' | 'OPENAI';
  usage?: AiTokenUsage;
}

const DEFAULT_FALLBACK_MODELS = [
  'openai/gpt-oss-120b',
  'meta-llama/llama-4-scout-17b-16e-instruct',
  'qwen/qwen3-32b',
  'llama-3.3-70b-versatile',
  'llama-3.1-8b-instant',
];

const NON_CHAT_MODEL_PATTERNS = ['whisper', 'tts', 'guard', 'safeguard', 'prompt-guard', 'orpheus', 'playai'];

let cachedDiscoveredModel: { modelId: string; expiresAt: number } | null = null;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const DEFAULT_ATTEMPT_TIMEOUT_MS = 22_000; // 22s per model attempt so Vercel never hangs

export interface AiHealthSnapshot {
  status: 'GREEN' | 'YELLOW' | 'RED';
  statusLabel: string;
  recommendation: string;
  providersConfigured: {
    groq: boolean;
    gemini: boolean;
    openrouter: boolean;
    openai: boolean;
  };
  metrics: {
    totalRequests: number;
    successfulRequests: number;
    rateLimit429Count: number;
    modelFailoverCount: number;
    backupCloudCount: number;
    exhaustedFallbackCount: number;
    avgLatencyMs: number;
    lastLatencyMs: number | null;
    lastModelUsed: string | null;
    lastProviderUsed: string | null;
    lastErrorSummary: string | null;
    lastUpdatedAt: string | null;
  };
}

const aiTelemetry = {
  totalRequests: 0,
  successfulRequests: 0,
  rateLimit429Count: 0,
  modelFailoverCount: 0,
  backupCloudCount: 0,
  exhaustedFallbackCount: 0,
  totalLatencyMs: 0,
  lastLatencyMs: null as number | null,
  lastModelUsed: null as string | null,
  lastProviderUsed: null as string | null,
  lastErrorSummary: null as string | null,
  lastUpdatedAt: null as string | null,
  lastOverloadAlertAt: 0,
};

export function resetAiTelemetry(): void {
  aiTelemetry.totalRequests = 0;
  aiTelemetry.successfulRequests = 0;
  aiTelemetry.rateLimit429Count = 0;
  aiTelemetry.modelFailoverCount = 0;
  aiTelemetry.backupCloudCount = 0;
  aiTelemetry.exhaustedFallbackCount = 0;
  aiTelemetry.totalLatencyMs = 0;
  aiTelemetry.lastLatencyMs = null;
  aiTelemetry.lastModelUsed = null;
  aiTelemetry.lastProviderUsed = null;
  aiTelemetry.lastErrorSummary = null;
  aiTelemetry.lastUpdatedAt = null;
}

export function getAiHealthSnapshot(): AiHealthSnapshot {
  const providersConfigured = {
    groq: Boolean(process.env.GROQ_API_KEY?.trim()),
    gemini: Boolean(process.env.GEMINI_API_KEY?.trim()),
    openrouter: Boolean(process.env.OPENROUTER_API_KEY?.trim()),
    openai: Boolean(process.env.OPENAI_API_KEY?.trim()),
  };
  const anyCloudConfigured =
    providersConfigured.groq ||
    providersConfigured.gemini ||
    providersConfigured.openrouter ||
    providersConfigured.openai;

  const avgLatencyMs =
    aiTelemetry.successfulRequests > 0
      ? Math.round(aiTelemetry.totalLatencyMs / aiTelemetry.successfulRequests)
      : 0;

  let status: 'GREEN' | 'YELLOW' | 'RED' = 'GREEN';
  let statusLabel = '🟢 IA Saudável & Operacional';
  let recommendation = 'Tempo de resposta normal e zero esgotamento de cota.';

  if (!anyCloudConfigured || aiTelemetry.exhaustedFallbackCount > 0) {
    status = 'RED';
    statusLabel = !anyCloudConfigured
      ? '🔴 Nenhuma Chave de IA Configurada'
      : '🔴 Sobrecarga / Cota Esgotada Detetada';
    recommendation = !anyCloudConfigured
      ? 'Adicione GROQ_API_KEY nas variáveis de ambiente da Vercel.'
      : 'Todas as nuvens falharam pelo menos uma vez (caiu no Modo Template). Recomendado adicionar GEMINI_API_KEY como backup ou ativar Pay-as-you-go na Groq.';
  } else if (aiTelemetry.rateLimit429Count > 0 || aiTelemetry.backupCloudCount > 0 || avgLatencyMs > 8000) {
    status = 'YELLOW';
    statusLabel = '🟡 Carga Alta (Failover Automático Ativo)';
    recommendation =
      'O modelo principal atingiu limites 429 ou latência alta e o sistema rodou automaticamente nos modelos de reserva. Se aumentar, adicione GEMINI_API_KEY na Vercel.';
  }

  return {
    status,
    statusLabel,
    recommendation,
    providersConfigured,
    metrics: {
      totalRequests: aiTelemetry.totalRequests,
      successfulRequests: aiTelemetry.successfulRequests,
      rateLimit429Count: aiTelemetry.rateLimit429Count,
      modelFailoverCount: aiTelemetry.modelFailoverCount,
      backupCloudCount: aiTelemetry.backupCloudCount,
      exhaustedFallbackCount: aiTelemetry.exhaustedFallbackCount,
      avgLatencyMs,
      lastLatencyMs: aiTelemetry.lastLatencyMs,
      lastModelUsed: aiTelemetry.lastModelUsed,
      lastProviderUsed: aiTelemetry.lastProviderUsed,
      lastErrorSummary: aiTelemetry.lastErrorSummary,
      lastUpdatedAt: aiTelemetry.lastUpdatedAt,
    },
  };
}

async function notifyAdminsOnOverload(reason: string): Promise<void> {
  const now = Date.now();
  // Throttle to at most 1 automatic notification every 30 minutes
  if (now - aiTelemetry.lastOverloadAlertAt < 30 * 60 * 1000) return;
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return;
  aiTelemetry.lastOverloadAlertAt = now;

  try {
    const { createClient } = await import('@supabase/supabase-js');
    const admin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: adminRoles } = await admin
      .from('user_roles')
      .select('user_id, roles!inner(name)')
      .in('roles.name', ['ADMIN', 'SUPER_ADMIN'])
      .limit(10);

    const adminIds = Array.from(new Set((adminRoles || []).map((r) => r.user_id).filter(Boolean)));
    if (adminIds.length === 0) return;

    await admin.from('notifications').insert(
      adminIds.map((uid) => ({
        user_id: uid,
        title: '🔴 Alerta de Sobrecarga na IA HOT-M',
        message: `A cota de IA esgotou ou sofreu falha total (${reason}). O sistema manteve a operação em Modo Template. Verifique o Semáforo de IA no Painel Admin.`,
        link: '/dashboard/admin',
        type: 'ALERT',
        is_read: false,
      }))
    );
  } catch {
    // Non-blocking telemetry alert
  }
}

export function isModelDeprecatedError(status: number, bodyText: string): boolean {
  if (status !== 400 && status !== 404) return false;
  const lower = bodyText.toLowerCase();
  return (
    lower.includes('decommissioned') ||
    lower.includes('deprecated') ||
    lower.includes('model_not_found') ||
    lower.includes('does not exist') ||
    lower.includes('no longer supported')
  );
}

export function isRetryableModelError(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}

export function isJsonValidateFailedError(status: number, bodyText: string): boolean {
  if (status !== 400) return false;
  const lower = bodyText.toLowerCase();
  return lower.includes('json_validate_failed') || lower.includes('failed to generate json');
}

/**
 * Cleans markdown code fences (```json ... ```) and extracts valid JSON object/array
 * when jsonMode is enabled so callers never fail on `JSON.parse`.
 */
export function extractCleanJsonString(raw: string): string {
  const trimmed = raw.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch?.[1]?.trim() || trimmed;

  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    const slice = candidate.slice(firstBrace, lastBrace + 1);
    try {
      JSON.parse(slice);
      return slice;
    } catch {
      // fall through
    }
  }
  return candidate;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Dynamically discovers the best currently active chat model from Groq's /models endpoint.
 */
export async function discoverActiveGroqModel(apiKey: string): Promise<string | null> {
  if (cachedDiscoveredModel && Date.now() < cachedDiscoveredModel.expiresAt) {
    return cachedDiscoveredModel.modelId;
  }

  try {
    const res = await fetchWithTimeout(
      'https://api.groq.com/openai/v1/models',
      {
        method: 'GET',
        headers: { Authorization: `Bearer ${apiKey}` },
      },
      8_000
    );
    if (!res.ok) return null;

    const data = (await res.json()) as {
      data?: Array<{ id: string; active?: boolean; created?: number }>;
    };

    const candidates = (data.data || [])
      .filter((m) => m.active !== false)
      .filter((m) => {
        const lower = m.id.toLowerCase();
        return !NON_CHAT_MODEL_PATTERNS.some((pat) => lower.includes(pat));
      })
      .sort((a, b) => {
        const score = (id: string) => {
          const l = id.toLowerCase();
          if (l.includes('llama-4')) return 50;
          if (l.includes('llama-3.3') && l.includes('70b')) return 45;
          if (l.includes('70b') || l.includes('120b')) return 40;
          if (l.includes('llama')) return 30;
          if (l.includes('qwen') || l.includes('gpt-oss')) return 25;
          return 10;
        };
        const diff = score(b.id) - score(a.id);
        if (diff !== 0) return diff;
        return (b.created || 0) - (a.created || 0);
      });

    const chosen = candidates[0]?.id || null;
    if (chosen) {
      cachedDiscoveredModel = {
        modelId: chosen,
        expiresAt: Date.now() + CACHE_TTL_MS,
      };
    }
    return chosen;
  } catch {
    return null;
  }
}

export function clearDiscoveredModelCache(): void {
  cachedDiscoveredModel = null;
}

/**
 * Calls an OpenAI-compatible backup cloud provider (Google Gemini, OpenRouter, or OpenAI).
 */
async function callBackupCloudProviders(
  options: GroqChatOptions,
  timeoutMs: number
): Promise<GroqChatResult | null> {
  const backups: Array<{
    provider: 'GEMINI' | 'OPENROUTER' | 'OPENAI';
    key: string | undefined;
    endpoint: string;
    model: string;
  }> = [
    {
      provider: 'GEMINI',
      key: process.env.GEMINI_API_KEY,
      endpoint: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
      model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
    },
    {
      provider: 'OPENROUTER',
      key: process.env.OPENROUTER_API_KEY,
      endpoint: 'https://openrouter.ai/api/v1/chat/completions',
      model: process.env.OPENROUTER_MODEL || 'meta-llama/llama-3.3-70b-instruct',
    },
    {
      provider: 'OPENAI',
      key: process.env.OPENAI_API_KEY,
      endpoint: 'https://api.openai.com/v1/chat/completions',
      model: process.env.OPENAI_MODEL || 'gpt-5-mini',
    },
  ];

  for (const b of backups) {
    if (!b.key || !b.key.trim()) continue;
    try {
      const payload: Record<string, unknown> = {
        model: b.model,
        temperature: options.temperature ?? 0.6,
        messages: options.messages,
      };
      if (options.maxTokens) payload.max_tokens = options.maxTokens;
      if (options.jsonMode && b.provider !== 'OPENROUTER') {
        payload.response_format = { type: 'json_object' };
      }

      const res = await fetchWithTimeout(
        b.endpoint,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${b.key.trim()}`,
          },
          body: JSON.stringify(payload),
        },
        timeoutMs
      );

      if (!res.ok) continue;
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
      };
      const rawContent = data.choices?.[0]?.message?.content;
      if (rawContent && rawContent.trim()) {
        const finalContent = options.jsonMode ? extractCleanJsonString(rawContent) : rawContent;
        const usage: AiTokenUsage | undefined = data.usage
          ? {
              promptTokens:
                typeof data.usage.prompt_tokens === 'number' ? data.usage.prompt_tokens : undefined,
              completionTokens:
                typeof data.usage.completion_tokens === 'number'
                  ? data.usage.completion_tokens
                  : undefined,
              totalTokens:
                typeof data.usage.total_tokens === 'number' ? data.usage.total_tokens : undefined,
            }
          : undefined;
        return {
          content: finalContent,
          modelUsed: b.model,
          providerUsed: b.provider,
          usage,
        };
      }
    } catch {
      continue;
    }
  }

  return null;
}

/**
 * Sends a chat completion request to Groq with automatic multi-model & multi-cloud failover.
 */
export async function callGroqChatWithFailover(
  options: GroqChatOptions
): Promise<GroqChatResult | null> {
  const startedAt = Date.now();
  aiTelemetry.totalRequests += 1;
  aiTelemetry.lastUpdatedAt = new Date().toISOString();

  const timeoutMs = options.timeoutMs ?? DEFAULT_ATTEMPT_TIMEOUT_MS;
  const apiKey = options.apiKey ?? process.env.GROQ_API_KEY;

  // For long-form e-books/chapters, prefer high-TPM Gemini / OpenRouter / OpenAI first when configured
  if (options.preferLongFormCloud && !options.apiKey) {
    const longFormResult = await callBackupCloudProviders(options, timeoutMs);
    if (longFormResult) {
      const elapsed = Date.now() - startedAt;
      aiTelemetry.successfulRequests += 1;
      aiTelemetry.totalLatencyMs += elapsed;
      aiTelemetry.lastLatencyMs = elapsed;
      aiTelemetry.lastModelUsed = longFormResult.modelUsed;
      aiTelemetry.lastProviderUsed = longFormResult.providerUsed || 'GEMINI';
      if (aiUsageObserver) await aiUsageObserver(longFormResult);
      return longFormResult;
    }
  }

  if (apiKey && apiKey.trim()) {
    const preferred = options.preferredModel ?? process.env.GROQ_MODEL ?? 'openai/gpt-oss-120b';
    const triedModels = new Set<string>();

    const queue: string[] = [];
    if (cachedDiscoveredModel && Date.now() < cachedDiscoveredModel.expiresAt) {
      queue.push(cachedDiscoveredModel.modelId);
    }
    queue.push(preferred, ...DEFAULT_FALLBACK_MODELS);

    const attemptModel = async (
      model: string,
      useStrictJsonFormat: boolean
    ): Promise<
      | { ok: true; content: string; usage?: AiTokenUsage }
      | { ok: false; status: number; deprecated: boolean; retryable: boolean; jsonFailed: boolean; authFailed: boolean }
    > => {
      const bodyPayload: Record<string, unknown> = {
        model,
        temperature: options.temperature ?? 0.6,
        messages: options.messages,
      };
      if (options.maxTokens) bodyPayload.max_tokens = options.maxTokens;
      if (useStrictJsonFormat) bodyPayload.response_format = { type: 'json_object' };

      const res = await fetchWithTimeout(
        'https://api.groq.com/openai/v1/chat/completions',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify(bodyPayload),
        },
        timeoutMs
      );

      if (res.ok) {
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
          usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
        };
        const rawContent = data.choices?.[0]?.message?.content;
        if (rawContent) {
          const content = options.jsonMode ? extractCleanJsonString(rawContent) : rawContent;
          const usage: AiTokenUsage | undefined = data.usage
            ? {
                promptTokens:
                  typeof data.usage.prompt_tokens === 'number' ? data.usage.prompt_tokens : undefined,
                completionTokens:
                  typeof data.usage.completion_tokens === 'number'
                    ? data.usage.completion_tokens
                    : undefined,
                totalTokens:
                  typeof data.usage.total_tokens === 'number' ? data.usage.total_tokens : undefined,
              }
            : undefined;
          return { ok: true, content, usage };
        }
        return { ok: false, status: 200, deprecated: false, retryable: true, jsonFailed: false, authFailed: false };
      }

      const errText = await res.text().catch(() => '');
      return {
        ok: false,
        status: res.status,
        deprecated: isModelDeprecatedError(res.status, errText),
        retryable: isRetryableModelError(res.status),
        jsonFailed: useStrictJsonFormat && isJsonValidateFailedError(res.status, errText),
        authFailed: res.status === 401 || res.status === 403,
      };
    };

    let sawDeprecation = false;
    let attemptIndex = 0;

    for (const model of queue) {
      if (triedModels.has(model)) continue;
      triedModels.add(model);
      attemptIndex += 1;

      try {
        let result = await attemptModel(model, Boolean(options.jsonMode));
        if (!result.ok && result.jsonFailed) {
          result = await attemptModel(model, false);
        }

        if (result.ok) {
          const elapsed = Date.now() - startedAt;
          aiTelemetry.successfulRequests += 1;
          aiTelemetry.totalLatencyMs += elapsed;
          aiTelemetry.lastLatencyMs = elapsed;
          aiTelemetry.lastModelUsed = model;
          aiTelemetry.lastProviderUsed = 'GROQ';
          if (attemptIndex > 1) aiTelemetry.modelFailoverCount += 1;
          const groqRes: GroqChatResult = {
            content: result.content,
            modelUsed: model,
            providerUsed: 'GROQ',
            usage: result.usage,
          };
          if (aiUsageObserver) await aiUsageObserver(groqRes);
          return groqRes;
        }
        if (result.status === 429) {
          aiTelemetry.rateLimit429Count += 1;
          aiTelemetry.lastErrorSummary = `HTTP 429 Rate Limit no modelo ${model}`;
        }
        if (result.authFailed) {
          aiTelemetry.lastErrorSummary = 'HTTP 401/403 Chave Groq inválida ou expirada';
          break;
        }
        if (result.deprecated) {
          sawDeprecation = true;
          continue;
        }
        if (result.retryable) {
          continue;
        }
      } catch {
        aiTelemetry.lastErrorSummary = `Timeout/Rede ao chamar modelo ${model}`;
        continue;
      }
    }

    if (sawDeprecation) {
      clearDiscoveredModelCache();
      const discovered = await discoverActiveGroqModel(apiKey);
      if (discovered && !triedModels.has(discovered)) {
        try {
          const result = await attemptModel(discovered, Boolean(options.jsonMode));
          if (result.ok) {
            const elapsed = Date.now() - startedAt;
            aiTelemetry.successfulRequests += 1;
            aiTelemetry.totalLatencyMs += elapsed;
            aiTelemetry.lastLatencyMs = elapsed;
            aiTelemetry.lastModelUsed = discovered;
            aiTelemetry.lastProviderUsed = 'GROQ';
            aiTelemetry.modelFailoverCount += 1;
            const discoveredRes: GroqChatResult = {
              content: result.content,
              modelUsed: discovered,
              providerUsed: 'GROQ',
              usage: result.usage,
            };
            if (aiUsageObserver) await aiUsageObserver(discoveredRes);
            return discoveredRes;
          }
        } catch {
          // Proceed to multi-cloud backup below
        }
      }
    }
  }

  // Shield 4: Multi-Cloud Backup (Google Gemini / OpenRouter / OpenAI) if configured
  const backupResult = await callBackupCloudProviders(options, timeoutMs);
  if (backupResult) {
    const elapsed = Date.now() - startedAt;
    aiTelemetry.successfulRequests += 1;
    aiTelemetry.backupCloudCount += 1;
    aiTelemetry.totalLatencyMs += elapsed;
    aiTelemetry.lastLatencyMs = elapsed;
    aiTelemetry.lastModelUsed = backupResult.modelUsed;
    aiTelemetry.lastProviderUsed = backupResult.providerUsed || 'BACKUP';
    if (aiUsageObserver) await aiUsageObserver(backupResult);
    return backupResult;
  }

  // All configured clouds failed or exhausted -> increment overload counter & alert Admin
  aiTelemetry.exhaustedFallbackCount += 1;
  if (!options.apiKey) {
    void notifyAdminsOnOverload(aiTelemetry.lastErrorSummary || 'Todas as nuvens indisponíveis');
  }
  return null;
}
