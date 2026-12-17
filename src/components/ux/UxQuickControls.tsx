'use client';

import React, { useEffect, useState } from 'react';
import {
  DEFAULT_UX_PREFERENCES,
  UX_PREFS_EVENT,
  loadUxPreferences,
  saveUxPreferences,
  type HotmThemeMode,
  type HotmUxPreferences,
} from '@/lib/ux-preferences';
import { OPEN_COMMAND_PALETTE_EVENT } from '@/components/ux/GlobalCommandPalette';

export function UxQuickControls({ compact = false }: { compact?: boolean }) {
  const [prefs, setPrefs] = useState<HotmUxPreferences>(DEFAULT_UX_PREFERENCES);

  useEffect(() => {
    setPrefs(loadUxPreferences());
    const onChange = (e: Event) => {
      const custom = e as CustomEvent<HotmUxPreferences>;
      setPrefs(custom.detail || loadUxPreferences());
    };
    window.addEventListener(UX_PREFS_EVENT, onChange);
    return () => window.removeEventListener(UX_PREFS_EVENT, onChange);
  }, []);

  const cycleTheme = () => {
    const order: HotmThemeMode[] = ['light', 'dark', 'system'];
    const idx = order.indexOf(prefs.themeMode);
    const next = order[(idx + 1) % order.length] || 'dark';
    saveUxPreferences({ themeMode: next });
  };

  const themeIcon =
    prefs.themeMode === 'dark' ? '🌙' : prefs.themeMode === 'light' ? '☀️' : '🌓';
  const themeTitle =
    prefs.themeMode === 'dark'
      ? 'Tema Escuro activo (clique para Sistema)'
      : prefs.themeMode === 'light'
      ? 'Tema Claro activo (clique para Escuro)'
      : 'Tema Automático (clique para Claro)';

  return (
    <div data-no-help="true" className="inline-flex items-center gap-1 shrink-0">
      {/* #13 Pesquisa Global Ctrl+K */}
      <button
        type="button"
        onClick={() => window.dispatchEvent(new Event(OPEN_COMMAND_PALETTE_EVENT))}
        title="Pesquisa Rápida Global (Ctrl+K)"
        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800/80 hover:bg-orange-100 dark:hover:bg-slate-700 transition whitespace-nowrap"
      >
        <span>🔍</span>
        {!compact && <span className="hidden lg:inline">Ctrl+K</span>}
      </button>

      {/* #2 Interruptor das bolinhas de ajuda (?) */}
      <button
        type="button"
        onClick={() => saveUxPreferences({ helpBadgesEnabled: !prefs.helpBadgesEnabled })}
        title={
          prefs.helpBadgesEnabled
            ? 'Bolinhas de ajuda (?) ligadas — clique para ocultar'
            : 'Bolinhas de ajuda (?) ocultas — clique para mostrar'
        }
        aria-pressed={prefs.helpBadgesEnabled}
        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-black transition whitespace-nowrap border ${
          prefs.helpBadgesEnabled
            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-400/50'
            : 'bg-slate-100 dark:bg-slate-800/80 text-slate-400 border-transparent'
        }`}
      >
        <span>?</span>
        {!compact && <span className="hidden xl:inline">{prefs.helpBadgesEnabled ? 'Ajuda ON' : 'Ajuda OFF'}</span>}
      </button>

      {/* #7 Interruptor Claro / Escuro */}
      <button
        type="button"
        onClick={cycleTheme}
        title={themeTitle}
        className="inline-flex items-center justify-center w-7 h-7 rounded-lg text-xs bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
      >
        {themeIcon}
      </button>

      {/* #14 Modo Economia de Dados (Angola 3G/4G) */}
      <button
        type="button"
        onClick={() => saveUxPreferences({ dataSaverEnabled: !prefs.dataSaverEnabled })}
        title={
          prefs.dataSaverEnabled
            ? 'Modo Economia de Dados ACTIVO (vídeos 8s pausados p/ poupar dados)'
            : 'Activar Modo Economia de Dados (poupa internet 3G/4G)'
        }
        aria-pressed={prefs.dataSaverEnabled}
        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold transition whitespace-nowrap border ${
          prefs.dataSaverEnabled
            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
            : 'bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 border-transparent'
        }`}
      >
        <span>📶</span>
        {!compact && <span className="hidden xl:inline">{prefs.dataSaverEnabled ? 'Eco ON' : 'Eco'}</span>}
      </button>
    </div>
  );
}
