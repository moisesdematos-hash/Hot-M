'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import {
  resolveButtonHelp,
  type ButtonHelpEntry,
} from '@/modules/knowledge/button-help-catalog';
import {
  UX_PREFS_EVENT,
  loadUxPreferences,
  type HotmUxPreferences,
} from '@/lib/ux-preferences';

interface TrackedButtonBadge {
  key: string;
  top: number;
  left: number;
  label: string;
  titleAttr: string;
  ariaLabel: string;
  href: string;
}

function isFeatureRoute(pathname: string | null): boolean {
  if (!pathname) return false;
  return (
    pathname.startsWith('/dashboard') ||
    pathname.startsWith('/library') ||
    pathname === '/marketplace' ||
    pathname === '/hotplace'
  );
}

function isActionLinkStyledLikeButton(el: HTMLElement): boolean {
  const cls = typeof el.className === 'string' ? el.className : '';
  return (
    cls.includes('rounded-') &&
    (cls.includes('bg-') || cls.includes('border')) &&
    (cls.includes('px-') || cls.includes('py-') || cls.includes('p-'))
  );
}

export function HotmButtonHelpOverlay() {
  const pathname = usePathname() || '/';
  const [badges, setBadges] = useState<TrackedButtonBadge[]>([]);
  const [activeHelp, setActiveHelp] = useState<ButtonHelpEntry | null>(null);
  const [helpEnabled, setHelpEnabled] = useState(true);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    setHelpEnabled(loadUxPreferences().helpBadgesEnabled);
    const onPrefChange = (e: Event) => {
      const custom = e as CustomEvent<HotmUxPreferences>;
      setHelpEnabled(
        custom.detail ? custom.detail.helpBadgesEnabled : loadUxPreferences().helpBadgesEnabled
      );
    };
    window.addEventListener(UX_PREFS_EVENT, onPrefChange);
    return () => window.removeEventListener(UX_PREFS_EVENT, onPrefChange);
  }, []);

  const enabledOnRoute = isFeatureRoute(pathname) && helpEnabled;

  const scanButtons = useCallback(() => {
    if (typeof window === 'undefined' || !enabledOnRoute) {
      setBadges([]);
      return;
    }

    const root = document.querySelector('main') || document.body;
    if (!root) return;

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const candidates = root.querySelectorAll<HTMLElement>(
      'button, a[href], [role="button"]'
    );

    const nextBadges: TrackedButtonBadge[] = [];
    const occupiedCoords = new Set<string>();

    candidates.forEach((el, idx) => {
      if (nextBadges.length >= 60) return;

      // Ignorar elementos do próprio overlay, do Assistente, navbars globais ou marcados explicitamente
      if (
        el.closest('[data-hotm-help-ui="true"]') ||
        el.closest('[data-hotm-assistant="true"]') ||
        el.closest('[data-no-help="true"]') ||
        el.closest('nav[aria-label="Navegação rápida HOT-M"]')
      ) {
        return;
      }

      // Ignorar botões desactivados ou invisíveis
      if (el instanceof HTMLButtonElement && el.disabled) return;
      const rect = el.getBoundingClientRect();
      if (rect.width < 58 || rect.height < 26) return;
      if (rect.bottom < 48 || rect.top > vh - 12 || rect.right < 12 || rect.left > vw - 12) {
        return;
      }

      // Para links <a>, anexar apenas se tiver aparência real de botão de acção (evita links de texto corrido)
      if (el.tagName === 'A' && !isActionLinkStyledLikeButton(el)) {
        return;
      }

      const rawText = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
      const ariaLabel = (el.getAttribute('aria-label') || '').trim();
      const titleAttr = (el.getAttribute('title') || '').trim();
      const label = rawText || ariaLabel || titleAttr;

      // Ignorar botões puramente simbólicos de 1 caractere (ex.: ✕, —, ←, →)
      if (!label || label.length < 2) return;
      if (/^[✕×xX+−—<>←→⋮•·\d\s]+$/.test(label)) return;

      // Verificar visibilidade real
      const style = window.getComputedStyle(el);
      if (style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) === 0) {
        return;
      }

      // Evitar sobreposição de bolinhas no mesmo ponto
      const top = Math.max(50, Math.round(rect.top - 7));
      const left = Math.min(vw - 22, Math.max(6, Math.round(rect.right - 9)));
      const coordBucket = `${Math.round(top / 16)}:${Math.round(left / 16)}`;
      if (occupiedCoords.has(coordBucket)) return;
      occupiedCoords.add(coordBucket);

      nextBadges.push({
        key: `${idx}-${coordBucket}`,
        top,
        left,
        label: label.slice(0, 80),
        titleAttr: titleAttr.slice(0, 120),
        ariaLabel: ariaLabel.slice(0, 120),
        href: el.getAttribute('href') || '',
      });
    });

    setBadges(nextBadges);
  }, [enabledOnRoute]);

  const scheduleScan = useCallback(() => {
    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      scanButtons();
    });
  }, [scanButtons]);

  useEffect(() => {
    if (!enabledOnRoute) {
      setBadges([]);
      setActiveHelp(null);
      return;
    }

    // Scan inicial + após hidratação/fetch assíncrono
    scheduleScan();
    const t1 = window.setTimeout(scheduleScan, 450);
    const t2 = window.setTimeout(scheduleScan, 1400);

    const observer = new MutationObserver(() => {
      scheduleScan();
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: false,
    });

    window.addEventListener('scroll', scheduleScan, true);
    window.addEventListener('resize', scheduleScan);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      observer.disconnect();
      window.removeEventListener('scroll', scheduleScan, true);
      window.removeEventListener('resize', scheduleScan);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [enabledOnRoute, pathname, scheduleScan]);

  // Fechar janelinha de explicação com ESC
  useEffect(() => {
    if (!activeHelp) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveHelp(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeHelp]);

  if (!enabledOnRoute) return null;

  return (
    <div data-hotm-help-ui="true" className="print:hidden">
      {/* Camada de bolinhas (?) posicionadas sobre o canto superior direito de cada botão */}
      <div className="fixed inset-0 pointer-events-none z-[35]" aria-hidden={false}>
        {badges.map((badge) => (
          <button
            key={badge.key}
            type="button"
            style={{ top: `${badge.top}px`, left: `${badge.left}px` }}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setActiveHelp(
                resolveButtonHelp({
                  label: badge.label,
                  pathname,
                  titleAttr: badge.titleAttr,
                  ariaLabel: badge.ariaLabel,
                  href: badge.href,
                })
              );
            }}
            title={`Explicação do botão: ${badge.label}`}
            aria-label={`O que faz o botão ${badge.label}?`}
            className="pointer-events-auto fixed w-[17px] h-[17px] rounded-full bg-slate-900/95 hover:bg-orange-600 text-amber-300 hover:text-white border border-amber-400/80 hover:border-white text-[10px] font-black leading-none flex items-center justify-center shadow-md hover:scale-125 transition-transform cursor-pointer select-none"
          >
            ?
          </button>
        ))}
      </div>

      {/* Janelinha de Explicação Completa */}
      {activeHelp && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Explicação: ${activeHelp.title}`}
          onClick={() => setActiveHelp(null)}
          className="fixed inset-0 z-[70] bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-slate-900 border border-orange-500/40 shadow-2xl overflow-hidden text-slate-100 animate-in fade-in zoom-in-95 duration-150"
          >
            {/* Cabeçalho */}
            <div className="px-5 py-4 bg-gradient-to-r from-orange-600/95 via-orange-500/95 to-amber-500/95 text-white flex items-start justify-between gap-3">
              <div className="min-w-0">
                <span className="inline-block px-2 py-0.5 rounded-full bg-black/25 text-[10px] font-black uppercase tracking-wider mb-1">
                  ❓ Guia Rápido • {activeHelp.category}
                </span>
                <h3 className="text-base font-black leading-snug break-words">
                  {activeHelp.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveHelp(null)}
                aria-label="Fechar explicação"
                className="w-7 h-7 rounded-lg bg-black/20 hover:bg-black/35 text-white font-bold flex items-center justify-center shrink-0 transition"
              >
                ✕
              </button>
            </div>

            {/* Corpo */}
            <div className="p-5 space-y-3.5 text-sm">
              <div className="p-3 rounded-xl bg-orange-500/10 border border-orange-500/30 text-orange-200 font-semibold text-xs leading-relaxed">
                {activeHelp.summary}
              </div>

              <div className="space-y-1">
                <div className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                  O que acontece ao clicar
                </div>
                <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                  {activeHelp.details}
                </p>
              </div>

              {activeHelp.tips && activeHelp.tips.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="text-[11px] font-black uppercase tracking-wider text-amber-400">
                    💡 Dicas importantes
                  </div>
                  <ul className="space-y-1.5">
                    {activeHelp.tips.map((tip, i) => (
                      <li
                        key={i}
                        className="text-xs text-slate-300 leading-relaxed flex items-start gap-2"
                      >
                        <span className="text-amber-400 mt-0.5">•</span>
                        <span>{tip}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Rodapé */}
            <div className="px-5 py-3.5 bg-slate-950/70 border-t border-slate-800 flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-400">
                Clique fora ou prima ESC para fechar
              </span>
              <button
                type="button"
                onClick={() => setActiveHelp(null)}
                className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-black transition"
              >
                Entendi ✓
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
