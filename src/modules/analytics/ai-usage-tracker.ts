import { AsyncLocalStorage } from 'async_hooks';
import type { SupabaseClient } from '@supabase/supabase-js';
import { registerAiUsageObserver, type GroqChatResult } from '@/core/ai/groq-client';
import {
  ProductEconomicsService,
  type RecordedAiUsageEvent,
  type ReferenceCurrency,
} from '@/modules/analytics/product-economics-service';

export interface AiUsageTrackingContext {
  client: SupabaseClient;
  userId: string;
  productId?: string | null;
  projectId?: string | null;
  operationType: string;
  creditsConsumed?: number;
  referenceCurrency?: ReferenceCurrency;
  metadata?: Record<string, unknown>;
  recordedEvents?: RecordedAiUsageEvent[];
  errors?: string[];
  creditsAttributed?: boolean;
}

const aiUsageStorage = new AsyncLocalStorage<AiUsageTrackingContext>();

/**
 * Executa uma rota ou serviço de geração de IA dentro de um contexto de rastreamento.
 * Todas as chamadas a `callGroqChatWithFailover` dentro do bloco registam automaticamente
 * fornecedor, modelo, tokens reais e custos em `ProductEconomicsService`.
 */
export function runWithAiUsageContext<T>(
  context: AiUsageTrackingContext,
  fn: () => Promise<T>
): Promise<T> {
  if (!context.recordedEvents) context.recordedEvents = [];
  if (!context.errors) context.errors = [];
  context.creditsAttributed = false;
  return aiUsageStorage.run(context, fn);
}

export function getActiveAiUsageContext(): AiUsageTrackingContext | undefined {
  return aiUsageStorage.getStore();
}

/**
 * Hook invocado pelo `groq-client.ts` sempre que qualquer fornecedor (Groq, Gemini,
 * OpenRouter ou OpenAI) devolve uma resposta válida.
 * Não interrompe a resposta de IA caso a tabela de custos ainda não esteja migrada,
 * mas regista explicitamente qualquer falha em `context.errors` (sem silenciamento cego).
 */
export async function recordCapturedAiResult(
  result: GroqChatResult
): Promise<RecordedAiUsageEvent | null> {
  const ctx = aiUsageStorage.getStore();
  if (!ctx) return null;

  try {
    const service = new ProductEconomicsService(ctx.client);
    const hasRealTokens =
      typeof result.usage?.promptTokens === 'number' &&
      typeof result.usage?.completionTokens === 'number';

    // Contabiliza creditsConsumed apenas uma única vez por contexto (evita duplicação em rotas multi-chamada)
    const creditsForThisEvent =
      !ctx.creditsAttributed && (ctx.creditsConsumed ?? 0) > 0
        ? ctx.creditsConsumed!
        : 0;
    if (creditsForThisEvent > 0) {
      ctx.creditsAttributed = true;
    }

    const event = await service.recordAiUsageCostEvent({
      userId: ctx.userId,
      productId: ctx.productId ?? null,
      projectId: ctx.projectId ?? null,
      provider: result.providerUsed || 'GROQ',
      modelId: result.modelUsed,
      operationType: ctx.operationType,
      inputTokens: hasRealTokens ? result.usage!.promptTokens! : null,
      outputTokens: hasRealTokens ? result.usage!.completionTokens! : null,
      creditsConsumed: creditsForThisEvent,
      referenceCurrency: ctx.referenceCurrency || 'AOA',
      metadata: {
        ...(ctx.metadata || {}),
        totalTokens: result.usage?.totalTokens ?? null,
        instrumentedBy: 'ai-usage-tracker',
      },
    });

    ctx.recordedEvents?.push(event);
    return event;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro desconhecido ao gravar custo IA';
    ctx.errors?.push(message);
    return null;
  }
}

// Regista o observador no groq-client sem introduzir dependência de async_hooks em bundles cliente
registerAiUsageObserver(async (result) => {
  await recordCapturedAiResult(result);
});
