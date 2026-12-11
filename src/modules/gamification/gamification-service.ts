import { SupabaseClient } from '@supabase/supabase-js';

export interface GamificationBadge {
  id: string;
  name: string;
  emoji: string;
  description: string;
  unlocked: boolean;
}

export interface StudentGamificationSummary {
  totalXp: number;
  level: number;
  rankTitle: string;
  nextLevelXp: number;
  completedLessons: number;
  certificatesCount: number;
  badges: GamificationBadge[];
}

export interface AffiliateLeaderboardEntry {
  rank: number;
  affiliateName: string;
  salesCount: number;
  volumeFormatted: string;
  tierBadge: string;
}

export class GamificationService {
  private client: SupabaseClient;

  constructor(client: SupabaseClient) {
    this.client = client;
  }

  static computeRankAndLevel(xp: number): { level: number; rankTitle: string; nextLevelXp: number } {
    if (xp >= 2500) return { level: 5, rankTitle: '👑 Mestre HOT-M', nextLevelXp: 5000 };
    if (xp >= 1500) return { level: 4, rankTitle: '🔥 Especialista', nextLevelXp: 2500 };
    if (xp >= 800) return { level: 3, rankTitle: '⚡ Avançado', nextLevelXp: 1500 };
    if (xp >= 300) return { level: 2, rankTitle: '🚀 Explorador', nextLevelXp: 800 };
    return { level: 1, rankTitle: '🌱 Iniciante', nextLevelXp: 300 };
  }

  async getStudentSummary(userId: string): Promise<StudentGamificationSummary> {
    const [{ count: completedLessons }, { count: certificatesCount }] = await Promise.all([
      this.client
        .from('student_progress')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .eq('is_completed', true),
      this.client
        .from('certificates')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId),
    ]);

    const lessons = completedLessons || 0;
    const certs = certificatesCount || 0;
    const totalXp = lessons * 100 + certs * 500;
    const { level, rankTitle, nextLevelXp } = GamificationService.computeRankAndLevel(totalXp);

    const badges: GamificationBadge[] = [
      {
        id: 'first_lesson',
        name: 'Primeiro Passo',
        emoji: '🎯',
        description: 'Concluiu a primeira aula na Área de Membros',
        unlocked: lessons >= 1,
      },
      {
        id: 'five_lessons',
        name: 'Foco Total',
        emoji: '🔥',
        description: 'Concluiu 5 ou mais aulas',
        unlocked: lessons >= 5,
      },
      {
        id: 'first_cert',
        name: 'Diplomado HOT-M',
        emoji: '🎓',
        description: 'Emitiu o primeiro Certificado Oficial verificável',
        unlocked: certs >= 1,
      },
      {
        id: 'master_xp',
        name: 'Elite do Conhecimento',
        emoji: '👑',
        description: 'Atingiu 1.500 XP na plataforma',
        unlocked: totalXp >= 1500,
      },
    ];

    return {
      totalXp,
      level,
      rankTitle,
      nextLevelXp,
      completedLessons: lessons,
      certificatesCount: certs,
      badges,
    };
  }

  async getTopAffiliatesLeaderboard(limit = 10): Promise<AffiliateLeaderboardEntry[]> {
    const { data: paidOrders } = await this.client
      .from('orders')
      .select('affiliate_id, total_amount_minor, user_profiles!orders_affiliate_id_fkey(full_name)')
      .eq('status', 'PAID')
      .not('affiliate_id', 'is', null)
      .limit(500);

    const agg = new Map<string, { name: string; sales: number; totalMinor: bigint }>();

    for (const row of paidOrders || []) {
      const affId = row.affiliate_id as string | null;
      if (!affId) continue;
      const profile = row.user_profiles as unknown as { full_name?: string } | null;
      const current = agg.get(affId) || {
        name: profile?.full_name || 'Afiliado HOT-M',
        sales: 0,
        totalMinor: 0n,
      };
      current.sales += 1;
      current.totalMinor += BigInt(row.total_amount_minor || 0);
      agg.set(affId, current);
    }

    const sorted = Array.from(agg.values())
      .sort((a, b) => (b.totalMinor > a.totalMinor ? 1 : b.totalMinor < a.totalMinor ? -1 : b.sales - a.sales))
      .slice(0, limit);

    return sorted.map((entry, idx) => ({
      rank: idx + 1,
      affiliateName: entry.name,
      salesCount: entry.sales,
      volumeFormatted: `${(Number(entry.totalMinor) / 100).toLocaleString('pt-AO')} Kz`,
      tierBadge: idx === 0 ? '🥇 Ouro' : idx === 1 ? '🥈 Prata' : idx === 2 ? '🥉 Bronze' : '⭐ Top Afiliado',
    }));
  }
}
