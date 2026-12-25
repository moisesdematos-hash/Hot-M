import { getEditorialTheme } from './themes';
import {
  buildAboutAuthorBlocks,
  buildCopyrightBlocks,
  buildTitlePageBlocks,
} from './front-matter';
import {
  markdownToEditorialBlocks,
  nextEditorialId,
} from './adapter';
import {
  countDocumentWords,
  type EditorialDocumentV2,
  type EditorialSection,
  type EditorialSectionType,
  type EditorialThemeId,
} from './types';

export const OPTIONAL_SECTION_PRESETS: Array<{
  type: EditorialSectionType;
  label: string;
  description: string;
  defaultTitle: string;
  defaultParagraph: string;
}> = [
  {
    type: 'TITLE_PAGE',
    label: 'Página de Rosto',
    description: 'Folha de título formal com subtítulo e autoria',
    defaultTitle: 'Página de Rosto',
    defaultParagraph: 'Edição Digital Oficial — Todos os direitos reservados.',
  },
  {
    type: 'COPYRIGHT',
    label: 'Direitos Autorais',
    description: 'Ficha técnica, licença e aviso legal de direitos de autor',
    defaultTitle: 'Direitos Autorais',
    defaultParagraph: `© ${new Date().getFullYear()} Todos os direitos reservados. A reprodução total ou parcial sem autorização escrita é proibida.`,
  },
  {
    type: 'DEDICATION',
    label: 'Dedicatória',
    description: 'Mensagem pessoal curta de abertura da obra',
    defaultTitle: 'Dedicatória',
    defaultParagraph: 'Dedico esta obra a todos os leitores comprometidos com a sua evolução prática.',
  },
  {
    type: 'PREFACE',
    label: 'Prefácio',
    description: 'Contexto editorial ou apresentação por convidado/autor',
    defaultTitle: 'Prefácio',
    defaultParagraph: 'Escreva aqui a origem desta obra e por que ela é relevante neste momento.',
  },
  {
    type: 'INTRODUCTION',
    label: 'Introdução',
    description: 'Promessa central, método e mapa de leitura',
    defaultTitle: 'Introdução',
    defaultParagraph: 'Apresente o problema central, a transformação prometida e como aplicar cada capítulo.',
  },
  {
    type: 'CHAPTER',
    label: 'Capítulo',
    description: 'Capítulo principal estruturado com blocos visuais',
    defaultTitle: 'Novo Capítulo',
    defaultParagraph: 'Desenvolva aqui a ideia central deste capítulo com exemplos concretos.',
  },
  {
    type: 'CASE_STUDY',
    label: 'Estudo de Caso',
    description: 'Análise real com contexto, estratégia e resultados',
    defaultTitle: 'Estudo de Caso Aplicado',
    defaultParagraph: 'Descreva o cenário inicial, as decisões tomadas e os resultados mensuráveis.',
  },
  {
    type: 'EXERCISE',
    label: 'Exercícios Práticos',
    description: 'Caderno de aplicação guiada para o leitor',
    defaultTitle: 'Caderno de Exercícios',
    defaultParagraph: 'Complete os passos abaixo para transformar a teoria em resultado concreto.',
  },
  {
    type: 'CONCLUSION',
    label: 'Conclusão',
    description: 'Síntese final e plano de ação de 7 dias',
    defaultTitle: 'Conclusão & Próximos Passos',
    defaultParagraph: 'Reúna os aprendizados-chave e defina o próximo passo imediato do leitor.',
  },
  {
    type: 'REFERENCES',
    label: 'Referências Bibliográficas',
    description: 'Fontes, estudos e leituras recomendadas',
    defaultTitle: 'Referências Bibliográficas',
    defaultParagraph: 'Liste livros, artigos, relatórios e fontes citadas ao longo da obra.',
  },
  {
    type: 'ABOUT_AUTHOR',
    label: 'Sobre o Autor',
    description: 'Biografia, credenciais e canais oficiais',
    defaultTitle: 'Sobre o Autor',
    defaultParagraph: 'Apresente a trajetória, experiência prática e contactos oficiais do autor.',
  },
];

