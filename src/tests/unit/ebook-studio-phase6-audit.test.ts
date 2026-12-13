import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import {
  createBlankEditorialDocument,
  nextEditorialId,
} from '@/modules/ebook-studio/adapter';
import { createEditorialBlock } from '@/modules/ebook-studio/block-operations';
import { composeEditorialVisualsForDocument } from '@/modules/ebook-studio/visual-composer';
import { exportEditorialToPdf } from '@/modules/ebook-studio/pdf-exporter';
import {
  exportEditorialToDocx,
  exportEditorialToEpub,
} from '@/modules/ebook-studio/epub-docx-exporter';
import { importUploadedDocumentBuffer } from '@/modules/ebook-studio/document-importer';
import {
  EditorialDocumentV2Schema,
  type EditorialDocumentV2,
  type EditorialThemeId,
  type PageSize,
} from '@/modules/ebook-studio/types';

// Minimal valid 1x1 orange PNG data URL for real binary image embedding verification in PDF
const SAMPLE_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function buildParagraphText(topic: string, chapterNum: number, paraNum: number): string {
  return (
    `No Capítulo ${chapterNum} (secção prática ${paraNum}), analisamos em profundidade como aplicar ${topic} ` +
    `com clareza metodológica, métricas objetivas e foco em resultados sustentáveis. Uma publicação editorial ` +
    `profissional combina narrativa fluida, exemplos reais do mercado lusófono e estruturas visuais que ` +
    `facilitam a consulta rápida. Ao seguir este roteiro passo a passo, o leitor evita os erros mais frequentes, ` +
    `economiza tempo de execução e constrói um sistema replicável de alto impacto para o seu projeto ou empresa.`
  );
}

function buildReferenceBook(params: {
  title: string;
  subtitle: string;
  themeId: EditorialThemeId;
  pageSize: PageSize;
  chaptersCount: number;
  paragraphsPerChapter: number;
  includeImages?: boolean;
  includeCharts?: boolean;
}): EditorialDocumentV2 {
  const doc = createBlankEditorialDocument({
    title: params.title,
    subtitle: params.subtitle,
    authorName: 'Equipa Editorial HOT-M',
    themeId: params.themeId,
    creationMode: 'AI',
  });

  doc.layout.pageSize = params.pageSize;
  doc.cover.imageUrl = params.includeImages ? SAMPLE_PNG_DATA_URL : undefined;

  // Replace single starter chapter with rich chapters
  const frontMatter = doc.sections.filter((s) =>
    ['TITLE_PAGE', 'COPYRIGHT', 'INTRODUCTION'].includes(s.type)
  );
  const backMatter = doc.sections.filter((s) =>
    ['CONCLUSION', 'ABOUT_AUTHOR'].includes(s.type)
  );

  const generatedChapters = Array.from({ length: params.chaptersCount }, (_, idx) => {
    const chNum = idx + 1;
    const blocks = [];

    if (params.includeImages) {
      blocks.push({
        id: nextEditorialId('img'),
        type: 'image' as const,
        url: SAMPLE_PNG_DATA_URL,
        caption: `Figura ${chNum}.1 — Ilustração editorial do Capítulo ${chNum}`,
        alt: `Capítulo ${chNum}`,
        layout: 'centered' as const,
      });
    }

    blocks.push({
      id: nextEditorialId('h2'),
      type: 'heading' as const,
      level: 2 as const,
      text: `${chNum}.1 Fundamentos e Contexto Aplicado`,
    });

    for (let p = 1; p <= params.paragraphsPerChapter; p++) {
      blocks.push({
        id: nextEditorialId('p'),
        type: 'paragraph' as const,
        text: buildParagraphText(params.title, chNum, p),
      });
    }

    blocks.push(createEditorialBlock('callout', params.title));
    blocks.push(createEditorialBlock('table', params.title));

    if (params.includeCharts && chNum % 2 === 1) {
      blocks.push(createEditorialBlock('chart', `Indicadores Cap. ${chNum}`));
    }
    if (chNum % 3 === 0) {
      blocks.push(createEditorialBlock('diagram', `Fluxo Cap. ${chNum}`));
    }
    if (chNum % 2 === 0) {
      blocks.push(createEditorialBlock('exercise', params.title));
    } else {
      blocks.push(createEditorialBlock('case_study', params.title));
    }

    return {
      id: nextEditorialId('sec'),
      type: 'CHAPTER' as const,
      number: chNum,
      title: `Capítulo ${chNum} — Estratégia Aplicada Parte ${chNum}`,
      enabled: true,
      startOnNewPage: true,
      keyTakeaways: [
        `Objetivo principal do Capítulo ${chNum} validado`,
        `Plano prático aplicável em 24 horas`,
      ],
      blocks,
    };
  });

  doc.sections = [...frontMatter, ...generatedChapters, ...backMatter];
  return composeEditorialVisualsForDocument(doc).document;
}

