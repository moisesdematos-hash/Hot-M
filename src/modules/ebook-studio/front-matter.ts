import type { EditorialBlock, EditorialDocumentV2, EditorialSection } from './types';

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export interface FrontMatterContext {
  title: string;
  subtitle?: string;
  topic?: string;
  authorName?: string;
  authorBio?: string;
  publisherLabel?: string;
  year?: number;
  languageLabel?: string;
  sourceNote?: string;
}

export function buildTitlePageBlocks(ctx: FrontMatterContext): EditorialBlock[] {
  const title = ctx.title.trim() || 'Obra Editorial HOT-M';
  const subtitle = (ctx.subtitle || ctx.topic || 'Guia Prático & Edição Digital Oficial').trim();
  const author = (ctx.authorName || 'HOT-M Academy').trim();
  const publisher = (ctx.publisherLabel || 'HOT-M Editorial Studio').trim();
  const year = ctx.year || new Date().getFullYear();
  const lang = ctx.languageLabel || 'Português • Angola & CPLP';

  return [
    {
      id: makeId('h2'),
      type: 'heading',
      level: 2,
      text: title,
    },
    {
      id: makeId('q'),
      type: 'quote',
      text: subtitle,
      attribution: author,
    },
    {
      id: makeId('div'),
      type: 'divider',
      style: 'ornament',
    },
    {
      id: makeId('tbl'),
      type: 'table',
      caption: 'Folha de Rosto — Identificação da Obra',
      headers: ['Elemento', 'Informação Oficial'],
      rows: [
        ['Título da Obra', title],
        ['Autoria', author],
        ['Edição', `1.ª Edição Digital (${year})`],
        ['Editora / Plataforma', publisher],
        ['Idioma & Região', lang],
      ],
    },
    {
      id: makeId('call'),
      type: 'callout',
      tone: 'insight',
      title: 'Apresentação da Edição',
      text: `Esta edição digital de "${title}" foi concebida para oferecer clareza estrutural, aplicação prática imediata e referência contínua ao leitor.`,
    },
  ];
}

export function buildCopyrightBlocks(ctx: FrontMatterContext): EditorialBlock[] {
  const title = ctx.title.trim() || 'Obra Editorial HOT-M';
  const author = (ctx.authorName || 'HOT-M Academy').trim();
  const publisher = (ctx.publisherLabel || 'HOT-M Editorial Studio').trim();
  const year = ctx.year || new Date().getFullYear();

  const blocks: EditorialBlock[] = [
    {
      id: makeId('h2'),
      type: 'heading',
      level: 2,
      text: `© ${year} ${author} — Todos os Direitos Reservados`,
    },
    {
      id: makeId('p'),
      type: 'paragraph',
      text: `Nenhuma parte desta publicação ("${title}") pode ser reproduzida, distribuída, copiada, revendida ou transmitida por qualquer forma ou meio — eletrónico, mecânico, fotocópia, gravação ou armazenamento em sistemas digitais — sem a autorização prévia e por escrito do autor ou da plataforma HOT-M, salvo breves citações para fins de resenha crítica com devida atribuição.`,
    },
    {
      id: makeId('tbl'),
      type: 'table',
      caption: 'Ficha Técnica & Direitos de Autor',
      headers: ['Campo', 'Detalhes'],
      rows: [
        ['Obra', title],
        ['Detentor dos Direitos', author],
        ['Ano de Publicação', String(year)],
        ['Publicação Digital', publisher],
        ['Licença de Leitura', 'Uso pessoal e intransferível do comprador autorizado na HOT-M'],
      ],
    },
    {
      id: makeId('call'),
      type: 'callout',
      tone: 'warning',
      title: 'Aviso Legal & Isenção de Responsabilidade',
      text: 'As informações, estratégias e exemplos presentes neste e-book têm finalidade educativa e informativa. Embora todos os esforços tenham sido feitos para garantir a precisão e atualidade do conteúdo, os resultados individuais dependem da aplicação prática e do contexto de cada leitor.',
    },
  ];

  if (ctx.sourceNote?.trim()) {
    blocks.push({
      id: makeId('p'),
      type: 'paragraph',
      text: ctx.sourceNote.trim(),
    });
  }

  return blocks;
}

