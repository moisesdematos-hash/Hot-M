import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import { checkRateLimit, rateLimitExceededResponse } from '@/core/security/rate-limiter';
import { AssistantOrchestrator } from '@/modules/agents/assistant-orchestrator';

const confirmSchema = z.object({
  confirmationId: z.string().uuid('confirmationId inválido'),
  decision: z.enum(['CONFIRM', 'REJECT']),
});

export async function POST(request: Request) {
  try {
    const rl = checkRateLimit(request, {
      bucket: 'assistant_confirm',
      limit: 5,
      windowMs: 60_000,
    });
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);

    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const body = await request.json();
    const parsed = confirmSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dados de confirmação inválidos', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const adminDb = getAdminOrFallbackClient(supabase);
    const orchestrator = new AssistantOrchestrator(supabase, adminDb);
    const result = await orchestrator.confirmAndExecuteAction({
      userId: session.id,
      roles: session.roles,
      confirmationId: parsed.data.confirmationId,
      decision: parsed.data.decision,
    });

    return NextResponse.json({
      success: result.status === 'EXECUTED' || result.status === 'REJECTED',
      ...result,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao processar confirmação';
    const status = message.includes('FORBIDDEN')
      ? 403
      : message.includes('NOT_FOUND')
      ? 404
      : message.includes('REPLAY_BLOCKED') || message.includes('EXPIRED')
      ? 409
      : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
