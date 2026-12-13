import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import { createBlankEditorialDocument } from '@/modules/ebook-studio/adapter';
import { createEditorialBlock } from '@/modules/ebook-studio/block-operations';
import { exportEditorialToPdf } from '@/modules/ebook-studio/pdf-exporter';
import {
  exportEditorialToDocx,
  exportEditorialToEpub,
} from '@/modules/ebook-studio/epub-docx-exporter';

function buildRichSampleDoc() {
  const doc = createBlankEditorialDocument({
    title: 'Manual de Publicação Digital Profissional em Angola',
    subtitle: 'Estratégia, design editorial e faturação em Kwanza',
    authorName: 'Moisés Figueiredo',
    themeId: 'CORPORATE',
  });

  const ch = doc.sections.find((s) => s.type === 'CHAPTER')!;
  ch.blocks.push(
    createEditorialBlock('quote'),
    createEditorialBlock('table'),
    createEditorialBlock('chart', 'Conversão Comercial'),
    createEditorialBlock('diagram', 'Funil Editorial'),
    createEditorialBlock('case_study'),
    createEditorialBlock('exercise')
  );
  return doc;
}

describe('E-book Editorial Studio — Phase 5 Native PDF, EPUB 3 & DOCX Exporters', () => {
  it('exports a valid native vector PDF with cover, real TOC page numbers, tables, charts and diagrams', async () => {
    const doc = buildRichSampleDoc();
    const result = await exportEditorialToPdf(doc, { embedRemoteImages: false });

    expect(result.bytes.length).toBeGreaterThan(2000);
    const header = Buffer.from(result.bytes.slice(0, 5)).toString('ascii');
    expect(header).toBe('%PDF-');

    const loaded = await PDFDocument.load(result.bytes);
    expect(loaded.getPageCount()).toBe(result.pageCount);
    expect(result.pageCount).toBeGreaterThanOrEqual(8);
    expect(result.tocEntries.length).toBe(doc.sections.filter((s) => s.enabled).length);
    // Page 1 = Cover, Page 2 = TOC, first section starts at page 3
    expect(result.tocEntries[0]!.page).toBe(3);
  });

  it('exports a standards-compliant EPUB 3 archive with navigation TOC and themed CSS', async () => {
    const doc = buildRichSampleDoc();
    const epubBytes = await exportEditorialToEpub(doc);

    const zip = await JSZip.loadAsync(epubBytes);
    expect(await zip.file('mimetype')?.async('string')).toBe('application/epub+zip');
    expect(zip.file('META-INF/container.xml')).toBeTruthy();
    expect(zip.file('OEBPS/content.opf')).toBeTruthy();
    expect(zip.file('OEBPS/cover.xhtml')).toBeTruthy();
    const nav = await zip.file('OEBPS/nav.xhtml')?.async('string');
    expect(nav).toContain('Capítulo 1');
  });

  it('exports a valid Microsoft Word OpenXML (.docx) archive preserving headings and tables', async () => {
    const doc = buildRichSampleDoc();
    const docxBytes = await exportEditorialToDocx(doc);

    const zip = await JSZip.loadAsync(docxBytes);
    expect(zip.file('[Content_Types].xml')).toBeTruthy();
    expect(zip.file('word/styles.xml')).toBeTruthy();
    const xml = await zip.file('word/document.xml')?.async('string');
    expect(xml).toContain('Manual de Publicação Digital Profissional em Angola');
    expect(xml).toContain('<w:tbl>');
    expect(xml).toContain('Heading1');
  });
});
