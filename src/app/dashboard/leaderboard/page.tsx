'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';

interface BadgeItem {
  id: string;
  name: string;
  emoji: string;
  description: string;
  unlocked: boolean;
}

interface StudentSummary {
  totalXp: number;
  level: number;
  rankTitle: string;
  nextLevelXp: number;
  completedLessons: number;
  certificatesCount: number;
  badges: BadgeItem[];
}

interface LeaderboardEntry {
  rank: number;
  affiliateName: string;
  salesCount: number;
  volumeFormatted: string;
  tierBadge: string;
}

export default function GamificationLeaderboardPage() {
  const [student, setStudent] = useState<StudentSummary | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch('/api/v1/gamification/summary');
        const data = await res.json();
        if (res.ok) {
          setStudent(data.student);
          setLeaderboard(data.leaderboard || []);
        }
      } finally {
        setIsLoading(false);
      }
    }
    void load();
  }, []);

  const progressPct = student
    ? Math.min(100, Math.round((student.totalXp / Math.max(1, student.nextLevelXp)) * 100))
    : 0;

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-8">
      <div>
        <Link href="/dashboard" className="text-xs text-orange-600 hover:underline">
          &larr; Voltar ao Painel
        </Link>
        <h1 className="text-2xl sm:text-3xl font-black mt-1">🏆 Conquistas XP &amp; Ranking de Top Afiliados</h1>
        <p className="text-sm text-slate-500">
          Ganhe pontos XP ao concluir aulas, desbloqueie selos oficiais e acompanhe os melhores afiliados da plataforma.
        </p>
      </div>

      {isLoading ? (
        <p className="text-sm text-slate-500">Carregando conquistas e ranking...</p>
      ) : (
        <>
          {/* Painel XP do Aluno */}
          {student && (
            <div className="p-6 rounded-2xl border border-amber-400/40 bg-gradient-to-br from-amber-500/10 via-white to-orange-500/10 dark:from-amber-950/30 dark:via-slate-900 dark:to-orange-950/20 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="text-xs font-black uppercase tracking-wider text-amber-600 dark:text-amber-400">
                    Nível {student.level} &bull; {student.rankTitle}
                  </span>
                  <h2 className="text-3xl font-black mt-1">{student.totalXp} XP</h2>
                  <p className="text-xs text-slate-500">
                    {student.completedLessons} aulas concluídas (+100 XP/aula) &bull; {student.certificatesCount} certificados (+500 XP)
                  </p>
                </div>
                <Link
                  href="/library"
                  className="self-start sm:self-auto px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold transition"
                >
                  📚 Continuar Estudando
                </Link>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-bold text-slate-500">
                  <span>Progresso para o próximo nível</span>
                  <span>
                    {student.totalXp} / {student.nextLevelXp} XP
                  </span>
                </div>
                <div className="w-full h-3 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-amber-500 to-orange-600 transition-all"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
                {student.badges.map((b) => (
                  <div
                    key={b.id}
                    className={`p-4 rounded-xl border text-xs space-y-1 ${
                      b.unlocked
                        ? 'bg-white dark:bg-slate-900 border-amber-400/60 shadow-sm'
                        : 'bg-slate-100/70 dark:bg-slate-950/50 border-slate-200 dark:border-slate-800 opacity-55'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-2xl">{b.emoji}</span>
                      <span className="text-[10px] font-black uppercase">
                        {b.unlocked ? '✓ Desbloqueado' : '🔒 Bloqueado'}
                      </span>
                    </div>
                    <h3 className="font-bold text-sm">{b.name}</h3>
                    <p className="text-[11px] text-slate-500">{b.description}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Ranking de Top Afiliados */}
          <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-black">🏅 Ranking Oficial de Top Afiliados HOT-M</h2>
                <p className="text-xs text-slate-500">
                  Afiliados com maior volume de vendas confirmadas via Multicaixa Express.
                </p>
              </div>
              <Link
                href="/dashboard/affiliates"
                className="text-xs font-bold text-orange-600 hover:underline"
              >
                Meus Links de Afiliado &rarr;
              </Link>
            </div>

            {leaderboard.length === 0 ? (
              <div className="p-8 text-center rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-dashed border-slate-300 dark:border-slate-800 space-y-2">
                <span className="text-3xl">🚀</span>
                <p className="text-sm font-bold">O pódio está aberto!</p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Assim que as primeiras vendas por link de afiliado forem concluídas, os campeões aparecerão automaticamente neste ranking.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {leaderboard.map((entry) => (
                  <div
                    key={entry.rank}
                    className="flex items-center justify-between p-4 rounded-xl border border-slate-200 dark:border-slate-800"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-8 h-8 rounded-full bg-orange-100 dark:bg-orange-950 text-orange-700 dark:text-orange-300 font-black text-sm flex items-center justify-center">
                        #{entry.rank}
                      </span>
                      <div>
                        <p className="font-bold text-sm">{entry.affiliateName}</p>
                        <p className="text-xs text-slate-500">
                          {entry.salesCount} venda{entry.salesCount > 1 ? 's' : ''} confirmada{entry.salesCount > 1 ? 's' : ''}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="font-black text-sm block text-emerald-600">{entry.volumeFormatted}</span>
                      <span className="text-[11px] font-bold text-amber-600">{entry.tierBadge}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
