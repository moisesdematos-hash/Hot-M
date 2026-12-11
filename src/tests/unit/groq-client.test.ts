import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  isModelDeprecatedError,
  callGroqChatWithFailover,
  clearDiscoveredModelCache,
} from '@/core/ai/groq-client';

describe('Self-Healing Groq Client Unit Tests', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    clearDiscoveredModelCache();
  });

  it('detects decommissioned and deprecated model errors accurately', () => {
    expect(
      isModelDeprecatedError(400, '{"error":{"code":"model_decommissioned","message":"Model was decommissioned"}}')
    ).toBe(true);
    expect(isModelDeprecatedError(404, 'model_not_found')).toBe(true);
    expect(isModelDeprecatedError(401, 'Invalid API key')).toBe(false);
    expect(isModelDeprecatedError(429, 'Rate limit exceeded')).toBe(false);
  });

  it('automatically fails over to next active model when preferred model is decommissioned', async () => {
    const fetchMock = vi
      .fn()
      // 1st call: preferred model decommissioned
      .mockResolvedValueOnce({
        ok: false,
        status: 400,
        text: async () => '{"error":{"code":"model_decommissioned"}}',
      })
      // 2nd call: fallback model succeeds
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          choices: [{ message: { content: 'Resposta automática pós-failover!' } }],
        }),
      });

    vi.stubGlobal('fetch', fetchMock);

    const res = await callGroqChatWithFailover({
      apiKey: 'gsk_test_key',
      preferredModel: 'llama-3.1-70b-versatile-old',
      messages: [{ role: 'user', content: 'Olá' }],
    });

    expect(res).not.toBeNull();
    expect(res?.content).toBe('Resposta automática pós-failover!');
    expect(res?.modelUsed).toBe('llama-3.3-70b-versatile');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