export function buildAboutAuthorBlocks(ctx: FrontMatterContext): EditorialBlock[] {
  const title = ctx.title.trim() || 'esta obra';
  const topic = (ctx.topic || title).trim();
  const author = (ctx.authorName || 'HOT-M Academy').trim();
  const customBio = (ctx.authorBio || '').trim();

  return [
    {
      id: makeId('h2'),
      type: 'heading',
      level: 2,
      text: `Sobre ${author}`,
    },
    {
      id: makeId('p'),
      type: 'paragraph',
      text:
        customBio ||
        `${author} é especialista, educador e produtor digital na plataforma HOT-M, dedicado a transformar conhecimento prático em metodologias claras e acessíveis para leitores, empreendedores e profissionais em Angola e na comunidade lusófona.`,
    },
    {
      id: makeId('p'),
      type: 'paragraph',
      text: `Com foco direto em resultados reais, reuniu em "${title}" os princípios, ferramentas e passos essenciais sobre ${topic}, estruturados de forma direta para que qualquer leitor possa aplicar imediatamente no seu dia a dia.`,
    },
    {
      id: makeId('list'),
      type: 'list',
      ordered: false,
      items: [
        `Autoria & Curadoria: ${author}`,
        'Catálogo Oficial de E-books, Cursos e Mentorias: Plataforma HOT-M (hot-m.vercel.app)',
        'Acompanhamento & Atualizações: Aceda à sua Área de Membros HOT-M para novas edições e materiais complementares.',
      ],
    },
  ];
}

export function buildTitlePageSection(ctx: FrontMatterContext): EditorialSection {
  return {
    id: makeId('sec'),
    type: 'TITLE_PAGE',
    title: 'Página de Rosto',
    enabled: true,
    startOnNewPage: true,
    keyTakeaways: [],
    blocks: buildTitlePageBlocks(ctx),
  };
}

export function buildCopyrightSection(ctx: FrontMatterContext): EditorialSection {
  return {
    id: makeId('sec'),
    type: 'COPYRIGHT',
    title: 'Direitos Autorais',
    enabled: true,
    startOnNewPage: true,
    keyTakeaways: [],
    blocks: buildCopyrightBlocks(ctx),
  };
}

export function buildAboutAuthorSection(ctx: FrontMatterContext): EditorialSection {
  return {
    id: makeId('sec'),
    type: 'ABOUT_AUTHOR',
    title: 'Sobre o Autor',
    enabled: true,
    startOnNewPage: true,
    keyTakeaways: [],
    blocks: buildAboutAuthorBlocks(ctx),
  };
}

/**
 * Ensures an existing e-book has rich, complete content for
 * Página de Rosto (TITLE_PAGE), Direitos Autorais (COPYRIGHT) and Sobre o Autor (ABOUT_AUTHOR).
 */
export function ensureEditorialFrontAndBackMatter(doc: EditorialDocumentV2): EditorialDocumentV2 {
  const ctx: FrontMatterContext = {
    title: doc.title,
    subtitle: doc.subtitle,
    topic: doc.topic,
    authorName: doc.authorName,
    authorBio: doc.authorBio,
    publisherLabel: doc.cover.publisherLabel,
  };

  let sections = doc.sections.map((sec) => {
    if (sec.type === 'TITLE_PAGE') {
      return { ...sec, enabled: true, blocks: buildTitlePageBlocks(ctx) };
    }
    if (sec.type === 'COPYRIGHT') {
      return { ...sec, enabled: true, blocks: buildCopyrightBlocks(ctx) };
    }
    if (sec.type === 'ABOUT_AUTHOR') {
      return { ...sec, enabled: true, blocks: buildAboutAuthorBlocks(ctx) };
    }
    return sec;
  });

  if (!sections.some((s) => s.type === 'COPYRIGHT')) {
    const titleIdx = sections.findIndex((s) => s.type === 'TITLE_PAGE');
    const insertAt = titleIdx >= 0 ? titleIdx + 1 : 0;
    sections = [
      ...sections.slice(0, insertAt),
      buildCopyrightSection(ctx),
      ...sections.slice(insertAt),
    ];
  }

  if (!sections.some((s) => s.type === 'TITLE_PAGE')) {
    sections = [buildTitlePageSection(ctx), ...sections];
  }

  if (!sections.some((s) => s.type === 'ABOUT_AUTHOR')) {
    sections = [...sections, buildAboutAuthorSection(ctx)];
  }

  return {
    ...doc,
    sections,
    updatedAt: new Date().toISOString(),
  };
}