export function renumberChapters(sections: EditorialSection[]): EditorialSection[] {
  let chapterNum = 0;
  return sections.map((sec) => {
    if (sec.type === 'CHAPTER') {
      chapterNum += 1;
      return { ...sec, number: chapterNum };
    }
    return sec;
  });
}

export function applyThemeToDocument(
  doc: EditorialDocumentV2,
  themeId: EditorialThemeId
): EditorialDocumentV2 {
  const theme = getEditorialTheme(themeId);
  return {
    ...doc,
    themeId,
    cover: {
      ...doc.cover,
      layout:
        doc.cover.imageUrl && theme.defaultCoverLayout === 'MINIMAL_TYPOGRAPHIC'
          ? 'EDITORIAL_SPLIT'
          : theme.defaultCoverLayout,
      backgroundColor: undefined,
      accentColor: undefined,
      textColor: undefined,
    },
    layout: {
      ...doc.layout,
      textAlign: theme.pageGeometry.defaultAlignment,
      customPrimaryColor: undefined,
      customAccentColor: undefined,
      customHeadingFont: undefined,
      customBodyFont: undefined,
    },
    updatedAt: new Date().toISOString(),
  };
}

export function reorderSections(
  doc: EditorialDocumentV2,
  fromIndex: number,
  toIndex: number
): EditorialDocumentV2 {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= doc.sections.length ||
    toIndex >= doc.sections.length ||
    fromIndex === toIndex
  ) {
    return doc;
  }
  const next = [...doc.sections];
  const [moved] = next.splice(fromIndex, 1);
  if (!moved) return doc;
  next.splice(toIndex, 0, moved);
  return {
    ...doc,
    sections: renumberChapters(next),
    updatedAt: new Date().toISOString(),
  };
}

export function duplicateSection(
  doc: EditorialDocumentV2,
  sectionId: string
): EditorialDocumentV2 {
  const idx = doc.sections.findIndex((s) => s.id === sectionId);
  if (idx === -1) return doc;
  const original = doc.sections[idx]!;
  const copy: EditorialSection = {
    ...original,
    id: nextEditorialId('sec'),
    title: `${original.title} (Cópia)`,
    blocks: original.blocks.map((b) => ({ ...b, id: nextEditorialId(b.type.slice(0, 3)) })),
    keyTakeaways: [...original.keyTakeaways],
  };
  const next = [...doc.sections];
  next.splice(idx + 1, 0, copy);
  return {
    ...doc,
    sections: renumberChapters(next),
    updatedAt: new Date().toISOString(),
  };
}

export function deleteSection(
  doc: EditorialDocumentV2,
  sectionId: string
): EditorialDocumentV2 {
  const next = doc.sections.filter((s) => s.id !== sectionId);
  return {
    ...doc,
    sections: renumberChapters(next),
    updatedAt: new Date().toISOString(),
  };
}

