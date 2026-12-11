import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { AuthService } from '@/modules/auth/auth-service';
import { GamificationService } from '@/modules/gamification/gamification-service';

export async function GET() {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const service = new GamificationService(supabase);
    const [student, leaderboard] = await Promise.all([
      service.getStudentSummary(session.id),
      service.getTopAffiliatesLeaderboard(10).catch(() => []),
    ]);

    return NextResponse.json({
      success: true,
      student,
      leaderboard,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao carregar gamificação';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
