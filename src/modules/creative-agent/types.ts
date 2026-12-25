import { z } from 'zod';

export const CreativeFormatEnum = z.enum([
  'PRESENTATION',
  'DOCUMENT',
  'LANDING_PAGE',
  'CAROUSEL',
  'INFOGRAPHIC',
]);
export type CreativeFormat = z.infer<typeof CreativeFormatEnum>;

export const CreativeThemeIdEnum = z.enum([
  'HOTM_EDITORIAL',
  'EXECUTIVE_DARK',
  'MINIMAL_PAPER',
  'SAAS_GRADIENT',
  'ANGOLA_GOLD',
  'ROYAL_INDIGO',
]);
export type CreativeThemeId = z.infer<typeof CreativeThemeIdEnum>;

export const CreativeCardLayoutEnum = z.enum([
  'HERO',
  'SPLIT_MEDIA',
  'BULLETS_GRID',
  'METRICS_GRID',
  'TIMELINE',
  'COMPARISON',
  'QUOTE_SPOTLIGHT',
  'CTA_BANNER',
]);
export type CreativeCardLayout = z.infer<typeof CreativeCardLayoutEnum>;

export const CreativeMetricSchema = z.object({
  label: z.string().min(1).max(80),
  value: z.string().min(1).max(40),
  hint: z.string().max(120).optional(),
});

export const CreativeColumnSchema = z.object({
  title: z.string().min(1).max(100),
  items: z.array(z.string().min(1).max(240)).max(8).default([]),
});

export const CreativeCardSchema = z.object({
  id: z.string().min(1),
  layout: CreativeCardLayoutEnum.default('BULLETS_GRID'),
  eyebrow: z.string().max(80).optional().default(''),
  title: z.string().min(1).max(200),
  subtitle: z.string().max(320).optional().default(''),
  body: z.string().max(2400).optional().default(''),
  bullets: z.array(z.string().max(280)).max(8).optional().default([]),
  metrics: z.array(CreativeMetricSchema).max(6).optional().default([]),
  columns: z.array(CreativeColumnSchema).max(3).optional().default([]),
  imageUrl: z.string().max(2000).optional(),
  ctaLabel: z.string().max(80).optional(),
});
export type CreativeCard = z.infer<typeof CreativeCardSchema>;

export const CreativeAuditEntrySchema = z.object({
  id: z.string(),
  timestamp: z.string(),
  command: z.string(),
  summary: z.string(),
  scope: z.enum(['CARD', 'DOCUMENT', 'THEME', 'FORMAT']),
});
export type CreativeAuditEntry = z.infer<typeof CreativeAuditEntrySchema>;

export const CreativeDocumentSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  id: z.string().min(1),
  title: z.string().min(1).max(200),
  subtitle: z.string().max(320).optional().default(''),
  format: CreativeFormatEnum.default('PRESENTATION'),
  themeId: CreativeThemeIdEnum.default('HOTM_EDITORIAL'),
  sourceProductId: z.string().optional(),
  sourceEbookTitle: z.string().optional(),
  cards: z.array(CreativeCardSchema).min(1).max(24),
  auditLog: z.array(CreativeAuditEntrySchema).optional().default([]),
  updatedAt: z.string().optional(),
});
export type CreativeDocument = z.infer<typeof CreativeDocumentSchema>;

export interface CreativeThemeSpec {
  id: CreativeThemeId;
  name: string;
  tagline: string;
  pageBg: string;
  cardBg: string;
  cardBorder: string;
  textPrimary: string;
  textMuted: string;
  accent: string;
  accentSoft: string;
  heroGradient: string;
  isDark: boolean;
}