export function addSection(
  doc: EditorialDocumentV2,
  type: EditorialSectionType,
  customTitle?: string
): EditorialDocumentV2 {
  const preset = OPTIONAL_SECTION_PRESETS.find((p) => p.type === type);
  const nextChapterCount = doc.sections.filter((s) => s.type === 'CHAPTER').length + 1;
  const title =
    customTitle?.trim() ||
    (type === 'CHAPTER' ? `Capítulo ${nextChapterCount} — Novo Tema` : preset?.defaultTitle || 'Nova Secção');

  const fmCtx = {
    title: doc.title,
    subtitle: doc.subtitle,
    topic: doc.topic,
    authorName: doc.authorName,
    authorBio: doc.authorBio,
    publisherLabel: doc.cover.publisherLabel,
  };

  const blocks =
    type === 'TITLE_PAGE'
      ? buildTitlePageBlocks(fmCtx)
      : type === 'COPYRIGHT'
      ? buildCopyrightBlocks(fmCtx)
      : type === 'ABOUT_AUTHOR'
      ? buildAboutAuthorBlocks(fmCtx)
      : [
          {
            id: nextEditorialId('p'),
            type: 'paragraph' as const,
            text: preset?.defaultParagraph || 'Escreva aqui o conteúdo desta secção.',
          },
        ];

  const newSection: EditorialSection = {
    id: nextEditorialId('sec'),
    type,
    number: type === 'CHAPTER' ? nextChapterCount : undefined,
    title,
    enabled: true,
    startOnNewPage: true,
    keyTakeaways: [],
    blocks,
  };

  return {
    ...doc,
    sections: renumberChapters([...doc.sections, newSection]),
    updatedAt: new Date().toISOString(),
  };
}

