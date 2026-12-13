import type { CoverLayout, EditorialThemeId } from './types';

export interface EditorialThemeSpec {
  id: EditorialThemeId;
  name: string;
  tagline: string;
  bestFor: string;
  defaultCoverLayout: CoverLayout;
  typography: {
    headingFont: string;
    bodyFont: string;
    accentFont: string;
    /** PDF built-in font family mapping for crisp native vector PDF export */
    pdfHeadingFamily: 'Helvetica-Bold' | 'Times-Bold' | 'Courier-Bold';
    pdfBodyFamily: 'Helvetica' | 'Times-Roman' | 'Courier';
    headingWeight: number;
    headingTracking: string;
    headingTransform: 'none' | 'uppercase';
    dropCapEnabled: boolean;
  };
  palette: {
    pageBg: string;
    surfaceBg: string;
    textPrimary: string;
    textMuted: string;
    primary: string;
    accent: string;
    border: string;
    coverBg: string;
    coverText: string;
    calloutBg: string;
    tableHeaderBg: string;
    tableHeaderText: string;
  };
  chapterOpener: {
    style: 'minimal-rule' | 'editorial-band' | 'boxed-number' | 'classic-centered' | 'magazine-hero';
    badgePrefix: string;
  };
  imageTreatment: {
    borderRadius: string;
    borderStyle: string;
    shadow: string;
    captionAlign: 'left' | 'center';
  };
  pageGeometry: {
    defaultAlignment: 'left' | 'justify';
    headerStyle: 'rule' | 'minimal' | 'uppercase-caps';
    ornament: string;
  };
}

