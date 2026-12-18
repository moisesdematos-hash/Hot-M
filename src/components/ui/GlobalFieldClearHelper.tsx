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

const PRIMARY_NAME_PATTERN = /nome|t[ií]tulo|title|tema|topic/i;
const SAVE_BUTTON_PATTERN = /salvar|guardar|atualizar|actualizar|save|publicar alter/i;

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

function setFieldValueReactSafe(el: HTMLInputElement | HTMLTextAreaElement, nextValue: string) {
  const proto =
    el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const nativeSetter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (nativeSetter) {
    nativeSetter.call(el, nextValue);
  } else {
    el.value = nextValue;
  }
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

function isPrimaryNameField(el: HTMLInputElement | HTMLTextAreaElement): boolean {
  if (el instanceof HTMLTextAreaElement) return false;
  const attrs = `${el.id || ''} ${el.name || ''} ${el.placeholder || ''} ${el.getAttribute('aria-label') || ''}`;
  if (PRIMARY_NAME_PATTERN.test(attrs)) return true;
  if (el.id) {
    const lbl = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
    if (lbl?.textContent && PRIMARY_NAME_PATTERN.test(lbl.textContent)) return true;
  }
  const parentLabel = el.closest('div')?.querySelector('label');
  if (parentLabel?.textContent && PRIMARY_NAME_PATTERN.test(parentLabel.textContent)) return true;
  return false;
}

function findSaveButtonInScope(el: HTMLElement | null): HTMLButtonElement | null {
  const form = el?.closest('form');
  const root: ParentNode = form || document;
  const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('button:not([disabled])'));
  const explicitSave = buttons.find((b) => SAVE_BUTTON_PATTERN.test(b.textContent || ''));
  if (explicitSave) return explicitSave;
  if (form) {
    const submitBtn = buttons.find((b) => b.type === 'submit');
    if (submitBtn) return submitBtn;
  }
  return null;
}

/**
 * Helper global de edição HOT-M:
 * 1. Adiciona um botão flutuante "✕ Limpar" em QUALQUER campo editável (input/textarea) focado.
 * 2. Se o utilizador limpar um campo principal de Nome/Título dentro de um formulário,
 *    limpa automaticamente os restantes campos desse formulário.
 * 3. Em páginas de edição com botão Salvar/Guardar fora da área visível, exibe um botão
 *    flutuante "💾 Salvar" de acesso imediato.
 */
export function GlobalFieldClearHelper() {
  const activeFieldRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const saveButtonRef = useRef<HTMLButtonElement | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number; visible: boolean }>({
    top: 0,
    left: 0,
    visible: false,
  });
  const [showFloatingSave, setShowFloatingSave] = useState(false);

  useEffect(() => {
    const updateFloatingSave = () => {
      const el = activeFieldRef.current;
      const saveBtn = findSaveButtonInScope(el);
      saveButtonRef.current = saveBtn;
      if (!saveBtn || !document.body.contains(saveBtn)) {
        setShowFloatingSave(false);
        return;
      }
      const rect = saveBtn.getBoundingClientRect();
      const inView = rect.top >= 0 && rect.bottom <= window.innerHeight && rect.width > 0;
      setShowFloatingSave(!inView && Boolean(el));
    };

    const updatePosition = () => {
      const el = activeFieldRef.current;
      updateFloatingSave();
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
        setShowFloatingSave(false);
      }
    };

    const onInput = (e: Event) => {
      if (e.target === activeFieldRef.current) {
        updatePosition();
      }
    };

    const onFocusOut = () => {
      window.setTimeout(() => {
        const active = document.activeElement;
        if (!isClearableField(active)) {
          activeFieldRef.current = null;
          setPos((prev) => (prev.visible ? { ...prev, visible: false } : prev));
          setShowFloatingSave(false);
        }
      }, 150);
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

    const shouldCascadeClear = isPrimaryNameField(el);
    setFieldValueReactSafe(el, '');

    // Se o utilizador apagou o Nome/Título principal de um formulário, limpa também os outros campos do mesmo formulário
    if (shouldCascadeClear) {
      const form = el.closest('form');
      if (form) {
        const siblings = form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea');
        siblings.forEach((sib) => {
          if (sib !== el && isClearableField(sib) && sib.value) {
            setFieldValueReactSafe(sib, '');
          }
        });
      }
    }

    el.focus();
    setPos((prev) => ({ ...prev, visible: false }));
  }

  function handleFloatingSave(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    const btn = saveButtonRef.current;
    if (btn && document.body.contains(btn)) {
      btn.click();
    }
  }

  return (
    <>
      {pos.visible && (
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
      )}

      {showFloatingSave && (
        <button
          type="button"
          onMouseDown={handleFloatingSave}
          aria-label="Salvar alterações"
          title="Salvar alterações desta página"
          style={{
            position: 'fixed',
            bottom: '22px',
            right: '96px',
            zIndex: 9997,
          }}
          className="px-4 py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-lg flex items-center gap-1.5 transition print:hidden cursor-pointer select-none"
        >
          <span>💾</span>
          <span>Salvar Alterações</span>
        </button>
      )}
    </>
  );
}
