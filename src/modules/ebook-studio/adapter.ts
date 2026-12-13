import {
  buildFallbackChapterChart,
  resolveRealisticEbookImage,
  type EbookVisualBook,
  type EbookVisualChapter,
} from '@/modules/ai-studio/ebook-visuals';
import { getEditorialTheme } from './themes';
import {
  countSectionWords,
  type CalloutTone,
  type EditorialBlock,
  type EditorialCreationMode,
  type EditorialDocumentV2,
  type EditorialSection,
  type EditorialThemeId,
} from './types';

let blockCounter = 0;
export function nextEditorialId(prefix = 'blk'): string {
  blockCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${blockCounter.toString(36)}`;
}

function inferCalloutTone(text: string): CalloutTone {
  const upper = text.toUpperCase();
  if (upper.includes('DICA') || text.includes('💡')) return 'tip';
  if (upper.includes('ERRO') || upper.includes('ATENÇÃO') || text.includes('⚠️')) return 'warning';
  if (upper.includes('EXEMPLO') || text.includes('📊')) return 'example';
  if (upper.includes('EXERCÍCIO') || text.includes('✍️')) return 'exercise';
  return 'insight';
}

/**
 * Parses chapter Markdown into structured typed EditorialBlocks so every
 * existing eBook or AI-generated chapter becomes visually editable block-by-block.
 */
export function markdownToEditorialBlocks(markdown: string): EditorialBlock[] {
  const lines = (markdown || '').split('\n');
  const blocks: EditorialBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i]!.trim();
    if (!line) {
      i += 1;
      continue;
    }

    // Divider
    if (/^[-*_]{3,}$/.test(line)) {
      blocks.push({ id: nextEditorialId('div'), type: 'divider', style: 'line' });
      i += 1;
      continue;
    }

    // Markdown table
    if (line.startsWith('|') && line.endsWith('|')) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i]!.trim().startsWith('|') && lines[i]!.trim().endsWith('|')) {
        tableLines.push(lines[i]!.trim());
        i += 1;
      }
      const rows = tableLines
        .filter((l) => !/^\|[\s:-]+\|$/.test(l))
        .filter((l) => l.replace(/[\s|:-]/g, '').length > 0)
        .map((l) =>
          l
            .slice(1, -1)
            .split('|')
            .map((cell) => cell.trim())
        );

      if (rows.length > 0) {
        blocks.push({
          id: nextEditorialId('tbl'),
          type: 'table',
          headers: rows[0]!,
          rows: rows.slice(1),
        });
      }
      continue;
    }

    // Callout / Quote
    if (line.startsWith('>')) {
      const clean = line.replace(/^>\s*/, '');
      blocks.push({
        id: nextEditorialId('call'),
        type: 'callout',
        tone: inferCalloutTone(clean),
        text: clean,
      });
      i += 1;
      continue;
    }

    // Unordered list
    if (/^([-*•])\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^([-*•])\s+/.test(lines[i]!.trim())) {
        items.push(lines[i]!.trim().replace(/^([-*•])\s+/, ''));
        i += 1;
      }
      blocks.push({
        id: nextEditorialId('ul'),
        type: 'list',
        ordered: false,
        items,
      });
      continue;
    }

    // Ordered list
    if (/^\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i]!.trim())) {
        items.push(lines[i]!.trim().replace(/^\d+[.)]\s+/, ''));
        i += 1;
      }
      blocks.push({
        id: nextEditorialId('ol'),
        type: 'list',
        ordered: true,
        items,
      });
      continue;
    }

    // Headings
    if (line.startsWith('#### ')) {
      blocks.push({ id: nextEditorialId('h4'), type: 'heading', level: 4, text: line.slice(5).trim() });
      i += 1;
      continue;
    }
    if (line.startsWith('### ')) {
      blocks.push({ id: nextEditorialId('h3'), type: 'heading', level: 3, text: line.slice(4).trim() });
      i += 1;
      continue;
    }
    if (line.startsWith('## ')) {
      blocks.push({ id: nextEditorialId('h2'), type: 'heading', level: 2, text: line.slice(3).trim() });
      i += 1;
      continue;
    }
    if (line.startsWith('# ')) {
      blocks.push({ id: nextEditorialId('h2'), type: 'heading', level: 2, text: line.slice(2).trim() });
      i += 1;
      continue;
    }

    // Paragraph
    blocks.push({
      id: nextEditorialId('p'),
      type: 'paragraph',
      text: line,
    });
    i += 1;
  }

  return blocks;
}

/**
 * Serializes typed blocks back to clean Markdown for legacy compatibility
 * (e.g., Marketing 360 summaries, legacy chapter review API, or plain-text export).
 */
export function editorialBlocksToMarkdown(blocks: EditorialBlock[]): string {
  return blocks
    .map((block) => {
      switch (block.type) {
        case 'heading':
          return `${'#'.repeat(block.level)} ${block.text}`;
        case 'paragraph':
          return block.text;
        case 'quote':
          return `> "${block.text}"${block.attribution ? ` — ${block.attribution}` : ''}`;
        case 'callout':
          return `> ${block.title ? `**${block.title}:** ` : ''}${block.text}`;
        case 'list':
          return block.items
            .map((item, idx) => (block.ordered ? `${idx + 1}. ${item}` : `- ${item}`))
            .join('\n');
        case 'table': {
          const headerLine = `| ${block.headers.join(' | ')} |`;
          const sepLine = `| ${block.headers.map(() => '---').join(' | ')} |`;
          const bodyLines = block.rows.map((r) => `| ${r.join(' | ')} |`);
          return [headerLine, sepLine, ...bodyLines].join('\n');
        }
        case 'case_study':
          return `### Estudo de Caso: ${block.title}\n\n${block.context}\n\n**Resultado:** ${block.outcome}`;
        case 'exercise':
          return `### Exercício Prático: ${block.title}\n\n${block.prompt}\n\n${block.steps
            .map((s, idx) => `${idx + 1}. ${s}`)
            .join('\n')}`;
        case 'diagram':
          return `### ${block.title}\n${block.nodes
            .map((n, idx) => `${idx + 1}. **${n.label}**${n.detail ? ` — ${n.detail}` : ''}`)
            .join('\n')}`;
        case 'divider':
          return '---';
        case 'image':
        case 'chart':
        case 'page_break':
          return '';
      }
    })
    .filter(Boolean)
    .join('\n\n');
}

