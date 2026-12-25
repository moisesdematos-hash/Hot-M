import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { AuthService } from '@/modules/auth/auth-service';
import {
  AiCoreError,
  createTrustedAuthIdentity,
  normalizeAiError,
} from '@/modules/ai-core';
import { CreativeDocumentSchema } from '@/modules/creative-agent/types';
import { applyDesignCommandViaGateway } from '@/modules/creative-agent/creative-intelligence-engine';

export const maxDuration = 60;

const ALLOWED_ROLES = new Set(['CREATOR', 'ADMIN', 'SUPER_ADMIN']);

const designCommandSchema = z.object({
  document: CreativeDocumentSchema,
  command: z.string().min(3, 'Escreva um comando de design para o agente.').max(1200),
  activeCardId: z.string().optional(),
});

/**
 * POST /api/v1/creative-agent/design
 * AI Design Agent endpoint: interprets natural-language visual design & editing commands
 * strictly through HOT-M's AI Core Gateway and returns localized, reversible, auditable edits.
 */
export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();
    if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

    const hasRole = session.roles.some((r) => ALLOWED_ROLES.has(r));
    if (!hasRole) {
      return NextResponse.json(
        { error: 'FORBIDDEN: Apenas Produtores ou Administradores podem usar o AI Design Agent.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = designCommandSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Pedido de design inválido.' },
        { status: 400 }
      );
    }

    const identity = createTrustedAuthIdentity({
      userId: session.id,
      roles: session.roles,
      authSource: 'SUPABASE_AUTH',
    });

    const result = await applyDesignCommandViaGateway(
      {
        document: parsed.data.document,
        command: parsed.data.command.trim(),
        activeCardId: parsed.data.activeCardId,
      },
      {
        identity,
        supabaseClient: supabase,
        creditsConsumed: 0,
      }
    );

    return NextResponse.json({
      success: true,
      document: result.document,
      summary: result.summary,
      scope: result.scope,
      requiresApproval: result.requiresApproval,
      approvalReason: result.approvalReason,
      modelUsed: result.modelUsed,
      providerUsed: result.providerUsed,
      requestId: result.requestId,
    });
  } catch (err: unknown) {
    const normalized = err instanceof AiCoreError ? err : normalizeAiError(err);
    const status =
      normalized.code === 'VALIDATION_ERROR'
        ? 400
        : normalized.code === 'AUTHENTICATION_ERROR'
        ? 401
        : normalized.code === 'AUTHORIZATION_ERROR' || normalized.code === 'POLICY_VIOLATION'
        ? 403
        : normalized.code === 'PROVIDER_TIMEOUT'
        ? 504
        : normalized.code === 'PROVIDER_UNAVAILABLE'
        ? 503
        : 500;
    return NextResponse.json(
      { error: normalized.publicMessage, code: normalized.code },
      { status }
    );
  }
}
