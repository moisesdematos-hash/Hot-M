'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { countDocumentWords, type EditorialDocumentV2 } from './types';
import { nextEditorialId } from './adapter';

interface UseEditorialHistoryOptions {
  initialDoc: EditorialDocumentV2 | null;
  maxHistory?: number;
  autosaveDelayMs?: number;
  onAutosave?: (doc: EditorialDocumentV2) => Promise<void>;
}

export function useEditorialHistory({
  initialDoc,
  maxHistory = 40,
  autosaveDelayMs = 2500,
  onAutosave,
}: UseEditorialHistoryOptions) {
  const [doc, setDocState] = useState<EditorialDocumentV2 | null>(initialDoc);
  const [past, setPast] = useState<EditorialDocumentV2[]>([]);
  const [future, setFuture] = useState<EditorialDocumentV2[]>([]);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [isAutosaving, setIsAutosaving] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onAutosaveRef = useRef(onAutosave);
  onAutosaveRef.current = onAutosave;

  /** Replace entire document (e.g. loading from Supabase or starting a new book) */
  const loadDocument = useCallback((nextDoc: EditorialDocumentV2 | null) => {
    setDocState(nextDoc);
    setPast([]);
    setFuture([]);
    setHasUnsavedChanges(false);
  }, []);

  /** Apply an undoable mutation to the current document */
  const updateDoc = useCallback(
    (updater: (prev: EditorialDocumentV2) => EditorialDocumentV2) => {
      setDocState((prev) => {
        if (!prev) return prev;
        const next = updater(prev);
        if (next === prev) return prev;
        setPast((p) => [...p.slice(-(maxHistory - 1)), prev]);
        setFuture([]);
        setHasUnsavedChanges(true);
        return next;
      });
    },
    [maxHistory]
  );

  const undo = useCallback(() => {
    setPast((prevPast) => {
      if (prevPast.length === 0) return prevPast;
      const previous = prevPast[prevPast.length - 1]!;
      setDocState((current) => {
        if (current) {
          setFuture((f) => [current, ...f.slice(0, maxHistory - 1)]);
        }
        return previous;
      });
      setHasUnsavedChanges(true);
      return prevPast.slice(0, -1);
    });
  }, [maxHistory]);

  const redo = useCallback(() => {
    setFuture((prevFuture) => {
      if (prevFuture.length === 0) return prevFuture;
      const next = prevFuture[0]!;
      setDocState((current) => {
        if (current) {
          setPast((p) => [...p.slice(-(maxHistory - 1)), current]);
        }
        return next;
      });
      setHasUnsavedChanges(true);
      return prevFuture.slice(1);
    });
  }, [maxHistory]);

  const markSaved = useCallback((label?: string) => {
    setHasUnsavedChanges(false);
    setLastSavedAt(new Date().toISOString());
    if (label) {
      setDocState((prev) => {
        if (!prev) return prev;
        const snap = {
          id: nextEditorialId('snap'),
          createdAt: new Date().toISOString(),
          label,
          wordCount: countDocumentWords(prev),
          sectionCount: prev.sections.filter((s) => s.enabled).length,
        };
        return {
          ...prev,
          snapshots: [snap, ...(prev.snapshots || [])].slice(0, 15),
        };
      });
    }
  }, []);

  // Keyboard shortcuts: Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const isTextInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (isTextInput) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          redo();
        } else {
          undo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [undo, redo]);

  // Debounced autosave
  useEffect(() => {
    if (!hasUnsavedChanges || !doc || !onAutosaveRef.current) return;

    if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = setTimeout(async () => {
      if (!onAutosaveRef.current || !doc) return;
      setIsAutosaving(true);
      try {
        await onAutosaveRef.current(doc);
        setHasUnsavedChanges(false);
        setLastSavedAt(new Date().toISOString());
      } catch {
        // Keep unsaved flag so user can retry manually
      } finally {
        setIsAutosaving(false);
      }
    }, autosaveDelayMs);

    return () => {
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    };
  }, [doc, hasUnsavedChanges, autosaveDelayMs]);

  return {
    doc,
    loadDocument,
    updateDoc,
    undo,
    redo,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    hasUnsavedChanges,
    isAutosaving,
    lastSavedAt,
    markSaved,
  };
}
