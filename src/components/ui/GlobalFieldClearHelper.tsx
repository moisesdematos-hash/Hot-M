'use client';

import React, { useEffect, useRef, useState } from 'react';

const CLEARABLE_INPUT_TYPES = new Set([
  '',
  'text',
  'search',
  'email',
  'url',
  'tel',
  'number',
  'password',
]);

function isClearableField(el: EventTarget | null): el is HTMLInputElement | HTMLTextAreaElement {
  if (!el || !(el instanceof HTMLElement)) return false;
  if (el.dataset.noClear === 'true') return false;
  if (el instanceof HTMLTextAreaElement) {
    return !el.disabled && !el.readOnly;
  }
  if (el instanceof HTMLInputElement) {
    if (el.disabled || el.readOnly) return false;
    return CLEARABLE_INPUT_TYPES.has((el.type || 'text').toLowerCase());
  }
  return false;
}

/**
 * Helper global que adiciona um botão flutuante "✕ Limpar" em QUALQUER campo editável
 * (input ou textarea) da plataforma HOT-M quando está focado e contém texto.
 * Compatível com campos controlados do React 19 via native value setter + evento 'input'.
 */
export function GlobalFieldClearHelper() {
  const activeFieldRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number; visible: boolean }>({
    top: 0,
    left: 0,
    visible: false,
  });

  useEffect(() => {
    const updatePosition = () => {
      const el = activeFieldRef.current;
      if (!el || !document.body.contains(el) || !el.value) {
        setPos((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        return;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width < 48 || rect.height < 18 || rect.bottom < 0 || rect.top > window.innerHeight) {
        setPos((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        return;
      }

      const btnWidth = 66;
      const top =
        el instanceof HTMLTextAreaElement
          ? Math.max(6, rect.top + 6)
          : Math.max(6, rect.top + Math.max(3, (rect.height - 22) / 2));
      const left = Math.min(window.innerWidth - btnWidth - 8, Math.max(8, rect.right - btnWidth - 6));

      setPos({ top, left, visible: true });
    };

    const onFocusIn = (e: FocusEvent) => {
      if (isClearableField(e.target)) {
        activeFieldRef.current = e.target;
        updatePosition();
      } else {
        activeFieldRef.current = null;
        setPos((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      }
    };

    const onInput = (e: Event) => {
      if (e.target === activeFieldRef.current) {
        updatePosition();
      }
    };

    const onFocusOut = () => {
      // Pequeno atraso para permitir clique no botão Limpar
      window.setTimeout(() => {
        const active = document.activeElement;
        if (!isClearableField(active)) {
          activeFieldRef.current = null;
          setPos((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        }
      }, 120);
    };

    document.addEventListener('focusin', onFocusIn, true);
    document.addEventListener('input', onInput, true);
    document.addEventListener('focusout', onFocusOut, true);
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);

    return () => {
      document.removeEventListener('focusin', onFocusIn, true);
      document.removeEventListener('input', onInput, true);
      document.removeEventListener('focusout', onFocusOut, true);
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, []);

  function handleClear(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    const el = activeFieldRef.current;
    if (!el) return;

    const proto =
      el instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;
    const nativeSetter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (nativeSetter) {
      nativeSetter.call(el, '');
    } else {
      el.value = '';
    }

    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.focus();
    setPos((prev) => ({ ...prev, visible: false }));
  }

  if (!pos.visible) return null;

  return (
    <button
      type="button"
      onMouseDown={handleClear}
      aria-label="Limpar campo"
      title="Apagar / limpar este campo"
      style={{
        position: 'fixed',
        top: `${pos.top}px`,
        left: `${pos.left}px`,
        zIndex: 9998,
      }}
      className="h-[22px] px-2 rounded-md bg-slate-800/90 hover:bg-red-600 text-white text-[10px] font-bold shadow-md flex items-center gap-1 transition print:hidden cursor-pointer select-none"
    >
      <span aria-hidden="true">✕</span>
      <span>Limpar</span>
    </button>
  );
}