export const EDITORIAL_THEMES: Record<EditorialThemeId, EditorialThemeSpec> = {
  MINIMALIST_PREMIUM: {
    id: 'MINIMALIST_PREMIUM',
    name: 'Minimalista Premium',
    tagline: 'Respiro visual, linhas puras e foco absoluto no texto',
    bestFor: 'Guias executivos, ensaios modernos e manuais de alta clareza',
    defaultCoverLayout: 'MINIMAL_TYPOGRAPHIC',
    typography: {
      headingFont: '"Inter", "SF Pro Display", -apple-system, BlinkMacSystemFont, sans-serif',
      bodyFont: '"Inter", -apple-system, BlinkMacSystemFont, sans-serif',
      accentFont: '"JetBrains Mono", ui-monospace, monospace',
      pdfHeadingFamily: 'Helvetica-Bold',
      pdfBodyFamily: 'Helvetica',
      headingWeight: 700,
      headingTracking: '-0.025em',
      headingTransform: 'none',
      dropCapEnabled: false,
    },
    palette: {
      pageBg: '#ffffff',
      surfaceBg: '#fafafa',
      textPrimary: '#111827',
      textMuted: '#6b7280',
      primary: '#111827',
      accent: '#2563eb',
      border: '#e5e7eb',
      coverBg: '#0f172a',
      coverText: '#f8fafc',
      calloutBg: '#f8fafc',
      tableHeaderBg: '#111827',
      tableHeaderText: '#ffffff',
    },
    chapterOpener: {
      style: 'minimal-rule',
      badgePrefix: 'CAPÍTULO',
    },
    imageTreatment: {
      borderRadius: '6px',
      borderStyle: '1px solid #e5e7eb',
      shadow: 'none',
      captionAlign: 'left',
    },
    pageGeometry: {
      defaultAlignment: 'left',
      headerStyle: 'minimal',
      ornament: '—',
    },
  },

  MODERN_EDITORIAL: {
    id: 'MODERN_EDITORIAL',
    name: 'Editorial Moderno',
    tagline: 'Contraste elegante entre serifa editorial e sans-serif contemporânea',
    bestFor: 'Livros digitais comerciais, receitas premium e guias práticos',
    defaultCoverLayout: 'EDITORIAL_SPLIT',
    typography: {
      headingFont: '"Playfair Display", Georgia, "Times New Roman", serif',
      bodyFont: '"Inter", "Segoe UI", system-ui, sans-serif',
      accentFont: '"Inter", sans-serif',
      pdfHeadingFamily: 'Times-Bold',
      pdfBodyFamily: 'Helvetica',
      headingWeight: 800,
      headingTracking: '-0.02em',
      headingTransform: 'none',
      dropCapEnabled: true,
    },
    palette: {
      pageBg: '#ffffff',
      surfaceBg: '#fff7ed',
      textPrimary: '#1e293b',
      textMuted: '#64748b',
      primary: '#c2410c',
      accent: '#ea580c',
      border: '#e2e8f0',
      coverBg: '#1c1917',
      coverText: '#fffbeb',
      calloutBg: '#fff7ed',
      tableHeaderBg: '#1e293b',
      tableHeaderText: '#ffffff',
    },
    chapterOpener: {
      style: 'editorial-band',
      badgePrefix: 'CAPÍTULO',
    },
    imageTreatment: {
      borderRadius: '12px',
      borderStyle: '1px solid #e2e8f0',
      shadow: '0 10px 25px rgba(15, 23, 42, 0.08)',
      captionAlign: 'center',
    },
    pageGeometry: {
      defaultAlignment: 'left',
      headerStyle: 'rule',
      ornament: '✦',
    },
  },

  CORPORATE: {
    id: 'CORPORATE',
    name: 'Corporativo',
    tagline: 'Autoridade executiva, dados claros e estrutura de consultoria',
    bestFor: 'Whitepapers, relatórios B2B, playbooks empresariais e finanças',
    defaultCoverLayout: 'EDITORIAL_SPLIT',
    typography: {
      headingFont: '"Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif',
      bodyFont: '"Inter", "Segoe UI", system-ui, sans-serif',
      accentFont: '"Inter", sans-serif',
      pdfHeadingFamily: 'Helvetica-Bold',
      pdfBodyFamily: 'Helvetica',
      headingWeight: 800,
      headingTracking: '-0.015em',
      headingTransform: 'none',
      dropCapEnabled: false,
    },
    palette: {
      pageBg: '#ffffff',
      surfaceBg: '#f1f5f9',
      textPrimary: '#0f172a',
      textMuted: '#475569',
      primary: '#1e3a8a',
      accent: '#0284c7',
      border: '#cbd5e1',
      coverBg: '#0f172a',
      coverText: '#ffffff',
      calloutBg: '#eff6ff',
      tableHeaderBg: '#1e3a8a',
      tableHeaderText: '#ffffff',
    },
    chapterOpener: {
      style: 'boxed-number',
      badgePrefix: 'SECÇÃO',
    },
    imageTreatment: {
      borderRadius: '8px',
      borderStyle: '1px solid #cbd5e1',
      shadow: '0 4px 12px rgba(15, 23, 42, 0.06)',
      captionAlign: 'left',
    },
    pageGeometry: {
      defaultAlignment: 'left',
      headerStyle: 'uppercase-caps',
      ornament: '▪',
    },
  },

  ACADEMIC: {
    id: 'ACADEMIC',
    name: 'Académico',
    tagline: 'Rigor tipográfico clássico para teses, apostilas e pesquisa',
    bestFor: 'Materiais universitários, bolsas de estudo, ciência e direito',
    defaultCoverLayout: 'MINIMAL_TYPOGRAPHIC',
    typography: {
      headingFont: '"Merriweather", Georgia, "Times New Roman", serif',
      bodyFont: 'Georgia, "Times New Roman", serif',
      accentFont: '"Inter", sans-serif',
      pdfHeadingFamily: 'Times-Bold',
      pdfBodyFamily: 'Times-Roman',
      headingWeight: 700,
      headingTracking: '0em',
      headingTransform: 'none',
      dropCapEnabled: false,
    },
    palette: {
      pageBg: '#ffffff',
      surfaceBg: '#f8fafc',
      textPrimary: '#1f2937',
      textMuted: '#4b5563',
      primary: '#1f2937',
      accent: '#374151',
      border: '#d1d5db',
      coverBg: '#1f2937',
      coverText: '#f9fafb',
      calloutBg: '#f3f4f6',
      tableHeaderBg: '#1f2937',
      tableHeaderText: '#ffffff',
    },
    chapterOpener: {
      style: 'classic-centered',
      badgePrefix: 'CAPÍTULO',
    },
    imageTreatment: {
      borderRadius: '2px',
      borderStyle: '1px solid #d1d5db',
      shadow: 'none',
      captionAlign: 'center',
    },
    pageGeometry: {
      defaultAlignment: 'justify',
      headerStyle: 'rule',
      ornament: '§',
    },
  },

  EDUCATIONAL: {
    id: 'EDUCATIONAL',
    name: 'Educativo',
    tagline: 'Didático, acolhedor e estruturado para retenção e prática',
    bestFor: 'Apostilas de cursos, guias passo a passo, tutoriais e workshops',
    defaultCoverLayout: 'EDITORIAL_SPLIT',
    typography: {
      headingFont: '"Plus Jakarta Sans", system-ui, sans-serif',
      bodyFont: '"Inter", system-ui, sans-serif',
      accentFont: '"Inter", sans-serif',
      pdfHeadingFamily: 'Helvetica-Bold',
      pdfBodyFamily: 'Helvetica',
      headingWeight: 800,
      headingTracking: '-0.02em',
      headingTransform: 'none',
      dropCapEnabled: false,
    },
    palette: {
      pageBg: '#ffffff',
      surfaceBg: '#ecfdf5',
      textPrimary: '#0f172a',
      textMuted: '#475569',
      primary: '#047857',
      accent: '#0d9488',
      border: '#d1fae5',
      coverBg: '#064e3b',
      coverText: '#ecfdf5',
      calloutBg: '#ecfdf5',
      tableHeaderBg: '#047857',
      tableHeaderText: '#ffffff',
    },
    chapterOpener: {
      style: 'boxed-number',
      badgePrefix: 'MÓDULO',
    },
    imageTreatment: {
      borderRadius: '14px',
      borderStyle: '1px solid #a7f3d0',
      shadow: '0 8px 20px rgba(4, 120, 87, 0.08)',
      captionAlign: 'center',
    },
    pageGeometry: {
      defaultAlignment: 'left',
      headerStyle: 'rule',
      ornament: '◆',
    },
  },

  DIGITAL_MARKETING: {
    id: 'DIGITAL_MARKETING',
    name: 'Marketing Digital',
    tagline: 'Alto impacto visual, dinamismo e leitura escaneável de conversão',
    bestFor: 'Playbooks de vendas, tráfego pago, copywriting, funis e afiliados',
    defaultCoverLayout: 'FULL_BLEED_OVERLAY',
    typography: {
      headingFont: '"Montserrat", "Plus Jakarta Sans", system-ui, sans-serif',
      bodyFont: '"Inter", system-ui, sans-serif',
      accentFont: '"Montserrat", sans-serif',
      pdfHeadingFamily: 'Helvetica-Bold',
      pdfBodyFamily: 'Helvetica',
      headingWeight: 900,
      headingTracking: '-0.025em',
      headingTransform: 'none',
      dropCapEnabled: false,
    },
    palette: {
      pageBg: '#ffffff',
      surfaceBg: '#eef2ff',
      textPrimary: '#0f172a',
      textMuted: '#475569',
      primary: '#4f46e5',
      accent: '#f97316',
      border: '#e0e7ff',
      coverBg: '#312e81',
      coverText: '#ffffff',
      calloutBg: '#eef2ff',
      tableHeaderBg: '#4f46e5',
      tableHeaderText: '#ffffff',
    },
    chapterOpener: {
      style: 'editorial-band',
      badgePrefix: 'PLAYBOOK',
    },
    imageTreatment: {
      borderRadius: '14px',
      borderStyle: '2px solid #e0e7ff',
      shadow: '0 12px 28px rgba(79, 70, 229, 0.12)',
      captionAlign: 'left',
    },
    pageGeometry: {
      defaultAlignment: 'left',
      headerStyle: 'uppercase-caps',
      ornament: '⚡',
    },
  },

  LUXURY: {
    id: 'LUXURY',
    name: 'Luxo',
    tagline: 'Sofisticação atemporal em obsidiana, marfim e dourado champanhe',
    bestFor: 'Alta gastronomia, moda, consultoria high-ticket, arquitetura e estilo de vida',
    defaultCoverLayout: 'LUXURY_MONOGRAM',
    typography: {
      headingFont: '"Cormorant Garamond", "Playfair Display", Georgia, serif',
      bodyFont: '"Lora", Georgia, serif',
      accentFont: '"Inter", sans-serif',
      pdfHeadingFamily: 'Times-Bold',
      pdfBodyFamily: 'Times-Roman',
      headingWeight: 700,
      headingTracking: '0.02em',
      headingTransform: 'none',
      dropCapEnabled: true,
    },
    palette: {
      pageBg: '#fffdf9',
      surfaceBg: '#faf5eb',
      textPrimary: '#1c1917',
      textMuted: '#57534e',
      primary: '#92400e',
      accent: '#b45309',
      border: '#e7dcc8',
      coverBg: '#0c0a09',
      coverText: '#f5e6c8',
      calloutBg: '#faf5eb',
      tableHeaderBg: '#1c1917',
      tableHeaderText: '#f5e6c8',
    },
    chapterOpener: {
      style: 'classic-centered',
      badgePrefix: 'PARTE',
    },
    imageTreatment: {
      borderRadius: '4px',
      borderStyle: '1px solid #d6c3a3',
      shadow: '0 14px 30px rgba(28, 25, 23, 0.10)',
      captionAlign: 'center',
    },
    pageGeometry: {
      defaultAlignment: 'justify',
      headerStyle: 'minimal',
      ornament: '❖',
    },
  },

  CREATIVE: {
    id: 'CREATIVE',
    name: 'Criativo',
    tagline: 'Expressivo, vibrante e memorável para marcas autorais',
    bestFor: 'Design, conteúdo criativo, redes sociais, fotografia e branding',
    defaultCoverLayout: 'MAGAZINE_FRAME',
    typography: {
      headingFont: '"Space Grotesk", "Plus Jakarta Sans", system-ui, sans-serif',
      bodyFont: '"Inter", system-ui, sans-serif',
      accentFont: '"Space Grotesk", sans-serif',
      pdfHeadingFamily: 'Helvetica-Bold',
      pdfBodyFamily: 'Helvetica',
      headingWeight: 800,
      headingTracking: '-0.03em',
      headingTransform: 'none',
      dropCapEnabled: false,
    },
    palette: {
      pageBg: '#ffffff',
      surfaceBg: '#fdf2f8',
      textPrimary: '#18181b',
      textMuted: '#52525b',
      primary: '#be185d',
      accent: '#7c3aed',
      border: '#fbcfe8',
      coverBg: '#4c1d95',
      coverText: '#fdf4ff',
      calloutBg: '#fdf2f8',
      tableHeaderBg: '#7c3aed',
      tableHeaderText: '#ffffff',
    },
    chapterOpener: {
      style: 'magazine-hero',
      badgePrefix: 'CAPÍTULO',
    },
    imageTreatment: {
      borderRadius: '18px',
      borderStyle: '2px solid #f5d0fe',
      shadow: '0 12px 26px rgba(124, 58, 237, 0.12)',
      captionAlign: 'left',
    },
    pageGeometry: {
      defaultAlignment: 'left',
      headerStyle: 'minimal',
      ornament: '✶',
    },
  },

  MAGAZINE: {
    id: 'MAGAZINE',
    name: 'Magazine',
    tagline: 'Estética de revista internacional com aberturas de forte impacto visual',
    bestFor: 'Livros ilustrados, gastronomia, viagens, cultura e portfólios',
    defaultCoverLayout: 'MAGAZINE_FRAME',
    typography: {
      headingFont: '"Playfair Display", Georgia, serif',
      bodyFont: '"Inter", system-ui, sans-serif',
      accentFont: '"Inter", sans-serif',
      pdfHeadingFamily: 'Times-Bold',
      pdfBodyFamily: 'Helvetica',
      headingWeight: 900,
      headingTracking: '-0.02em',
      headingTransform: 'uppercase',
      dropCapEnabled: true,
    },
    palette: {
      pageBg: '#ffffff',
      surfaceBg: '#f8fafc',
      textPrimary: '#0f172a',
      textMuted: '#475569',
      primary: '#be123c',
      accent: '#0f172a',
      border: '#e2e8f0',
      coverBg: '#881337',
      coverText: '#ffffff',
      calloutBg: '#fff1f2',
      tableHeaderBg: '#0f172a',
      tableHeaderText: '#ffffff',
    },
    chapterOpener: {
      style: 'magazine-hero',
      badgePrefix: 'REPORTAGEM',
    },
    imageTreatment: {
      borderRadius: '0px',
      borderStyle: 'none',
      shadow: '0 14px 32px rgba(15, 23, 42, 0.12)',
      captionAlign: 'left',
    },
    pageGeometry: {
      defaultAlignment: 'left',
      headerStyle: 'uppercase-caps',
      ornament: '■',
    },
  },

  TRADITIONAL_BOOK: {
    id: 'TRADITIONAL_BOOK',
    name: 'Livro Tradicional',
    tagline: 'Tipografia literária de editora clássica para leitura prolongada',
    bestFor: 'Livros de não-ficção, biografias, desenvolvimento pessoal e literatura',
    defaultCoverLayout: 'MINIMAL_TYPOGRAPHIC',
    typography: {
      headingFont: '"EB Garamond", Georgia, "Times New Roman", serif',
      bodyFont: '"EB Garamond", Georgia, "Times New Roman", serif',
      accentFont: 'Georgia, serif',
      pdfHeadingFamily: 'Times-Bold',
      pdfBodyFamily: 'Times-Roman',
      headingWeight: 700,
      headingTracking: '0.01em',
      headingTransform: 'none',
      dropCapEnabled: true,
    },
    palette: {
      pageBg: '#fcfbf7',
      surfaceBg: '#f5f2e9',
      textPrimary: '#1f1d1a',
      textMuted: '#5c574f',
      primary: '#292524',
      accent: '#78350f',
      border: '#e4dfd3',
      coverBg: '#292524',
      coverText: '#faf7f0',
      calloutBg: '#f5f2e9',
      tableHeaderBg: '#292524',
      tableHeaderText: '#faf7f0',
    },
    chapterOpener: {
      style: 'classic-centered',
      badgePrefix: 'CAPÍTULO',
    },
    imageTreatment: {
      borderRadius: '4px',
      borderStyle: '1px solid #d6cfc2',
      shadow: 'none',
      captionAlign: 'center',
    },
    pageGeometry: {
      defaultAlignment: 'justify',
      headerStyle: 'minimal',
      ornament: '❦',
    },
  },
};

export const EDITORIAL_THEME_LIST: EditorialThemeSpec[] = Object.values(EDITORIAL_THEMES);

export function getEditorialTheme(themeId?: EditorialThemeId | string | null): EditorialThemeSpec {
  if (themeId && themeId in EDITORIAL_THEMES) {
    return EDITORIAL_THEMES[themeId as EditorialThemeId];
  }
  return EDITORIAL_THEMES.MODERN_EDITORIAL;
}
