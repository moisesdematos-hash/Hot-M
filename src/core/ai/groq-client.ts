/**
 * Enterprise Self-Healing & Multi-Cloud AI Client (HOT-M)
 *
 * Guarantees near-zero AI failures across all HOT-M modules by combining 4 shields:
 * 1. Auto-discovery & failover when Groq deprecates/decommissions a model.
 * 2. Per-model failover on 429 (Rate Limit) and 5xx/timeout errors (since Groq limits are per-model).
 * 3. JSON auto-recovery & sanitizer (recovers from `json_validate_failed` and strips ```json fences).
 * 4. Multi-Cloud automatic backup: Groq -> Google Gemini (GEMINI_API_KEY) -> OpenRouter -> OpenAI.
 */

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
}

export interface GroqChatResult {
  content: string;
  modelUsed: string;
  providerUsed?: 'GROQ' | 'GEMINI' | 'OPENROUTER' | 'OPENAI';
}

const DEFAULT_FALLBACK_MODELS = [
  'llama-3.3-70b-versatile',
  'meta-llama/llama-4-scout-17b-16e-instruct',
  'llama-3.1-8b-instant',
  'openai/gpt-oss-120b',
];

const NON_CHAT_MODEL_PATTERNS = ['whisper', 'tts', 'guard', 'safeguard', 'prompt-guard', 'orpheus', 'playai'];

let cachedDiscoveredModel: { modelId: string; expiresAt: number } | null = null;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const DEFAULT_ATTEMPT_TIMEOUT_MS = 22_000; // 22s per model attempt so Vercel never hangs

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
      model: process.env.GEMINI_MODEL || 'gemini-2.0-flash',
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
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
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
      };
      const rawContent = data.choices?.[0]?.message?.content;
      if (rawContent && rawContent.trim()) {
        const finalContent = options.jsonMode ? extractCleanJsonString(rawContent) : rawContent;
        return {
          content: finalContent,
          modelUsed: b.model,
          providerUsed: b.provider,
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
  const timeoutMs = options.timeoutMs ?? DEFAULT_ATTEMPT_TIMEOUT_MS;
  const apiKey = options.apiKey ?? process.env.GROQ_API_KEY;

  if (apiKey && apiKey.trim()) {
    const preferred = options.preferredModel ?? process.env.GROQ_MODEL ?? 'llama-3.3-70b-versatile';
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
      | { ok: true; content: string }
      | { ok: false; deprecated: boolean; retryable: boolean; jsonFailed: boolean; authFailed: boolean }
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
        };
        const rawContent = data.choices?.[0]?.message?.content;
        if (rawContent) {
          const content = options.jsonMode ? extractCleanJsonString(rawContent) : rawContent;
          return { ok: true, content };
        }
        return { ok: false, deprecated: false, retryable: true, jsonFailed: false, authFailed: false };
      }

      const errText = await res.text().catch(() => '');
      return {
        ok: false,
        deprecated: isModelDeprecatedError(res.status, errText),
        retryable: isRetryableModelError(res.status),
        jsonFailed: useStrictJsonFormat && isJsonValidateFailedError(res.status, errText),
        authFailed: res.status === 401 || res.status === 403,
      };
    };

    let sawDeprecation = false;

    for (const model of queue) {
      if (triedModels.has(model)) continue;
      triedModels.add(model);

      try {
        let result = await attemptModel(model, Boolean(options.jsonMode));
        // Auto-recover from Groq strict json_validate_failed by retrying without strict response_format
        if (!result.ok && result.jsonFailed) {
          result = await attemptModel(model, false);
        }

        if (result.ok) {
          return { content: result.content, modelUsed: model, providerUsed: 'GROQ' };
        }
        if (result.authFailed) {
          // Invalid Groq API key -> break out to try backup cloud providers
          break;
        }
        if (result.deprecated) {
          sawDeprecation = true;
          continue;
        }
        if (result.retryable) {
          // 429 rate-limit or 5xx on this model -> seamlessly try next Groq model!
          continue;
        }
      } catch {
        // Network timeout / abort on this model -> try next model in queue!
        continue;
      }
    }

    // Query Groq /models live if all listed models were deprecated
    if (sawDeprecation) {
      clearDiscoveredModelCache();
      const discovered = await discoverActiveGroqModel(apiKey);
      if (discovered && !triedModels.has(discovered)) {
        try {
          const result = await attemptModel(discovered, Boolean(options.jsonMode));
          if (result.ok) {
            return { content: result.content, modelUsed: discovered, providerUsed: 'GROQ' };
          }
        } catch {
          // Proceed to multi-cloud backup below
        }
      }
    }
  }

  // Shield 4: Multi-Cloud Backup (Google Gemini / OpenRouter / OpenAI) if configured
  return callBackupCloudProviders(options, timeoutMs);
}