async function auditExportedPdfPages(bytes: Uint8Array, expectedMinPages: number) {
  const loaded = await PDFDocument.load(bytes);
  const pages = loaded.getPages();
  expect(pages.length).toBeGreaterThanOrEqual(expectedMinPages);

  // Page-by-page verification: every single page has valid dimensions and non-empty content stream
  for (let i = 0; i < pages.length; i++) {
    const page = pages[i]!;
    const { width, height } = page.getSize();
    expect(width).toBeGreaterThan(350);
    expect(height).toBeGreaterThan(500);
    const contents = page.node.Contents();
    expect(contents).toBeTruthy();
  }

  return pages.length;
}

describe('E-book Editorial Studio — Phase 6 Full Audit (20p Educational, 30p Corporate, 40p Illustrated)', () => {
  it('Book 1: Generates, exports and audits page-by-page a >= 20-page Educational eBook (PDF + EPUB + DOCX)', async () => {
    const eduBook = buildReferenceBook({
      title: 'Curso Completo de Literacia Financeira para Jovens',
      subtitle: 'Apostila educativa passo a passo com exercícios práticos',
      themeId: 'EDUCATIONAL',
      pageSize: 'A4',
      chaptersCount: 9,
      paragraphsPerChapter: 5,
      includeCharts: true,
    });

    expect(EditorialDocumentV2Schema.safeParse(eduBook).success).toBe(true);

    const pdf = await exportEditorialToPdf(eduBook, { embedRemoteImages: false });
    const auditedPages = await auditExportedPdfPages(pdf.bytes, 20);
    expect(auditedPages).toBeGreaterThanOrEqual(20);
    expect(pdf.tocEntries.length).toBe(eduBook.sections.filter((s) => s.enabled).length);
    for (let i = 1; i < pdf.tocEntries.length; i++) {
      expect(pdf.tocEntries[i]!.page).toBeGreaterThanOrEqual(pdf.tocEntries[i - 1]!.page);
    }

    const epub = await exportEditorialToEpub(eduBook);
    const epubZip = await JSZip.loadAsync(epub);
    expect(epubZip.file('OEBPS/nav.xhtml')).toBeTruthy();

    const docx = await exportEditorialToDocx(eduBook);
    const reimported = await importUploadedDocumentBuffer({
      filename: 'educativo_20p.docx',
      buffer: docx,
    });
    expect(reimported.detectedFormat).toBe('DOCX');
    expect(reimported.document.title).toContain('Literacia Financeira');
  });

  it('Book 2: Generates, exports and audits page-by-page a >= 30-page Corporate eBook (PDF + EPUB + DOCX)', async () => {
    const corpBook = buildReferenceBook({
      title: 'Playbook Executivo de Gestão e Escala B2B em Angola',
      subtitle: 'Governança, métricas financeiras em Kwanza e crescimento previsível',
      themeId: 'CORPORATE',
      pageSize: 'A4',
      chaptersCount: 14,
      paragraphsPerChapter: 6,
      includeCharts: true,
    });

    const pdf = await exportEditorialToPdf(corpBook, { embedRemoteImages: false });
    const auditedPages = await auditExportedPdfPages(pdf.bytes, 30);
    expect(auditedPages).toBeGreaterThanOrEqual(30);

    // Persistence & recovery verification: JSON round-trip yields identical page count
    const recovered = EditorialDocumentV2Schema.parse(JSON.parse(JSON.stringify(corpBook)));
    const recoveredPdf = await exportEditorialToPdf(recovered, { embedRemoteImages: false });
    expect(recoveredPdf.pageCount).toBe(pdf.pageCount);
  });

  it('Book 3: Generates, exports and audits page-by-page a >= 40-page Illustrated eBook (6x9 Book with embedded images)', async () => {
    const illusBook = buildReferenceBook({
      title: 'Atlas Ilustrado da Gastronomia e Cultura Lusófona',
      subtitle: 'Edição especial ilustrada em formato livro 6x9 polegadas',
      themeId: 'MAGAZINE',
      pageSize: 'BOOK_6X9',
      chaptersCount: 14,
      paragraphsPerChapter: 5,
      includeImages: true,
      includeCharts: true,
    });

    const pdf = await exportEditorialToPdf(illusBook, { embedRemoteImages: true });
    const auditedPages = await auditExportedPdfPages(pdf.bytes, 40);
    expect(auditedPages).toBeGreaterThanOrEqual(40);
    expect(pdf.tocEntries.length).toBe(illusBook.sections.filter((s) => s.enabled).length);
  });
});
