import { describe, expect, it } from 'vitest';
import {
  EDITORIAL_THEME_LIST,
  EDITORIAL_THEMES,
  getEditorialTheme,
} from '@/modules/ebook-studio/themes';
import {
  createBlankEditorialDocument,
  editorialBlocksToMarkdown,
  editorialV2ToLegacyEbook,
  isEditorialDocumentV2,
  legacyEbookToEditorialV2,
  markdownToEditorialBlocks,
} from '@/modules/ebook-studio/adapter';
import {
  countDocumentWords,
  EditorialDocumentV2Schema,
} from '@/modules/ebook-studio/types';
import type { EbookVisualBook } from '@/modules/ai-studio/ebook-visuals';

describe('E-book Editorial Studio — Phase 1 Architecture', () => {
  it('provides all 10 distinct premium editorial design themes with complete design tokens', () => {
    expect(EDITORIAL_THEME_LIST).toHaveLength(10);

    const names = new Set(EDITORIAL_THEME_LIST.map((t) => t.name));
    expect(names.size).toBe(10);

    for (const theme of EDITORIAL_THEME_LIST) {
      expect(theme.typography.headingFont.length).toBeGreaterThan(3);
      expect(theme.typography.bodyFont.length).toBeGreaterThan(3);
      expect(theme.palette.primary).toMatch(/^#/);
      expect(theme.palette.accent).toMatch(/^#/);
      expect(theme.palette.coverBg).toMatch(/^#/);
      expect(theme.chapterOpener.badgePrefix.length).toBeGreaterThan(1);
    }

    expect(getEditorialTheme('LUXURY').id).toBe('LUXURY');
    expect(getEditorialTheme('NON_EXISTENT').id).toBe('MODERN_EDITORIAL');
    expect(Object.keys(EDITORIAL_THEMES)).toHaveLength(10);
  });

  it('parses rich Markdown into typed editorial blocks and serializes cleanly back to Markdown', () => {
    const md = [
      '## Estratégia Central',
      'Este é o primeiro parágrafo editorial com dados reais.',
      '> 💡 DICA DE OURO: Sempre valide a margem antes de escalar.',
      '- Primeiro passo\n- Segundo passo',
      '1. Etapa inicial\n2. Etapa final',
      '| Métrica | Meta |\n| --- | --- |\n| Conversão | 8% |',
      '---',
    ].join('\n\n');

    const blocks = markdownToEditorialBlocks(md);
    const types = blocks.map((b) => b.type);

    expect(types).toEqual([
      'heading',
      'paragraph',
      'callout',
      'list',
      'list',
      'table',
      'divider',
    ]);

    const callout = blocks.find((b) => b.type === 'callout');
    expect(callout?.type === 'callout' && callout.tone).toBe('tip');

    const table = blocks.find((b) => b.type === 'table');
    expect(table?.type === 'table' && table.headers).toEqual(['Métrica', 'Meta']);
    expect(table?.type === 'table' && table.rows).toEqual([['Conversão', '8%']]);

    const serialized = editorialBlocksToMarkdown(blocks);
    expect(serialized).toContain('## Estratégia Central');
    expect(serialized).toContain('| Métrica | Meta |');
    expect(serialized).toContain('1. Etapa inicial');
  });

  it('migrates legacy v1 EbookVisualBook to EditorialDocumentV2 and projects back without data loss', () => {
    const legacy: EbookVisualBook = {
      title: 'Finanças Pessoais em Angola',
      subtitle: 'Do zero ao controlo patrimonial em Kwanza',
      authorName: 'Moisés Figueiredo',
      coverTheme: 'EMERALD',
      introduction: 'Introdução clara para leitores em Angola.',
      chapters: [
        {
          number: 1,
          title: 'Orçamento Mensal Inteligente',
          content: '## Regra 50/30/20\n\nOrganize os seus custos fixos.\n\n> ⚠️ ERRO FATAL: Misturar conta pessoal e da empresa.',
          keyTakeaways: ['Separe contas', 'Crie reserva de emergência'],
        },
      ],
      quiz: [
        {
          question: 'Qual percentagem vai para reserva?',
          options: ['5%', '20%', '80%'],
          correctIndex: 1,
        },
      ],
      glossary: [{ term: 'Reserva', definition: 'Fundo de liquidez imediata' }],
    };

    const v2 = legacyEbookToEditorialV2(legacy);
    expect(isEditorialDocumentV2(v2)).toBe(true);
    expect(EditorialDocumentV2Schema.safeParse(v2).success).toBe(true);
    expect(v2.themeId).toBe('EDUCATIONAL');
    expect(v2.sections.some((s) => s.type === 'INTRODUCTION')).toBe(true);
    expect(v2.sections.some((s) => s.type === 'CHAPTER')).toBe(true);
    expect(countDocumentWords(v2)).toBeGreaterThan(20);

    const projected = editorialV2ToLegacyEbook(v2);
    expect(projected.title).toBe(legacy.title);
    expect(projected.chapters).toHaveLength(1);
    expect(projected.chapters[0]?.title).toBe('Orçamento Mensal Inteligente');
    expect(projected.chapters[0]?.content).toContain('Regra 50/30/20');
    expect(projected.quiz).toHaveLength(1);
    expect(projected.glossary).toHaveLength(1);
  });

  it('creates a complete blank manual editorial document ready to edit without AI', () => {
    const manual = createBlankEditorialDocument({
      title: 'Manual Prático de Liderança',
      authorName: 'Ana Silva',
      themeId: 'CORPORATE',
      creationMode: 'MANUAL',
    });

    const parsed = EditorialDocumentV2Schema.safeParse(manual);
    expect(parsed.success).toBe(true);
    expect(manual.creationMode).toBe('MANUAL');
    expect(manual.themeId).toBe('CORPORATE');
    expect(manual.sections.map((s) => s.type)).toEqual([
      'TITLE_PAGE',
      'COPYRIGHT',
      'INTRODUCTION',
      'CHAPTER',
      'CONCLUSION',
      'ABOUT_AUTHOR',
    ]);
    expect(countDocumentWords(manual)).toBeGreaterThan(30);
  });
});