export const CREATIVE_THEMES: Record<CreativeThemeId, CreativeThemeSpec> = {
  HOTM_EDITORIAL: {
    id: 'HOTM_EDITORIAL',
    name: 'HOT-M Editorial',
    tagline: 'Laranja assinatura sobre branco limpo',
    pageBg: '#f8fafc',
    cardBg: '#ffffff',
    cardBorder: '#e2e8f0',
    textPrimary: '#0f172a',
    textMuted: '#475569',
    accent: '#ea580c',
    accentSoft: '#fff7ed',
    heroGradient: 'linear-gradient(135deg, #0f172a 0%, #1e293b 55%, #9a3412 100%)',
    isDark: false,
  },
  EXECUTIVE_DARK: {
    id: 'EXECUTIVE_DARK',
    name: 'Executivo Dark',
    tagline: 'Obsidiana premium com acento âmbar',
    pageBg: '#090d16',
    cardBg: '#111827',
    cardBorder: '#1f2937',
    textPrimary: '#f8fafc',
    textMuted: '#94a3b8',
    accent: '#f59e0b',
    accentSoft: '#1f2937',
    heroGradient: 'linear-gradient(135deg, #020617 0%, #0f172a 60%, #78350f 100%)',
    isDark: true,
  },
  MINIMAL_PAPER: {
    id: 'MINIMAL_PAPER',
    name: 'Papel Editorial',
    tagline: 'Creme tipográfico estilo relatório consultoria',
    pageBg: '#f5f2eb',
    cardBg: '#fffdf9',
    cardBorder: '#e5dfd3',
    textPrimary: '#1c1917',
    textMuted: '#57534e',
    accent: '#0f766e',
    accentSoft: '#f0fdfa',
    heroGradient: 'linear-gradient(135deg, #1c1917 0%, #292524 65%, #115e59 100%)',
    isDark: false,
  },
  SAAS_GRADIENT: {
    id: 'SAAS_GRADIENT',
    name: 'SaaS Moderno',
    tagline: 'Índigo e violeta para startups e tech',
    pageBg: '#eef2ff',
    cardBg: '#ffffff',
    cardBorder: '#c7d2fe',
    textPrimary: '#0f172a',
    textMuted: '#475569',
    accent: '#4f46e5',
    accentSoft: '#eef2ff',
    heroGradient: 'linear-gradient(135deg, #1e1b4b 0%, #3730a3 55%, #7c3aed 100%)',
    isDark: false,
  },
  ANGOLA_GOLD: {
    id: 'ANGOLA_GOLD',
    name: 'Angola Luxo',
    tagline: 'Carvão nobre com ouro e terracota',
    pageBg: '#14110f',
    cardBg: '#1c1714',
    cardBorder: '#3a2e25',
    textPrimary: '#faf5ef',
    textMuted: '#c7b8a8',
    accent: '#d97706',
    accentSoft: '#2a2018',
    heroGradient: 'linear-gradient(135deg, #14110f 0%, #451a03 55%, #b45309 100%)',
    isDark: true,
  },
  ROYAL_INDIGO: {
    id: 'ROYAL_INDIGO',
    name: 'Royal Indigo',
    tagline: 'Azul profundo corporativo e ciano',
    pageBg: '#0b1120',
    cardBg: '#111c33',
    cardBorder: '#1e3a5f',
    textPrimary: '#f1f5f9',
    textMuted: '#94a3b8',
    accent: '#38bdf8',
    accentSoft: '#0f2942',
    heroGradient: 'linear-gradient(135deg, #020617 0%, #0f172a 55%, #0369a1 100%)',
    isDark: true,
  },
};

export const CREATIVE_FORMAT_META: Record<
  CreativeFormat,
  { label: string; emoji: string; description: string }
> = {
  PRESENTATION: {
    label: 'Apresentação (Deck)',
    emoji: '📽️',
    description: 'Slides visuais de alto impacto prontos para apresentar em ecrã inteiro.',
  },
  DOCUMENT: {
    label: 'Documento Executivo',
    emoji: '📄',
    description: 'Relatório, proposta comercial ou plano estratégico estruturado.',
  },
  LANDING_PAGE: {
    label: 'Website / Landing Page',
    emoji: '🌐',
    description: 'Página de vendas ou site institucional com Hero, benefícios e CTA.',
  },
  CAROUSEL: {
    label: 'Carrossel Social',
    emoji: '📱',
    description: 'Sequência de cartões virais para Instagram, LinkedIn e WhatsApp.',
  },
  INFOGRAPHIC: {
    label: 'Infográfico Visual',
    emoji: '📊',
    description: 'Síntese visual orientada a métricas, passos e comparações.',
  },
};

export const CREATIVE_LAYOUT_LABELS: Record<CreativeCardLayout, string> = {
  HERO: 'Capa / Hero',
  SPLIT_MEDIA: 'Dividido + Imagem',
  BULLETS_GRID: 'Pontos em Grelha',
  METRICS_GRID: 'Métricas de Impacto',
  TIMELINE: 'Linha do Tempo',
  COMPARISON: 'Comparativo',
  QUOTE_SPOTLIGHT: 'Citação Destaque',
  CTA_BANNER: 'Chamada p/ Ação (CTA)',
};
