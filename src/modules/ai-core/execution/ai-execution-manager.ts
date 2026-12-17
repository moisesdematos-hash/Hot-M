import { callGroqChatWithFailover } from '@/core/ai/groq-client';
import type {
  AiProviderRequest,
  AiProviderResponse,
} from '@/modules/ai-core/providers/provider-contract';
import { AiCoreError, normalizeAiError } from '@/modules/ai-core/errors/ai-core-errors';

/**
 * Executa pedidos validados e autorizados delegando no mecanismo de execução existente
 * (`callGroqChatWithFailover`) sem criar um segundo motor de failover.
 * Suporta cancelamento via AbortSignal e timeout de guarda.
 */
export async function executeViaExistingProvider(
  request: AiProviderRequest,
  requestId: string
): Promise<AiProviderResponse> {
  if (request.signal?.aborted) {
    throw new AiCoreError({
      code: 'CANCELLED',
      internalDiagnostics: 'Pedido cancelado antes da execução via AbortSignal.',
      requestId,
    });
  }

  const startedAt = Date.now();
  const timeoutMs = request.timeoutMs ?? 22_000;

  let abortListener: (() => void) | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const executionPromise = callGroqChatWithFailover({
    messages: request.messages,
    temperature: request.temperature,
    maxTokens: request.maxTokens,
    jsonMode: request.jsonMode,
    preferredModel: request.preferredModel,
    timeoutMs,
    preferLongFormCloud: request.preferLongFormCloud,
  });

  const guardPromise = new Promise<never>((_, reject) => {
    if (request.signal) {
      abortListener = () => {
        reject(
          new AiCoreError({
            code: 'CANCELLED',
            internalDiagnostics: 'Execução cancelada durante processamento via AbortSignal.',
            requestId,
          })
        );
      };
      request.signal.addEventListener('abort', abortListener, { once: true });
    }

    timer = setTimeout(() => {
      reject(
        new AiCoreError({
          code: 'PROVIDER_TIMEOUT',
          internalDiagnostics: `Timeout global atingido após ${timeoutMs}ms.`,
          requestId,
        })
      );
    }, timeoutMs + 500);
  });

  try {
    const result = await Promise.race([executionPromise, guardPromise]);

    if (!result || !result.content) {
      throw new AiCoreError({
        code: 'PROVIDER_UNAVAILABLE',
        internalDiagnostics: 'Todos os fornecedores configurados falharam ou retornaram resposta vazia.',
        requestId,
      });
    }

    return {
      content: result.content,
      modelUsed: result.modelUsed,
      providerUsed: result.providerUsed || 'GROQ',
      usage: result.usage,
      latencyMs: Date.now() - startedAt,
    };
  } catch (err: unknown) {
    throw normalizeAiError(err, requestId);
  } finally {
    if (timer) clearTimeout(timer);
    if (request.signal && abortListener) {
      request.signal.removeEventListener('abort', abortListener);
    }
  }
}