function mapLegacyCoverThemeToEditorial(
  coverTheme?: 'ORANGE' | 'INDIGO' | 'EMERALD' | 'SLATE'
): EditorialThemeId {
  switch (coverTheme) {
    case 'INDIGO':
      return 'DIGITAL_MARKETING';
    case 'EMERALD':
      return 'EDUCATIONAL';
    case 'SLATE':
      return 'MINIMALIST_PREMIUM';
    case 'ORANGE':
    default:
      return 'MODERN_EDITORIAL';
  }
}

export function isEditorialDocumentV2(value: unknown): value is EditorialDocumentV2 {
  return (
    typeof value === 'object' &&
    value !== null &&
    'schemaVersion' in value &&
    (value as { schemaVersion?: unknown }).schemaVersion === 2 &&
    Array.isArray((value as { sections?: unknown }).sections)
  );
}

/**
 * Lossless migration from v1 EbookVisualBook / GeneratedEbook to EditorialDocumentV2.
 */
export function legacyEbookToEditorialV2(
  legacy: EbookVisualBook,
  options?: {
    topic?: string;
    targetAudience?: string;
    language?: 'pt-AO' | 'pt-PT' | 'en' | 'fr' | 'es';
    tone?: string;
    themeId?: EditorialThemeId;
  }
): EditorialDocumentV2 {
  const themeId = options?.themeId || mapLegacyCoverThemeToEditorial(legacy.coverTheme);
  const theme = getEditorialTheme(themeId);

  const sections: EditorialSection[] = [];

  if (legacy.introduction?.trim()) {
    sections.push({
      id: nextEditorialId('sec'),
      type: 'INTRODUCTION',
      title: 'Introdução',
      enabled: true,
      startOnNewPage: true,
      keyTakeaways: [],
      blocks: markdownToEditorialBlocks(legacy.introduction),
    });
  }

  for (const ch of legacy.chapters || []) {
    const blocks: EditorialBlock[] = [];

    const imageUrl =
      ch.imageUrl || resolveRealisticEbookImage(`${legacy.title} ${ch.title}`, ch.number, ch.imageKeywords);
    if (imageUrl) {
      blocks.push({
        id: nextEditorialId('img'),
        type: 'image',
        url: imageUrl,
        caption: ch.imageCaption || `Figura ${ch.number}.1 — ${ch.title}`,
        alt: ch.title,
        keywords: ch.imageKeywords,
        layout: 'centered',
      });
    }

    const chart =
      ch.chart !== undefined ? ch.chart : buildFallbackChapterChart(legacy.title, ch.title, ch.number);
    if (chart) {
      blocks.push({
        id: nextEditorialId('cht'),
        type: 'chart',
        chart,
      });
    }

    blocks.push(...markdownToEditorialBlocks(ch.content || ''));

    sections.push({
      id: nextEditorialId('sec'),
      type: 'CHAPTER',
      number: ch.number,
      title: ch.title,
      focus: ch.focus,
      enabled: true,
      startOnNewPage: true,
      reviewedByEditor: ch.reviewedByEditor,
      keyTakeaways: Array.isArray(ch.keyTakeaways) ? ch.keyTakeaways : [],
      blocks,
    });
  }

  return {
    schemaVersion: 2,
    creationMode: 'AI',
    title: legacy.title,
    subtitle: legacy.subtitle || '',
    topic: options?.topic || legacy.title,
    objective: '',
    targetAudience: options?.targetAudience || '',
    authorName: legacy.authorName || 'HOT-M Academy',
    authorBio: '',
    language: options?.language || 'pt-AO',
    tone: options?.tone || 'Didático, técnico e prático',
    themeId,
    cover: {
      layout: theme.defaultCoverLayout,
      badgeText: 'HOT-M EDITORIAL EDITION',
      title: legacy.title,
      subtitle: legacy.subtitle || '',
      authorName: legacy.authorName || 'HOT-M Academy',
      publisherLabel: 'HOT-M Editorial Studio',
      imageUrl: legacy.coverImageUrl || resolveRealisticEbookImage(legacy.title, 0),
      imagePosition: 'background',
      alignment: 'left',
      showGeometricAccent: true,
    },
    layout: {
      pageSize: 'A4',
      margins: 'balanced',
      fontScale: 1,
      lineHeight: 1.65,
      textAlign: theme.pageGeometry.defaultAlignment,
      showHeader: true,
      headerText: legacy.title,
      showFooter: true,
      footerText: legacy.authorName || 'HOT-M Academy',
      showPageNumbers: true,
      pageNumberPosition: 'bottom-right',
    },
    sections,
    quiz: Array.isArray(legacy.quiz) ? legacy.quiz : [],
    glossary: Array.isArray(legacy.glossary) ? legacy.glossary : [],
    snapshots: [],
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Projects EditorialDocumentV2 back into EbookVisualBook so legacy consumers
 * (auto-prepare-product, publish-asset v1 fallback, Marketing360Kit) remain 100% compatible.
 */
export function editorialV2ToLegacyEbook(doc: EditorialDocumentV2): EbookVisualBook {
  const introSection = doc.sections.find((s) => s.enabled && s.type === 'INTRODUCTION');
  const chapterSections = doc.sections.filter(
    (s) => s.enabled && (s.type === 'CHAPTER' || s.type === 'SUBCHAPTER' || s.type === 'CASE_STUDY')
  );

  const chapters: EbookVisualChapter[] = chapterSections.map((sec, idx) => {
    const firstImage = sec.blocks.find((b) => b.type === 'image');
    const firstChart = sec.blocks.find((b) => b.type === 'chart');
    const markdown = editorialBlocksToMarkdown(sec.blocks);

    return {
      number: sec.number ?? idx + 1,
      title: sec.title,
      focus: sec.focus,
      content: markdown,
      keyTakeaways: sec.keyTakeaways || [],
      wordCount: countSectionWords(sec),
      reviewedByEditor: sec.reviewedByEditor,
      imageUrl: firstImage?.type === 'image' ? firstImage.url : undefined,
      imageCaption: firstImage?.type === 'image' ? firstImage.caption : undefined,
      imageKeywords: firstImage?.type === 'image' ? firstImage.keywords : undefined,
      chart: firstChart?.type === 'chart' ? firstChart.chart : null,
    };
  });

  const coverThemeMap: Record<EditorialThemeId, 'ORANGE' | 'INDIGO' | 'EMERALD' | 'SLATE'> = {
    MINIMALIST_PREMIUM: 'SLATE',
    MODERN_EDITORIAL: 'ORANGE',
    CORPORATE: 'INDIGO',
    ACADEMIC: 'SLATE',
    EDUCATIONAL: 'EMERALD',
    DIGITAL_MARKETING: 'INDIGO',
    LUXURY: 'SLATE',
    CREATIVE: 'INDIGO',
    MAGAZINE: 'ORANGE',
    TRADITIONAL_BOOK: 'SLATE',
  };

  return {
    title: doc.title,
    subtitle: doc.subtitle,
    authorName: doc.authorName,
    coverTheme: coverThemeMap[doc.themeId] || 'ORANGE',
    coverImageUrl: doc.cover.imageUrl,
    introduction: introSection ? editorialBlocksToMarkdown(introSection.blocks) : '',
    chapters,
    quiz: doc.quiz || [],
    glossary: doc.glossary || [],
  };
}

/**
 * Factory for creating a clean editorial eBook manually (zero AI required)
 * or initializing a structured document before AI / Import populates it.
 */
export function createBlankEditorialDocument(params: {
  title: string;
  subtitle?: string;
  authorName?: string;
  topic?: string;
  targetAudience?: string;
  themeId?: EditorialThemeId;
  creationMode?: EditorialCreationMode;
}): EditorialDocumentV2 {
  const themeId = params.themeId || 'MODERN_EDITORIAL';
  const theme = getEditorialTheme(themeId);
  const title = params.title.trim() || 'Novo eBook Editorial';
  const authorName = params.authorName?.trim() || 'HOT-M Academy';

  return {
    schemaVersion: 2,
    creationMode: params.creationMode || 'MANUAL',
    title,
    subtitle: params.subtitle || 'Guia prático completo em edição digital profissional',
    topic: params.topic || title,
    objective: '',
    targetAudience: params.targetAudience || '',
    authorName,
    authorBio: '',
    language: 'pt-AO',
    tone: 'Didático, técnico e prático',
    themeId,
    cover: {
      layout: theme.defaultCoverLayout,
      badgeText: 'EDIÇÃO EDITORIAL',
      title,
      subtitle: params.subtitle || 'Guia prático completo em edição digital profissional',
      authorName,
      publisherLabel: 'HOT-M Editorial Studio',
      imagePosition: 'background',
      alignment: 'left',
      showGeometricAccent: true,
    },
    layout: {
      pageSize: 'A4',
      margins: 'balanced',
      fontScale: 1,
      lineHeight: 1.65,
      textAlign: theme.pageGeometry.defaultAlignment,
      showHeader: true,
      headerText: title,
      showFooter: true,
      footerText: authorName,
      showPageNumbers: true,
      pageNumberPosition: 'bottom-right',
    },
    sections: [
      {
        id: nextEditorialId('sec'),
        type: 'TITLE_PAGE',
        title: 'Página de Rosto',
        enabled: true,
        startOnNewPage: true,
        keyTakeaways: [],
        blocks: [
          {
            id: nextEditorialId('p'),
            type: 'paragraph',
            text: `${title} — ${authorName}`,
          },
        ],
      },
      {
        id: nextEditorialId('sec'),
        type: 'COPYRIGHT',
        title: 'Direitos Autorais',
        enabled: true,
        startOnNewPage: true,
        keyTakeaways: [],
        blocks: [
          {
            id: nextEditorialId('p'),
            type: 'paragraph',
            text: `© ${new Date().getFullYear()} ${authorName}. Todos os direitos reservados. Nenhuma parte desta publicação pode ser reproduzida sem autorização prévia do autor.`,
          },
        ],
      },
      {
        id: nextEditorialId('sec'),
        type: 'INTRODUCTION',
        title: 'Introdução',
        enabled: true,
        startOnNewPage: true,
        keyTakeaways: [],
        blocks: [
          {
            id: nextEditorialId('p'),
            type: 'paragraph',
            text: 'Comece aqui a apresentar a promessa central da obra, o contexto do leitor e como tirar o máximo proveito de cada capítulo.',
            dropCap: theme.typography.dropCapEnabled,
          },
        ],
      },
      {
        id: nextEditorialId('sec'),
        type: 'CHAPTER',
        number: 1,
        title: 'Capítulo 1 — Fundamentos Essenciais',
        enabled: true,
        startOnNewPage: true,
        keyTakeaways: ['Defina o objetivo central do capítulo', 'Aplique o primeiro passo prático hoje'],
        blocks: [
          {
            id: nextEditorialId('h2'),
            type: 'heading',
            level: 2,
            text: '1.1 Ponto de Partida',
          },
          {
            id: nextEditorialId('p'),
            type: 'paragraph',
            text: 'Escreva diretamente neste bloco ou utilize os controlos do Estúdio para adicionar imagens, tabelas, caixas de destaque, citações e diagramas.',
          },
          {
            id: nextEditorialId('call'),
            type: 'callout',
            tone: 'tip',
            title: 'Dica Editorial',
            text: 'Combine parágrafos curtos com caixas de destaque e tabelas comparativas para aumentar a retenção do leitor.',
          },
        ],
      },
      {
        id: nextEditorialId('sec'),
        type: 'CONCLUSION',
        title: 'Conclusão & Próximos Passos',
        enabled: true,
        startOnNewPage: true,
        keyTakeaways: [],
        blocks: [
          {
            id: nextEditorialId('p'),
            type: 'paragraph',
            text: 'Sintetize as principais lições da obra e convide o leitor à ação imediata.',
          },
        ],
      },
      {
        id: nextEditorialId('sec'),
        type: 'ABOUT_AUTHOR',
        title: 'Sobre o Autor',
        enabled: true,
        startOnNewPage: true,
        keyTakeaways: [],
        blocks: [
          {
            id: nextEditorialId('p'),
            type: 'paragraph',
            text: `${authorName} é especialista e produtor digital na plataforma HOT-M.`,
          },
        ],
      },
    ],
    quiz: [],
    glossary: [],
    snapshots: [],
    updatedAt: new Date().toISOString(),
  };
}