export function toggleSectionEnabled(
  doc: EditorialDocumentV2,
  sectionId: string
): EditorialDocumentV2 {
  return {
    ...doc,
    sections: doc.sections.map((s) =>
      s.id === sectionId ? { ...s, enabled: !s.enabled } : s
    ),
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Estimates real printed/exported page count considering cover, TOC,
 * page breaks, word density (~310 words/page), images, charts, and tables.
 */
export function estimatePageCount(doc: EditorialDocumentV2): number {
  let pages = 2; // Cover + TOC
  const activeSections = doc.sections.filter((s) => s.enabled);

  for (const sec of activeSections) {
    let secUnits = 0.25; // chapter opener header
    for (const block of sec.blocks) {
      if (block.type === 'page_break') {
        secUnits = Math.ceil(secUnits) + 0.1;
      } else if (block.type === 'image' || block.type === 'chart' || block.type === 'diagram') {
        secUnits += 0.35;
      } else if (block.type === 'table') {
        secUnits += 0.2 + block.rows.length * 0.04;
      } else {
        const textLen =
          block.type === 'heading' || block.type === 'paragraph'
            ? block.text.split(/\s+/).filter(Boolean).length
            : block.type === 'list'
            ? block.items.join(' ').split(/\s+/).filter(Boolean).length
            : 40;
        secUnits += textLen / 310;
      }
    }
    pages += Math.max(1, Math.ceil(secUnits));
  }

  if (doc.quiz.length > 0) pages += 1;
  if (doc.glossary.length > 0) pages += 1;
  return pages;
}

/**
 * Imports Markdown or plain text into a fully structured EditorialDocumentV2,
 * detecting chapter headings (# / ## / "Capítulo X") and preserving all content.
 */
export function importPlainTextToEditorialV2(params: {
  filename: string;
  text: string;
  authorName?: string;
  themeId?: EditorialThemeId;
}): EditorialDocumentV2 {
  const cleanText = params.text.replace(/\r\n/g, '\n').trim();
  const baseTitle = params.filename
    .replace(/\.(md|markdown|txt|docx|pdf)$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim() || 'Documento Importado';

  const themeId = params.themeId || 'MODERN_EDITORIAL';
  const theme = getEditorialTheme(themeId);
  const authorName = params.authorName?.trim() || 'HOT-M Academy';

  const lines = cleanText.split('\n');
  let detectedTitle = baseTitle;
  const rawSections: Array<{ title: string; lines: string[] }> = [];
  let current: { title: string; lines: string[] } | null = null;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (/^#\s+/.test(trimmed) && rawSections.length === 0 && !current) {
      detectedTitle = trimmed.replace(/^#\s+/, '').trim() || baseTitle;
      continue;
    }

    const isChapterHeading =
      /^##\s+/.test(trimmed) ||
      /^#\s+/.test(trimmed) ||
      /^(cap[íi]tulo|m[óo]dulo|parte|sec[çc][ãa]o)\s+\d+/i.test(trimmed);

    if (isChapterHeading) {
      if (current && current.lines.join('\n').trim()) {
        rawSections.push(current);
      }
      current = {
        title: trimmed.replace(/^#+\s*/, '').trim(),
        lines: [],
      };
    } else {
      if (!current) {
        current = { title: 'Introdução', lines: [] };
      }
      current.lines.push(rawLine);
    }
  }

  if (current && current.lines.join('\n').trim()) {
    rawSections.push(current);
  }

  // If no headings were found in a long plain text, split cleanly into logical chapters (~650 words each)
  const sections: EditorialSection[] = [];
  if (rawSections.length <= 1 && cleanText.split(/\s+/).length > 700) {
    const paragraphs = cleanText.split(/\n\s*\n/).filter((p) => p.trim());
    let bucket: string[] = [];
    let bucketWords = 0;
    let chNum = 1;
    for (const para of paragraphs) {
      const w = para.split(/\s+/).filter(Boolean).length;
      if (bucketWords > 0 && bucketWords + w > 650) {
        sections.push({
          id: nextEditorialId('sec'),
          type: 'CHAPTER',
          number: chNum,
          title: `Capítulo ${chNum}`,
          enabled: true,
          startOnNewPage: true,
          keyTakeaways: [],
          blocks: markdownToEditorialBlocks(bucket.join('\n\n')),
        });
        chNum += 1;
        bucket = [];
        bucketWords = 0;
      }
      bucket.push(para);
      bucketWords += w;
    }
    if (bucket.length > 0) {
      sections.push({
        id: nextEditorialId('sec'),
        type: 'CHAPTER',
        number: chNum,
        title: `Capítulo ${chNum}`,
        enabled: true,
        startOnNewPage: true,
        keyTakeaways: [],
        blocks: markdownToEditorialBlocks(bucket.join('\n\n')),
      });
    }
  } else {
    let chNum = 0;
    for (const raw of rawSections) {
      const isIntro = /^introdu[çc][ãa]o$/i.test(raw.title);
      const isConclusion = /^conclus[ãa]o/i.test(raw.title);
      if (!isIntro && !isConclusion) chNum += 1;
      sections.push({
        id: nextEditorialId('sec'),
        type: isIntro ? 'INTRODUCTION' : isConclusion ? 'CONCLUSION' : 'CHAPTER',
        number: !isIntro && !isConclusion ? chNum : undefined,
        title: raw.title,
        enabled: true,
        startOnNewPage: true,
        keyTakeaways: [],
        blocks: markdownToEditorialBlocks(raw.lines.join('\n')),
      });
    }
  }

  const doc: EditorialDocumentV2 = {
    schemaVersion: 2,
    creationMode: 'IMPORT',
    title: detectedTitle,
    subtitle: `Edição estruturada a partir de ${params.filename}`,
    topic: detectedTitle,
    objective: '',
    targetAudience: '',
    authorName,
    authorBio: '',
    language: 'pt-AO',
    tone: 'Editorial Profissional',
    themeId,
    cover: {
      layout: theme.defaultCoverLayout,
      badgeText: 'EDIÇÃO EDITORIAL',
      title: detectedTitle,
      subtitle: `Edição estruturada a partir de ${params.filename}`,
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
      headerText: detectedTitle,
      showFooter: true,
      footerText: authorName,
      showPageNumbers: true,
      pageNumberPosition: 'bottom-right',
    },
    sections: renumberChapters(sections),
    quiz: [],
    glossary: [],
    snapshots: [
      {
        id: nextEditorialId('snap'),
        createdAt: new Date().toISOString(),
        label: `Importado de ${params.filename}`,
        wordCount: 0,
        sectionCount: sections.length,
      },
    ],
    updatedAt: new Date().toISOString(),
  };

  if (doc.snapshots[0]) {
    doc.snapshots[0].wordCount = countDocumentWords(doc);
  }
  return doc;
}
