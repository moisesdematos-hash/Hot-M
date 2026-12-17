'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { UxQuickControls } from '@/components/ux/UxQuickControls';

const EXACT_HIDDEN_PATHS = new Set([
  '/',
  '/marketplace',
  '/dashboard',
  '/privacy',
  '/terms',
  '/refund-policy',
  '/hotplace',
  '/offline',
]);

function shouldHideQuickNav(pathname: string | null): boolean {
  if (!pathname) return true;
  if (EXACT_HIDDEN_PATHS.has(pathname)) return true;
  if (pathname.startsWith('/embed')) return true;
  if (pathname.startsWith('/p/')) return true;
  return false;
}

export function GlobalQuickNav() {
  const pathname = usePathname();
  const router = useRouter();

  if (shouldHideQuickNav(pathname)) {
    return null;
  }

  const isDashboardArea = pathname?.startsWith('/dashboard');

  return (
    <nav
      aria-label="Navegação rápida HOT-M"
      className="sticky top-0 z-50 w-full h-11 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md"
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-full flex items-center justify-between gap-2">
        {/* Esquerda: Marca + Voltar / Avançar */}
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <Link
            href="/"
            title="Ir para a Página Inicial"
            className="flex items-center gap-1.5 font-black text-sm tracking-tight text-orange-600 shrink-0 whitespace-nowrap mr-1"
          >
            <span className="w-6 h-6 rounded-md bg-orange-600 text-white flex items-center justify-center font-black text-xs shadow-xs">
              H
            </span>
            <span className="hidden xs:inline sm:inline">HOT-M</span>
          </Link>

          <div className="h-4 w-px bg-slate-200 dark:bg-slate-800 shrink-0" />

          <button
            type="button"
            onClick={() => router.back()}
            title="Voltar à página anterior"
            className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-800 transition whitespace-nowrap"
          >
            <span aria-hidden="true">←</span>
            <span>Voltar</span>
          </button>

          <button
            type="button"
            onClick={() => router.forward()}
            title="Avançar para a próxima página"
            className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-800 transition whitespace-nowrap"
          >
            <span>Avançar</span>
            <span aria-hidden="true">→</span>
          </button>
        </div>

        {/* Direita: Controles Rápidos UX + Página Inicial + Hotplace + Painel */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <UxQuickControls />
          <div className="hidden sm:block h-4 w-px bg-slate-200 dark:bg-slate-800 shrink-0" />
          <Link
            href="/"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition whitespace-nowrap"
          >
            <span aria-hidden="true">🏠</span>
            <span className="hidden sm:inline">Página Inicial</span>
            <span className="sm:hidden">Início</span>
          </Link>

          <Link
            href="/marketplace"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-950/40 hover:bg-orange-100 dark:hover:bg-orange-950/70 transition whitespace-nowrap"
          >
            <span aria-hidden="true">🔥</span>
            <span>Hotplace</span>
          </Link>

          {isDashboardArea && (
            <Link
              href="/dashboard"
              className="hidden md:inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition whitespace-nowrap"
            >
              <span aria-hidden="true">📊</span>
              <span>Painel</span>
            </Link>
          )}
        </div>
      </div>
    </nav>
  );
}
