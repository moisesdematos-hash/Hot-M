import { z } from 'zod';
import { AiCoreError } from '@/modules/ai-core/errors/ai-core-errors';
import type { AiMessage } from '@/modules/ai-core/providers/provider-contract';

const FORBIDDEN_METADATA_KEYS = /^(api[_-]?key|secret|token|password|authorization|service[_-]?role)$/i;

export const aiMessageSchema = z.object({
  role: z.enum(['system', 'user', 'assistant']),
  content: z.string().min(1, 'Conteúdo da mensagem obrigatório').max(60_000, 'Mensagem excede limite máximo'),
});

export const aiGatewayRequestSchema = z.object({
  module: z.string().min(2).max(64),
  operation: z.string().min(2).max(64),
  messages: z.array(aiMessageSchema).min(1, 'Pelo menos uma mensagem é obrigatória').max(50),
  temperature: z.number().min(0).max(2).optional(),
  maxTokens: z.number().int().min(1).max(16_384).optional(),
  jsonMode: z.boolean().optional(),
  preferredModel: z.string().min(2).max(120).optional(),
  timeoutMs: z.number().int().min(500).max(60_000).optional(),
  preferLongFormCloud: z.boolean().optional(),
  productId: z.string().uuid().nullable().optional(),
  projectId: z.string().uuid().nullable().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export interface AiGatewayRequest {
  module: string;
  operation: string;
  messages: AiMessage[];
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
  preferredModel?: string;
  timeoutMs?: number;
  preferLongFormCloud?: boolean;
  productId?: string | null;
  projectId?: string | null;
  metadata?: Record<string, unknown>;
  signal?: AbortSignal;
}

export function validateAiGatewayRequest(
  raw: unknown,
  requestId?: string
): AiGatewayRequest {
  const parsed = aiGatewayRequestSchema.safeParse(raw);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    throw new AiCoreError({
      code: 'VALIDATION_ERROR',
      publicMessage: 'Pedido de IA inválido ou incompleto.',
      internalDiagnostics: firstIssue
        ? `${firstIssue.path.join('.') || 'request'}: ${firstIssue.message}`
        : 'Falha de validação Zod.',
      requestId,
    });
  }

  // Rejeitar chaves sensíveis em metadata para prevenir fuga de credenciais
  const meta = parsed.data.metadata;
  if (meta) {
    for (const key of Object.keys(meta)) {
      if (FORBIDDEN_METADATA_KEYS.test(key)) {
        throw new AiCoreError({
          code: 'VALIDATION_ERROR',
          publicMessage: 'Metadados do pedido contêm campos não permitidos.',
          internalDiagnostics: `Chave de metadata proibida: ${key}`,
          requestId,
        });
      }
    }
  }

  const signal =
    raw && typeof raw === 'object' && 'signal' in raw
      ? (raw as { signal?: AbortSignal }).signal
      : undefined;

  return {
    ...parsed.data,
    ...(signal ? { signal } : {}),
  };
}
