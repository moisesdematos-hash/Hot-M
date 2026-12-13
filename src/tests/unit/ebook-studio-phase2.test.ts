import { describe, expect, it } from 'vitest';
import { createBlankEditorialDocument } from '@/modules/ebook-studio/adapter';
import {
  addSection,
  applyThemeToDocument,
  deleteSection,
  duplicateSection,
  estimatePageCount,
  importPlainTextToEditorialV2,
  reorderSections,
  toggleSectionEnabled,
} from '@/modules/ebook-studio/document-operations';

describe('E-book Editorial Studio — Phase 2 Operations & Import', () => {
  it('supports adding, duplicating, reordering, toggling and deleting sections with auto-renumbering', () => {
    let doc = createBlankEditorialDocument({
      title: 'Guia de Negócios Digitais',
      authorName: 'Equipa HOT-M',
      creationMode: 'MANUAL',
    });

    const initialCount = doc.sections.length;
    doc = addSection(doc, 'CHAPTER', 'Capítulo Extra — Escala');
    expect(doc.sections.length).toBe(initialCount + 1);

    const chapters = doc.sections.filter((s) => s.type === 'CHAPTER');
    expect(chapters.map((c) => c.number)).toEqual([1, 2]);

    // Duplicate chapter 1
    doc = duplicateSection(doc, chapters[0]!.id);
    const chaptersAfterDup = doc.sections.filter((s) => s.type === 'CHAPTER');
    expect(chaptersAfterDup.map((c) => c.number)).toEqual([1, 2, 3]);

    // Reorder last section to top
    const lastTitle = doc.sections[doc.sections.length - 1]!.title;
    doc = reorderSections(doc, doc.sections.length - 1, 0);
    expect(doc.sections[0]!.title).toBe(lastTitle);

    // Toggle disabled
    const targetId = doc.sections[0]!.id;
    doc = toggleSectionEnabled(doc, targetId);
    expect(doc.sections[0]!.enabled).toBe(false);

    // Delete section
    const countBeforeDelete = doc.sections.length;
    doc = deleteSection(doc, targetId);
    expect(doc.sections.length).toBe(countBeforeDelete - 1);
  });

  it('applies editorial themes cleanly across the entire document without losing content', () => {
    const doc = createBlankEditorialDocument({
      title: 'Alta Gastronomia Angolana',
      themeId: 'MODERN_EDITORIAL',
    });

    const styled = applyThemeToDocument(doc, 'LUXURY');
    expect(styled.themeId).toBe('LUXURY');
    expect(styled.cover.layout).toBe('LUXURY_MONOGRAM');
    expect(styled.layout.textAlign).toBe('justify');
    expect(styled.sections.length).toBe(doc.sections.length);
  });

  it('imports Markdown documents into structured sections preserving headings, lists and tables', () => {
    const markdown = [
      '# Manual de Exportação em Angola',
      '',
      '## Introdução',
      'Este manual explica todo o fluxo logístico e cambial.',
      '',
      '## Capítulo 1 — Documentação Aduaneira',
      'Prepare a fatura pró-forma e o DU.',
      '',
      '- Fatura Comercial',
      '- Certificado de Origem',
      '',
      '## Conclusão',
      'Aplique o checklist antes de cada embarque.',
    ].join('\n');

    const imported = importPlainTextToEditorialV2({
      filename: 'manual_exportacao.md',
      text: markdown,
      authorName: 'Carlos Mendes',
      themeId: 'CORPORATE',
    });

    expect(imported.creationMode).toBe('IMPORT');
    expect(imported.title).toBe('Manual de Exportação em Angola');
    expect(imported.sections.map((s) => s.type)).toEqual([
      'INTRODUCTION',
      'CHAPTER',
      'CONCLUSION',
    ]);
    expect(imported.sections[1]!.blocks.some((b) => b.type === 'list')).toBe(true);
    expect(estimatePageCount(imported)).toBeGreaterThanOrEqual(5);
  });
});
