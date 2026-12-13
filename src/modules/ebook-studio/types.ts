import { z } from 'zod';
import type { EbookChapterChart } from '@/modules/ai-studio/ebook-visuals';

/**
 * HOT-M Editorial Studio — Canonical Document Model (v2)
 *
 * Block-based, theme-aware, paginated publication model supporting:
 * - AI-assisted creation, Document Import (DOCX/PDF/TXT/MD), and Manual authoring
 * - 14+ optional editorial sections (front-matter, body, back-matter)
 * - Typed editorial blocks (headings, paragraphs, tables, callouts, quotes, charts, diagrams, images, exercises, case studies)
 * - 10 cohesive Editorial Design Themes
 * - Independent Cover Studio configuration
 * - Deterministic pagination & export (PDF, EPUB, DOCX)
 */

export const EditorialThemeIdEnum = z.enum([
  'MINIMALIST_PREMIUM',
  'MODERN_EDITORIAL',
  'CORPORATE',
  'ACADEMIC',
  'EDUCATIONAL',
  'DIGITAL_MARKETING',
  'LUXURY',
  'CREATIVE',
  'MAGAZINE',
  'TRADITIONAL_BOOK',
]);
export type EditorialThemeId = z.infer<typeof EditorialThemeIdEnum>;

export const EditorialSectionTypeEnum = z.enum([
  'COVER',
  'TITLE_PAGE',
  'COPYRIGHT',
  'DEDICATION',
  'PREFACE',
  'TOC',
  'INTRODUCTION',
  'CHAPTER',
  'SUBCHAPTER',
  'CASE_STUDY',
  'EXERCISE',
  'CONCLUSION',
  'REFERENCES',
  'ABOUT_AUTHOR',
  'QUIZ',
  'GLOSSARY',
]);
export type EditorialSectionType = z.infer<typeof EditorialSectionTypeEnum>;

export const EditorialCreationModeEnum = z.enum(['AI', 'IMPORT', 'MANUAL', 'YOUTUBE']);
export type EditorialCreationMode = z.infer<typeof EditorialCreationModeEnum>;

export const PageSizeEnum = z.enum(['A4', 'LETTER', 'BOOK_6X9']);
export type PageSize = z.infer<typeof PageSizeEnum>;

export const MarginPresetEnum = z.enum(['compact', 'balanced', 'generous']);
export type MarginPreset = z.infer<typeof MarginPresetEnum>;

export const TextAlignEnum = z.enum(['left', 'justify', 'center']);
export type TextAlign = z.infer<typeof TextAlignEnum>;

export const CoverLayoutEnum = z.enum([
  'EDITORIAL_SPLIT',
  'FULL_BLEED_OVERLAY',
  'MINIMAL_TYPOGRAPHIC',
  'MAGAZINE_FRAME',
  'LUXURY_MONOGRAM',
]);
export type CoverLayout = z.infer<typeof CoverLayoutEnum>;

export const CalloutToneEnum = z.enum(['tip', 'warning', 'example', 'exercise', 'insight']);
export type CalloutTone = z.infer<typeof CalloutToneEnum>;

export const DiagramTypeEnum = z.enum(['process', 'comparison', 'hierarchy', 'timeline', 'framework']);
export type DiagramType = z.infer<typeof DiagramTypeEnum>;

