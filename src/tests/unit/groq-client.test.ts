import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  isModelDeprecatedError,
  isRetryableModelError,
  extractCleanJsonString,
  callGroqChatWithFailover,
  clearDiscoveredModelCache,
  getAiHealthSnapshot,
  resetAiTelemetry,
} from '@/core/ai/groq-client';

describe('Self-Healing & Multi-Cloud AI Client Unit Tests', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    clearDiscoveredModelCache();
    resetAiTelemetry();
    delete process.env.GEMINI_API_KEY;
    delete process.env.GROQ_API_KEY;
  });

  it('detects decommissioned/deprecated and retryable (429/5xx) errors accurately', () => {
    expect(
      isModelDeprecatedError(400, '{"error":{"code":"model_decommissioned","message":"Model was decommissioned"}}')
    ).toBe(true);
    expect(isModelDeprecatedError(404, 'model_not_found')).toBe(true);
    expect(isModelDeprecatedError(401, 'Invalid API key')).toBe(false);
    expect(isModelDeprecatedError(429, 'Rate limit exceeded')).toBe(false);
    expect(isRetryableModelError(429)).toBe(true);
    expect(isRetryableModelError(503)).toBe(true);
    expect(isRetryableModelError(401)).toBe(false);
  });

  it('automatically fails over to next active model when preferred model is decommissioned', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 400,
        text: async () => '{"error":{"code":"model_decommissioned"}}',
      })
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

  it('fails over across Groq models on 429 rate-limit instead of dropping early', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        text: async () => '{"error":{"message":"Rate limit reached for model"}}',
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          choices: [{ message: { content: 'Recuperado no 2º modelo após 429!' } }],
        }),
      });

    vi.stubGlobal('fetch', fetchMock);

    const res = await callGroqChatWithFailover({
      apiKey: 'gsk_test_key',
      messages: [{ role: 'user', content: 'Gerar aula' }],
    });

    expect(res?.content).toBe('Recuperado no 2º modelo após 429!');
    expect(res?.modelUsed).toBe('meta-llama/llama-4-scout-17b-16e-instruct');
  });

  it('recovers from json_validate_failed and strips markdown ```json fences', async () => {
    expect(extractCleanJsonString('Texto antes\n```json\n{"ok":true,"items":[1,2]}\n```\nFim')).toBe(
      '{"ok":true,"items":[1,2]}'
    );

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 400,
        text: async () => '{"error":{"code":"json_validate_failed"}}',
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          choices: [{ message: { content: '```json\n{"title":"Livro OK"}\n```' } }],
        }),
      });

    vi.stubGlobal('fetch', fetchMock);

    const res = await callGroqChatWithFailover({
      apiKey: 'gsk_test_key',
      jsonMode: true,
      messages: [{ role: 'user', content: 'JSON' }],
    });

    expect(res?.content).toBe('{"title":"Livro OK"}');
  });

  it('falls back to backup Google Gemini cloud when Groq fails completely', async () => {
    process.env.GEMINI_API_KEY = 'AIza_test_backup_key';

    const fetchMock = vi
      .fn()
      // Groq returns 401/down
      .mockResolvedValueOnce({
        ok: false,
        status: 401,
        text: async () => 'Groq key expired',
      })
      // Backup Gemini succeeds
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          choices: [{ message: { content: 'Respondido pela nuvem de reserva Gemini!' } }],
        }),
      });

    vi.stubGlobal('fetch', fetchMock);

    const res = await callGroqChatWithFailover({
      apiKey: 'gsk_bad_key',
      messages: [{ role: 'user', content: 'Teste multi-cloud' }],
    });

    expect(res?.content).toBe('Respondido pela nuvem de reserva Gemini!');
    expect(res?.providerUsed).toBe('GEMINI');

    const snapshot = getAiHealthSnapshot();
    expect(snapshot.status).toBe('YELLOW');
    expect(snapshot.metrics.backupCloudCount).toBe(1);
  });
});
