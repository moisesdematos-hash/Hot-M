'use client';

import React, { useState } from 'react';
import Link from 'next/link';

interface RevenueMilestonesCardProps {
  grossRevenueAoa: number;
  creatorId?: string | null;
  creatorName?: string | null;
}

const MILESTONES = [
  { id: 'BRONZE', label: 'Placa Bronze', icon: '🥉', target: 100_000, short: '100k Kz' },
  { id: 'SILVER', label: 'Placa Prata', icon: '🥈', target: 500_000, short: '500k Kz' },
  { id: 'GOLD', label: 'Placa Ouro', icon: '🥇', target: 1_000_000, short: '1M Kz' },
  { id: 'DIAMOND', label: 'Placa Diamante', icon: '💎', target: 5_000_000, short: '5M Kz' },
] as const;

export function RevenueMilestonesCard({
  grossRevenueAoa,
  creatorId,
  creatorName,
}: RevenueMilestonesCardProps) {
  const [copiedBio, setCopiedBio] = useState(false);

  const safeRevenue = Number.isFinite(grossRevenueAoa) && grossRevenueAoa > 0 ? grossRevenueAoa : 0;
  const nextMilestone =
    MILESTONES.find((m) => safeRevenue < m.target) || MILESTONES[MILESTONES.length - 1]!;
  const unlocked = MILESTONES.filter((m) => safeRevenue >= m.target);
  const highestUnlocked = unlocked[unlocked.length - 1] || null;

  const progressPct = Math.min(100, Math.round((safeRevenue / nextMilestone.target) * 100));
  const remaining = Math.max(0, nextMilestone.target - safeRevenue);

  const shareMessage = encodeURIComponent(
    highestUnlocked
      ? `🏆 Acabei de conquistar a ${highestUnlocked.icon} *${highestUnlocked.label} (${highestUnlocked.short})* na plataforma *HOT-M*! 🚀\n\nConheça os meus produtos digitais: https://hot-m.vercel.app${creatorId ? `/creator/${creatorId}` : '/marketplace'}`
      : `🚀 Estou a construir o meu negócio digital na *HOT-M* rumo à ${nextMilestone.icon} *${nextMilestone.label} (${nextMilestone.short})*!\n\nConheça a minha loja: https://hot-m.vercel.app${creatorId ? `/creator/${creatorId}` : '/marketplace'}`
  );

  const handleCopyBioLink = async () => {
    if (!creatorId) return;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://hot-m.vercel.app';
    try {
      await navigator.clipboard.writeText(`${origin}/creator/${creatorId}`);
      setCopiedBio(true);
      window.setTimeout(() => setCopiedBio(false), 2500);
    } catch {
      // ignore
    }
  };

  return (
    <div className="rounded-2xl border border-amber-200 dark:border-amber-900/50 bg-gradient-to-br from-white via-amber-50/40 to-orange-50/40 dark:from-slate-900 dark:via-slate-900 dark:to-amber-950/20 p-5 sm:p-6 shadow-sm space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400">
            🏆 Placas &amp; Metas de Facturação HOT-M
          </div>
          <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white mt-0.5">
            {highestUnlocked
              ? `Parabéns${creatorName ? `, ${creatorName.split(' ')[0]}` : ''}! Conquistou a ${highestUnlocked.icon} ${highestUnlocked.label}`
              : `Rumo à sua ${nextMilestone.icon} ${nextMilestone.label} (${nextMilestone.short})`}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {remaining > 0
              ? `Faltam ${remaining.toLocaleString('pt-AO', { maximumFractionDigits: 0 })} Kz para desbloquear a ${nextMilestone.label}.`
              : 'Você atingiu o topo das placas oficiais HOT-M!'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {creatorId && (
            <>
              <Link
                href={`/creator/${creatorId}`}
                className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 transition"
              >
                🏪 Minha Loja (Link da Bio)
              </Link>
              <button
                type="button"
                onClick={handleCopyBioLink}
                className="px-3 py-2 rounded-xl bg-slate-900 dark:bg-slate-700 hover:opacity-90 text-white text-xs font-bold transition"
              >
                {copiedBio ? '✅ Copiado!' : '📋 Copiar Bio'}
              </button>
            </>
          )}
          <a
            href={`https://wa.me/?text=${shareMessage}`}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black shadow-sm transition"
          >
            📲 Partilhar Conquista
          </a>
        </div>
      </div>

      {/* Barra de Progresso */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-bold">
          <span className="text-slate-600 dark:text-slate-300">
            Facturação actual: {safeRevenue.toLocaleString('pt-AO', { maximumFractionDigits: 0 })} Kz
          </span>
          <span className="text-orange-600 dark:text-orange-400">
            {progressPct}% de {nextMilestone.short}
          </span>
        </div>
        <div className="w-full h-2.5 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-amber-500 via-orange-500 to-emerald-500 transition-all duration-500"
            style={{ width: `${Math.max(4, progressPct)}%` }}
          />
        </div>
      </div>

      {/* 4 Placas */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {MILESTONES.map((m) => {
          const achieved = safeRevenue >= m.target;
          return (
            <div
              key={m.id}
              className={`p-3 rounded-xl border text-center transition ${
                achieved
                  ? 'border-amber-400 bg-amber-500/15 text-slate-900 dark:text-white shadow-sm'
                  : 'border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-950/40 text-slate-400'
              }`}
            >
              <div className={`text-2xl ${achieved ? '' : 'grayscale opacity-50'}`}>{m.icon}</div>
              <div className="text-xs font-black mt-1">{m.label}</div>
              <div className="text-[11px] font-bold">{m.short}</div>
              <div className="text-[10px] mt-0.5 font-bold">
                {achieved ? '✅ Conquistada' : '🔒 Bloqueada'}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
