import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { createAdminSupabaseClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import { AiCreditsService } from '@/modules/ai-studio/ai-credits-service';

const grantSchema = z.object({
  userId: z.string().uuid('ID de utilizador inválido'),
  amount: z.number().int().min(1).max(100000),
  reason: z.string().min(2).max(120).optional().default('ADMIN_BONUS'),
  planTier: z.enum(['STARTER', 'PRO', 'AGENCY']).optional(),
});

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();
    if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

    const isAdmin = session.roles.some((r) => r === 'ADMIN' || r === 'SUPER_ADMIN');
    if (!isAdmin) {
      return NextResponse.json(
        { error: 'Acesso restrito a Administradores HOT-M' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = grantSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Dados inválidos para atribuir créditos' }, { status: 400 });
    }

    const admin = createAdminSupabaseClient();
    const wallet = await AiCreditsService.grantCredits({
      supabase: admin,
      ...parsed.data,
    });

    return NextResponse.json({
      success: true,
      wallet,
      message: `+${parsed.data.amount} créditos atribuídos com sucesso!`,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao atribuir créditos';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
