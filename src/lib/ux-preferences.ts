'use client';

/**
 * Preferências globais de UX da HOT-M persistidas em localStorage
 * e sincronizadas em tempo real entre componentes via CustomEvent.
 */

export type HotmThemeMode = 'system' | 'light' | 'dark';

export interface HotmUxPreferences {
  helpBadgesEnabled: boolean;
  themeMode: HotmThemeMode;
  dataSaverEnabled: boolean;
  saleSoundEnabled: boolean;
}

const STORAGE_KEY = 'hotm_ux_preferences_v1';
export const UX_PREFS_EVENT = 'hotm:ux-preferences-changed';

export const DEFAULT_UX_PREFERENCES: HotmUxPreferences = {
  helpBadgesEnabled: true,
  themeMode: 'system',
  dataSaverEnabled: false,
  saleSoundEnabled: true,
};

export function loadUxPreferences(): HotmUxPreferences {
  if (typeof window === 'undefined') return DEFAULT_UX_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_UX_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<HotmUxPreferences>;
    return {
      helpBadgesEnabled:
        typeof parsed.helpBadgesEnabled === 'boolean' ? parsed.helpBadgesEnabled : true,
      themeMode:
        parsed.themeMode === 'light' || parsed.themeMode === 'dark' || parsed.themeMode === 'system'
          ? parsed.themeMode
          : 'system',
      dataSaverEnabled:
        typeof parsed.dataSaverEnabled === 'boolean' ? parsed.dataSaverEnabled : false,
      saleSoundEnabled:
        typeof parsed.saleSoundEnabled === 'boolean' ? parsed.saleSoundEnabled : true,
    };
  } catch {
    return DEFAULT_UX_PREFERENCES;
  }
}

export function applyThemeModeToDocument(themeMode: HotmThemeMode): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const root = document.documentElement;
  const prefersDark =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  const shouldBeDark = themeMode === 'dark' || (themeMode === 'system' && prefersDark);
  root.classList.toggle('dark', shouldBeDark);
}

export function saveUxPreferences(patch: Partial<HotmUxPreferences>): HotmUxPreferences {
  const next: HotmUxPreferences = {
    ...loadUxPreferences(),
    ...patch,
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignora quota/modo privado
    }
    applyThemeModeToDocument(next.themeMode);
    window.dispatchEvent(new CustomEvent<HotmUxPreferences>(UX_PREFS_EVENT, { detail: next }));
  }
  return next;
}
