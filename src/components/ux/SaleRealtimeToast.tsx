'use client';

import React, { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { loadUxPreferences } from '@/lib/ux-preferences';

interface SaleAlertItem {
  id: string;
  title: string;
  body: string;
  createdAt: string;
}

function playSaleChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1318.5, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // Autoplay bloqueado antes de interacção do utilizador — falha silenciosa
  }
}

export function SaleRealtimeToast() {
  const pathname = usePathname() || '/';
  const [toast, setToast] = useState<SaleAlertItem | null>(null);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);

  useEffect(() => {
    if (!pathname.startsWith('/dashboard')) return;

    let cancelled = false;

    const poll = async () => {
      try {
        const res = await fetch('/api/v1/notifications?unreadOnly=true&limit=5');
        if (!res.ok) return;
        const data = await res.json();
        const rows = (data?.notifications || []) as Array<{
          id: string;
          title?: string;
          body?: string;
          message?: string;
          type?: string;
          created_at?: string;
          createdAt?: string;
        }>;

        if (!initializedRef.current) {
          rows.forEach((r) => seenIdsRef.current.add(r.id));
          initializedRef.current = true;
          return;
        }

        const freshSale = rows.find((r) => {
          if (seenIdsRef.current.has(r.id)) return false;
          const hay = `${r.type || ''} ${r.title || ''} ${r.body || r.message || ''}`.toLowerCase();
          return (
            hay.includes('venda') ||
            hay.includes('pagamento') ||
            hay.includes('sale') ||
            hay.includes('order_paid') ||
            hay.includes('kz')
          );
        });

        rows.forEach((r) => seenIdsRef.current.add(r.id));

        if (!cancelled && freshSale) {
          setToast({
            id: freshSale.id,
            title: freshSale.title || '🎉 Nova Venda Confirmada!',
            body: freshSale.body || freshSale.message || 'O valor já foi creditado no seu Ledger.',
            createdAt: freshSale.created_at || freshSale.createdAt || new Date().toISOString(),
          });
          if (loadUxPreferences().saleSoundEnabled) {
            playSaleChime();
          }
          window.setTimeout(() => {
            setToast((curr) => (curr?.id === freshSale.id ? null : curr));
          }, 9000);
        }
      } catch {
        // Silencioso
      }
    };

    void poll();
    const interval = window.setInterval(() => void poll(), 45_000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [pathname]);

  if (!toast) return null;

  return (
    <div
      data-hotm-help-ui="true"
      className="fixed top-14 right-4 z-[75] max-w-sm w-[calc(100vw-2rem)] rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white p-4 shadow-2xl border border-emerald-300/40 flex items-start gap-3 print:hidden"
    >
      <div className="text-2xl leading-none">💰</div>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="text-xs font-black uppercase tracking-wider text-emerald-100">
          Venda em Tempo Real • HOT-M
        </div>
        <div className="text-sm font-black leading-snug">{toast.title}</div>
        <div className="text-xs text-emerald-50 line-clamp-2">{toast.body}</div>
        <Link
          href="/dashboard/finance"
          onClick={() => setToast(null)}
          className="inline-block mt-1 text-[11px] font-black underline decoration-white/60 hover:text-white"
        >
          Ver extrato em Kwanzas →
        </Link>
      </div>
      <button
        type="button"
        onClick={() => setToast(null)}
        aria-label="Fechar aviso de venda"
        className="w-6 h-6 rounded-lg bg-black/20 hover:bg-black/35 text-xs font-bold flex items-center justify-center shrink-0"
      >
        ✕
      </button>
    </div>
  );
}
