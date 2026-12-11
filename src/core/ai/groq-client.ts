/**
 * Self-Healing Groq AI Client (HOT-M)
 * Automatically recovers when Groq deprecates or decommissions a model by:
 * 1. Trying the configured GROQ_MODEL first.
 * 2. Falling back through curated active models.
 * 3. Querying GET /openai/v1/models dynamically to discover the latest active chat model
 *    and caching it in memory for 6 hours.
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
}

export interface GroqChatResult {
  content: string;
  modelUsed: string;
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

/**
 * Dynamically discovers the best currently active chat model from Groq's /models endpoint.
 */
export async function discoverActiveGroqModel(apiKey: string): Promise<string | null> {
  if (cachedDiscoveredModel && Date.now() < cachedDiscoveredModel.expiresAt) {
    return cachedDiscoveredModel.modelId;
  }

  try {
    const res = await fetch('https://api.groq.com/openai/v1/models', {
      method: 'GET',
      headers: { Authorization: `Bearer ${apiKey}` },
    });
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
        // Prefer llama/gpt/qwen versatile or newest models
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
 * Sends a chat completion request to Groq with automatic failover if a model is decommissioned.
 */
export async function callGroqChatWithFailover(
  options: GroqChatOptions
): Promise<GroqChatResult | null> {
  const apiKey = options.apiKey ?? process.env.GROQ_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    return null;
  }

  const preferred = options.preferredModel ?? process.env.GROQ_MODEL ?? 'llama-3.3-70b-versatile';
  const triedModels = new Set<string>();

  const queue: string[] = [];
  if (cachedDiscoveredModel && Date.now() < cachedDiscoveredModel.expiresAt) {
    queue.push(cachedDiscoveredModel.modelId);
  }
  queue.push(preferred, ...DEFAULT_FALLBACK_MODELS);

  const attemptModel = async (
    model: string
  ): Promise<{ ok: true; content: string } | { ok: false; deprecated: boolean }> => {
    const bodyPayload: Record<string, unknown> = {
      model,
      temperature: options.temperature ?? 0.6,
      messages: options.messages,
    };
    if (options.maxTokens) bodyPayload.max_tokens = options.maxTokens;
    if (options.jsonMode) bodyPayload.response_format = { type: 'json_object' };

    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(bodyPayload),
    });

    if (res.ok) {
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = data.choices?.[0]?.message?.content;
      if (content) return { ok: true, content };
      return { ok: false, deprecated: false };
    }

    const errText = await res.text().catch(() => '');
    return { ok: false, deprecated: isModelDeprecatedError(res.status, errText) };
  };

  let sawDeprecation = false;

  for (const model of queue) {
    if (triedModels.has(model)) continue;
    triedModels.add(model);

    try {
      const result = await attemptModel(model);
      if (result.ok) {
        return { content: result.content, modelUsed: model };
      }
      if (result.deprecated) {
        sawDeprecation = true;
        continue;
      }
      // For non-deprecation errors (e.g. 401 invalid key, 429 rate limit), stop early
      return null;
    } catch {
      return null;
    }
  }

  // Last resort: query Groq /models live to auto-discover the newest active chat model
  if (sawDeprecation) {
    clearDiscoveredModelCache();
    const discovered = await discoverActiveGroqModel(apiKey);
    if (discovered && !triedModels.has(discovered)) {
      try {
        const result = await attemptModel(discovered);
        if (result.ok) {
          return { content: result.content, modelUsed: discovered };
        }
      } catch {
        return null;
      }
    }
  }

  return null;
}