export const EditorialBlockSchema = z.discriminatedUnion('type', [
  z.object({
    id: z.string(),
    type: z.literal('heading'),
    level: z.union([z.literal(2), z.literal(3), z.literal(4)]),
    text: z.string(),
  }),
  z.object({
    id: z.string(),
    type: z.literal('paragraph'),
    text: z.string(),
    dropCap: z.boolean().optional(),
  }),
  z.object({
    id: z.string(),
    type: z.literal('quote'),
    text: z.string(),
    attribution: z.string().optional(),
  }),
  z.object({
    id: z.string(),
    type: z.literal('callout'),
    tone: CalloutToneEnum.default('insight'),
    title: z.string().optional(),
    text: z.string(),
  }),
  z.object({
    id: z.string(),
    type: z.literal('list'),
    ordered: z.boolean().default(false),
    items: z.array(z.string()),
  }),
  z.object({
    id: z.string(),
    type: z.literal('table'),
    caption: z.string().optional(),
    headers: z.array(z.string()),
    rows: z.array(z.array(z.string())),
  }),
  z.object({
    id: z.string(),
    type: z.literal('image'),
    url: z.string(),
    caption: z.string().optional(),
    alt: z.string().optional(),
    keywords: z.string().optional(),
    layout: z.enum(['full', 'wide', 'centered', 'float-right']).default('centered'),
  }),
  z.object({
    id: z.string(),
    type: z.literal('chart'),
    chart: z.object({
      title: z.string(),
      subtitle: z.string().optional(),
      type: z.enum(['bar', 'line', 'donut']),
      unit: z.string().optional(),
      data: z.array(
        z.object({
          label: z.string(),
          value: z.number(),
          color: z.string().optional(),
        })
      ),
    }),
  }),
  z.object({
    id: z.string(),
    type: z.literal('diagram'),
    diagramType: DiagramTypeEnum.default('process'),
    title: z.string(),
    nodes: z.array(
      z.object({
        label: z.string(),
        detail: z.string().optional(),
      })
    ),
  }),
  z.object({
    id: z.string(),
    type: z.literal('case_study'),
    title: z.string(),
    context: z.string(),
    outcome: z.string(),
  }),
  z.object({
    id: z.string(),
    type: z.literal('exercise'),
    title: z.string(),
    prompt: z.string(),
    steps: z.array(z.string()).default([]),
  }),
  z.object({
    id: z.string(),
    type: z.literal('divider'),
    style: z.enum(['line', 'ornament', 'dots']).default('line'),
  }),
  z.object({
    id: z.string(),
    type: z.literal('page_break'),
  }),
]);

export type EditorialBlock = z.infer<typeof EditorialBlockSchema>;

export const EditorialSectionSchema = z.object({
  id: z.string(),
  type: EditorialSectionTypeEnum,
  number: z.number().int().min(0).optional(),
  title: z.string(),
  subtitle: z.string().optional(),
  focus: z.string().optional(),
  enabled: z.boolean().default(true),
  startOnNewPage: z.boolean().default(true),
  reviewedByEditor: z.boolean().optional(),
  keyTakeaways: z.array(z.string()).default([]),
  blocks: z.array(EditorialBlockSchema).default([]),
});
export type EditorialSection = z.infer<typeof EditorialSectionSchema>;

export const CoverConfigSchema = z.object({
  layout: CoverLayoutEnum.default('EDITORIAL_SPLIT'),
  badgeText: z.string().default('EDIÇÃO EDITORIAL'),
  title: z.string(),
  subtitle: z.string().default(''),
  authorName: z.string().default('HOT-M Academy'),
  publisherLabel: z.string().default('HOT-M Editorial Studio'),
  imageUrl: z.string().optional(),
  imagePosition: z.enum(['background', 'top', 'bottom', 'right']).default('background'),
  accentColor: z.string().optional(),
  backgroundColor: z.string().optional(),
  textColor: z.string().optional(),
  titleFont: z.string().optional(),
  alignment: z.enum(['left', 'center']).default('left'),
  showGeometricAccent: z.boolean().default(true),
});
export type CoverConfig = z.infer<typeof CoverConfigSchema>;

export const PageLayoutConfigSchema = z.object({
  pageSize: PageSizeEnum.default('A4'),
  margins: MarginPresetEnum.default('balanced'),
  fontScale: z.number().min(0.85).max(1.25).default(1),
  lineHeight: z.number().min(1.35).max(1.95).default(1.65),
  textAlign: TextAlignEnum.default('left'),
  customPrimaryColor: z.string().optional(),
  customAccentColor: z.string().optional(),
  customHeadingFont: z.string().optional(),
  customBodyFont: z.string().optional(),
  showHeader: z.boolean().default(true),
  headerText: z.string().optional(),
  showFooter: z.boolean().default(true),
  footerText: z.string().optional(),
  showPageNumbers: z.boolean().default(true),
  pageNumberPosition: z.enum(['bottom-right', 'bottom-center', 'bottom-left']).default('bottom-right'),
});
export type PageLayoutConfig = z.infer<typeof PageLayoutConfigSchema>;

