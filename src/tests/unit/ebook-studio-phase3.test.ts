import { describe, expect, it } from 'vitest';
import { createBlankEditorialDocument } from '@/modules/ebook-studio/adapter';
import {
  createEditorialBlock,
  deleteBlockInSection,
  duplicateBlockInSection,
  insertBlockInSection,
  renderDiagramSvg,
  reorderBlocksInSection,
  updateBlockInSection,
  type EditorialBlockType,
} from '@/modules/ebook-studio/block-operations';

describe('E-book Editorial Studio — Phase 3 Visual Block Editor Engine', () => {
  it('creates valid default editorial blocks for all 13 supported block types', () => {
    const types: EditorialBlockType[] = [
      'heading',
      'paragraph',
      'quote',
      'callout',
      'list',
      'table',
      'image',
      'chart',
      'diagram',
      'case_study',
      'exercise',
      'divider',
      'page_break',
    ];

    for (const type of types) {
      const block = createEditorialBlock(type, 'Gestão Empresarial');
      expect(block.type).toBe(type);
      expect(block.id.length).toBeGreaterThan(3);
    }
  });

  it('inserts, updates, duplicates, reorders and deletes blocks inside a section cleanly', () => {
    let doc = createBlankEditorialDocument({ title: 'Livro Visual' });
    const chapter = doc.sections.find((s) => s.type === 'CHAPTER')!;
    const initialBlocks = chapter.blocks.length;

    const quote = createEditorialBlock('quote');
    doc = insertBlockInSection(doc, chapter.id, quote);
    expect(doc.sections.find((s) => s.id === chapter.id)!.blocks.length).toBe(initialBlocks + 1);

    doc = updateBlockInSection(doc, chapter.id, quote.id, (b) =>
      b.type === 'quote' ? { ...b, text: 'Frase editada no estúdio.' } : b
    );
    const updatedQuote = doc.sections
      .find((s) => s.id === chapter.id)!
      .blocks.find((b) => b.id === quote.id);
    expect(updatedQuote?.type === 'quote' && updatedQuote.text).toBe('Frase editada no estúdio.');

    doc = duplicateBlockInSection(doc, chapter.id, quote.id);
    expect(doc.sections.find((s) => s.id === chapter.id)!.blocks.length).toBe(initialBlocks + 2);

    const blocksBeforeReorder = doc.sections.find((s) => s.id === chapter.id)!.blocks;
    const lastId = blocksBeforeReorder[blocksBeforeReorder.length - 1]!.id;
    doc = reorderBlocksInSection(doc, chapter.id, blocksBeforeReorder.length - 1, 0);
    expect(doc.sections.find((s) => s.id === chapter.id)!.blocks[0]!.id).toBe(lastId);

    doc = deleteBlockInSection(doc, chapter.id, lastId);
    expect(doc.sections.find((s) => s.id === chapter.id)!.blocks.length).toBe(initialBlocks + 1);
  });

  it('renders a valid vector SVG infographic for diagram blocks', () => {
    const diagram = createEditorialBlock('diagram', 'Funil de Vendas');
    if (diagram.type !== 'diagram') throw new Error('Expected diagram block');

    const svg = renderDiagramSvg(diagram, '#1e3a8a', '#ea580c');
    expect(svg).toContain('<svg');
    expect(svg).toContain('Fluxo Estratégico em 4 Etapas');
    expect(svg).toContain('1. Diagnóstico');
    expect(svg).toContain('</svg>');
  });
});