export const EditorialSnapshotSchema = z.object({
  id: z.string(),
  createdAt: z.string(),
  label: z.string(),
  wordCount: z.number().int().min(0),
  sectionCount: z.number().int().min(0),
});
export type EditorialSnapshot = z.infer<typeof EditorialSnapshotSchema>;

export const EditorialDocumentV2Schema = z.object({
  schemaVersion: z.literal(2).default(2),
  id: z.string().optional(),
  creationMode: EditorialCreationModeEnum.default('AI'),
  title: z.string().min(1),
  subtitle: z.string().default(''),
  topic: z.string().default(''),
  objective: z.string().default(''),
  targetAudience: z.string().default(''),
  authorName: z.string().default('HOT-M Academy'),
  authorBio: z.string().default(''),
  language: z.enum(['pt-AO', 'pt-PT', 'en', 'fr', 'es']).default('pt-AO'),
  tone: z.string().default('Didático, técnico e prático'),
  themeId: EditorialThemeIdEnum.default('MODERN_EDITORIAL'),
  cover: CoverConfigSchema,
  layout: PageLayoutConfigSchema,
  sections: z.array(EditorialSectionSchema).default([]),
  quiz: z
    .array(
      z.object({
        question: z.string(),
        options: z.array(z.string()),
        correctIndex: z.number().int().min(0),
      })
    )
    .default([]),
  glossary: z
    .array(
      z.object({
        term: z.string(),
        definition: z.string(),
      })
    )
    .default([]),
  snapshots: z.array(EditorialSnapshotSchema).default([]),
  updatedAt: z.string().optional(),
});

export type EditorialDocumentV2 = z.infer<typeof EditorialDocumentV2Schema>;

export type EditorialChartBlockData = EbookChapterChart;

export function countBlockWords(block: EditorialBlock): number {
  switch (block.type) {
    case 'heading':
    case 'paragraph':
      return block.text.trim().split(/\s+/).filter(Boolean).length;
    case 'quote':
      return `${block.text} ${block.attribution || ''}`.trim().split(/\s+/).filter(Boolean).length;
    case 'callout':
      return `${block.title || ''} ${block.text}`.trim().split(/\s+/).filter(Boolean).length;
    case 'list':
      return block.items.join(' ').trim().split(/\s+/).filter(Boolean).length;
    case 'table':
      return [...block.headers, ...block.rows.flat()].join(' ').trim().split(/\s+/).filter(Boolean).length;
    case 'case_study':
      return `${block.title} ${block.context} ${block.outcome}`.trim().split(/\s+/).filter(Boolean).length;
    case 'exercise':
      return `${block.title} ${block.prompt} ${block.steps.join(' ')}`.trim().split(/\s+/).filter(Boolean).length;
    case 'diagram':
      return `${block.title} ${block.nodes.map((n) => `${n.label} ${n.detail || ''}`).join(' ')}`
        .trim()
        .split(/\s+/)
        .filter(Boolean).length;
    case 'image':
      return (block.caption || '').trim().split(/\s+/).filter(Boolean).length;
    case 'chart':
      return `${block.chart.title} ${block.chart.subtitle || ''}`.trim().split(/\s+/).filter(Boolean).length;
    case 'divider':
    case 'page_break':
      return 0;
  }
}

export function countSectionWords(section: EditorialSection): number {
  const blockWords = section.blocks.reduce((sum, b) => sum + countBlockWords(b), 0);
  const takeawayWords = section.keyTakeaways.join(' ').trim().split(/\s+/).filter(Boolean).length;
  return blockWords + takeawayWords;
}

export function countDocumentWords(doc: EditorialDocumentV2): number {
  return doc.sections
    .filter((s) => s.enabled)
    .reduce((sum, s) => sum + countSectionWords(s), 0);
}
