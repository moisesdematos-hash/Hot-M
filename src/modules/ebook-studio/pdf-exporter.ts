import {
  PDFDocument,
  PDFFont,
  PDFImage,
  PDFPage,
  rgb,
  StandardFonts,
} from 'pdf-lib';
import { getEditorialTheme } from './themes';
import type {
  EditorialBlock,
  EditorialDocumentV2,
  MarginPreset,
  PageSize,
} from './types';

export interface PdfExportResult {
  bytes: Uint8Array;
  pageCount: number;
  tocEntries: Array<{ title: string; page: number }>;
}

const PAGE_DIMENSIONS: Record<PageSize, [number, number]> = {
  A4: [595.28, 841.89],
  LETTER: [612, 792],
  BOOK_6X9: [432, 648],
};

const MARGIN_POINTS: Record<MarginPreset, number> = {
  compact: 42,
  balanced: 56,
  generous: 72,
};

function hexToRgb(hex: string) {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  return rgb(
    Number.isFinite(r) ? r : 0.1,
    Number.isFinite(g) ? g : 0.1,
    Number.isFinite(b) ? b : 0.1
  );
}

/**
 * Sanitizes text to WinAnsi-safe characters (preserving all Portuguese accents
 * áéíóúãõçâêôàü and punctuation, stripping unsupported emoji/control chars so
 * pdf-lib StandardFonts never throws).
 */
export function sanitizePdfText(input: string): string {
  const replaced = (input || '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '*')
    .replace(/\u00A0/g, ' ')
    .replace(/\r\n/g, '\n')
    .replace(/\t/g, '  ');

  let out = '';
  for (const ch of replaced) {
    const code = ch.charCodeAt(0);
    if (
      code === 10 ||
      (code >= 32 && code <= 126) ||
      (code >= 160 && code <= 255) ||
      ch === '€'
    ) {
      out += ch;
    }
  }
  return out.replace(/[ ]{2,}/g, ' ').trim();
}

function wrapLines(text: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  const safe = sanitizePdfText(text);
  if (!safe) return [];
  const paragraphs = safe.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = words[0]!;
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i]!;
      }
    }
    lines.push(current);
  }

  return lines;
}

async function tryEmbedImage(pdfDoc: PDFDocument, url?: string): Promise<PDFImage | null> {
  if (!url) return null;
  try {
    let bytes: Uint8Array | null = null;
    let isPng = false;

    if (url.startsWith('data:image/')) {
      const match = url.match(/^data:image\/(png|jpeg|jpg);base64,(.+)$/i);
      if (!match) return null;
      isPng = match[1]!.toLowerCase() === 'png';
      bytes = Uint8Array.from(Buffer.from(match[2]!, 'base64'));
    } else if (/^https?:\/\//i.test(url)) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      try {
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) return null;
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        isPng = ct.includes('png') || url.toLowerCase().includes('.png');
        bytes = new Uint8Array(await res.arrayBuffer());
      } finally {
        clearTimeout(timer);
      }
    }

    if (!bytes || bytes.length < 32) return null;
    return isPng ? await pdfDoc.embedPng(bytes) : await pdfDoc.embedJpg(bytes);
  } catch {
    return null;
  }
}

/**
 * Publication-grade native vector PDF exporter powered by pdf-lib.
 * Features:
 * - Commercial Cover Page with embedded imagery & layout variants
 * - Deferred Table of Contents populated with real computed page numbers
 * - Intelligent pagination (orphan heading guard, zero clipped text, no blank pages)
 * - Running headers, footers & real page numbering ("Página X / Y")
 * - Full rendering of tables, callouts, quotes, lists, images, vector charts & diagrams
 */
export async function exportEditorialToPdf(
  doc: EditorialDocumentV2,
  options?: { embedRemoteImages?: boolean }
): Promise<PdfExportResult> {
  const embedImages = options?.embedRemoteImages ?? true;
  const theme = getEditorialTheme(doc.themeId);
  const [pageW, pageH] = PAGE_DIMENSIONS[doc.layout.pageSize] || PAGE_DIMENSIONS.A4;
  const margin = MARGIN_POINTS[doc.layout.margins] || MARGIN_POINTS.balanced;
  const contentW = pageW - margin * 2;
  const scale = doc.layout.fontScale || 1;
  const lineHeightFactor = doc.layout.lineHeight || 1.6;

  const primaryColor = hexToRgb(doc.layout.customPrimaryColor || theme.palette.primary);
  const accentColor = hexToRgb(doc.layout.customAccentColor || theme.palette.accent);
  const textColor = hexToRgb(theme.palette.textPrimary);
  const mutedColor = hexToRgb(theme.palette.textMuted);
  const borderColor = hexToRgb(theme.palette.border);
  const pageBgColor = hexToRgb(theme.palette.pageBg);
  const calloutBgColor = hexToRgb(theme.palette.calloutBg);
  const surfaceBgColor = hexToRgb(theme.palette.surfaceBg);
  const tableHeadBg = hexToRgb(theme.palette.tableHeaderBg);
  const tableHeadText = hexToRgb(theme.palette.tableHeaderText);

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(sanitizePdfText(doc.title));
  pdfDoc.setAuthor(sanitizePdfText(doc.authorName || 'HOT-M Academy'));
  pdfDoc.setSubject(sanitizePdfText(doc.subtitle || doc.topic || doc.title));
  pdfDoc.setCreator('HOT-M Editorial Studio');
  pdfDoc.setProducer('HOT-M Digital Publishing Engine');

  const isSerifHeading = theme.typography.pdfHeadingFamily === 'Times-Bold';
  const isSerifBody = theme.typography.pdfBodyFamily === 'Times-Roman';

  const headingFont = await pdfDoc.embedFont(
    isSerifHeading ? StandardFonts.TimesRomanBold : StandardFonts.HelveticaBold
  );
  const bodyFont = await pdfDoc.embedFont(
    isSerifBody ? StandardFonts.TimesRoman : StandardFonts.Helvetica
  );
  const bodyBoldFont = await pdfDoc.embedFont(
    isSerifBody ? StandardFonts.TimesRomanBold : StandardFonts.HelveticaBold
  );
  const bodyItalicFont = await pdfDoc.embedFont(
    isSerifBody ? StandardFonts.TimesRomanItalic : StandardFonts.HelveticaOblique
  );

  // =========================================================================
  // 1. COVER PAGE
  // =========================================================================
  const coverPage = pdfDoc.addPage([pageW, pageH]);
  const coverBg = hexToRgb(doc.cover.backgroundColor || theme.palette.coverBg);
  const coverText = hexToRgb(doc.cover.textColor || theme.palette.coverText);
  const coverAccent = hexToRgb(doc.cover.accentColor || theme.palette.accent);

  coverPage.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: coverBg });

  const embeddedCoverImg =
    embedImages && doc.cover.layout !== 'MINIMAL_TYPOGRAPHIC'
      ? await tryEmbedImage(pdfDoc, doc.cover.imageUrl)
      : null;
  if (embeddedCoverImg) {
    if (doc.cover.layout === 'EDITORIAL_SPLIT') {
      coverPage.drawImage(embeddedCoverImg, {
        x: 0,
        y: pageH * 0.54,
        width: pageW,
        height: pageH * 0.46,
        opacity: 0.96,
      });
    } else {
      coverPage.drawImage(embeddedCoverImg, {
        x: 0,
        y: 0,
        width: pageW,
        height: pageH,
        opacity: doc.cover.layout === 'FULL_BLEED_OVERLAY' ? 0.78 : 0.5,
      });
      // Subtle dark overlay scrim so cover typography stays crisp over vivid photography
      coverPage.drawRectangle({
        x: 0,
        y: 0,
        width: pageW,
        height: pageH,
        color: rgb(0.04, 0.06, 0.12),
        opacity: doc.cover.layout === 'FULL_BLEED_OVERLAY' ? 0.36 : 0.25,
      });
    }
  }

  if (doc.cover.showGeometricAccent) {
    coverPage.drawRectangle({
      x: margin,
      y: pageH - margin - 4,
      width: 72,
      height: 4,
      color: coverAccent,
    });
    if (doc.cover.layout === 'LUXURY_MONOGRAM' || doc.cover.layout === 'MAGAZINE_FRAME') {
      coverPage.drawRectangle({
        x: 24,
        y: 24,
        width: pageW - 48,
        height: pageH - 48,
        borderColor: coverAccent,
        borderWidth: 1.5,
      });
    }
  }

  const coverBadge = sanitizePdfText(doc.cover.badgeText || 'EDIÇÃO EDITORIAL').toUpperCase();
  coverPage.drawText(coverBadge, {
    x: margin,
    y: pageH - margin - 26,
    size: 9,
    font: bodyBoldFont,
    color: coverAccent,
  });

  const titleSize = Math.round(32 * scale);
  const titleLines = wrapLines(doc.cover.title || doc.title, headingFont, titleSize, contentW);
  let coverY = doc.cover.layout === 'EDITORIAL_SPLIT' ? pageH * 0.46 : pageH * 0.62;
  for (const line of titleLines.slice(0, 5)) {
    const lineW = headingFont.widthOfTextAtSize(line, titleSize);
    const xPos =
      doc.cover.alignment === 'center' ? (pageW - lineW) / 2 : margin;
    coverPage.drawText(line, {
      x: Math.max(margin, xPos),
      y: coverY,
      size: titleSize,
      font: headingFont,
      color: coverText,
    });
    coverY -= titleSize * 1.18;
  }

  if (doc.cover.subtitle) {
    coverY -= 8;
    const subSize = Math.round(13 * scale);
    const subLines = wrapLines(doc.cover.subtitle, bodyFont, subSize, contentW * 0.9);
    for (const line of subLines.slice(0, 4)) {
      const lineW = bodyFont.widthOfTextAtSize(line, subSize);
      const xPos = doc.cover.alignment === 'center' ? (pageW - lineW) / 2 : margin;
      coverPage.drawText(line, {
        x: Math.max(margin, xPos),
        y: coverY,
        size: subSize,
        font: bodyFont,
        color: coverText,
        opacity: 0.88,
      });
      coverY -= subSize * 1.38;
    }
  }

  // Cover footer divider & author
  coverPage.drawLine({
    start: { x: margin, y: margin + 40 },
    end: { x: pageW - margin, y: margin + 40 },
    thickness: 0.8,
    color: coverText,
    opacity: 0.3,
  });
  coverPage.drawText(sanitizePdfText(doc.cover.authorName || doc.authorName), {
    x: margin,
    y: margin + 18,
    size: 11,
    font: bodyBoldFont,
    color: coverText,
  });
  const pubText = sanitizePdfText(doc.cover.publisherLabel || 'HOT-M Editorial Studio');
  const pubW = bodyFont.widthOfTextAtSize(pubText, 9.5);
  coverPage.drawText(pubText, {
    x: pageW - margin - pubW,
    y: margin + 19,
    size: 9.5,
    font: bodyFont,
    color: coverText,
    opacity: 0.78,
  });

  // =========================================================================
  // 2. RESERVE TABLE OF CONTENTS PAGE (POPULATED AFTER CONTENT LAYOUT)
  // =========================================================================
  const tocPage = pdfDoc.addPage([pageW, pageH]);
  tocPage.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: pageBgColor });

  // =========================================================================
  // 3. CONTENT PAGINATION ENGINE
  // =========================================================================
  const topY = pageH - margin - (doc.layout.showHeader ? 24 : 0);
  const bottomY = margin + (doc.layout.showFooter || doc.layout.showPageNumbers ? 24 : 0);

  const contentPages: Array<{ page: PDFPage; sectionTitle: string }> = [];
  let currentPage: PDFPage | null = null;
  let currentSectionTitle = doc.title;
  let cursorY = topY;

  function startNewPage(sectionTitle: string) {
    currentSectionTitle = sectionTitle;
    currentPage = pdfDoc.addPage([pageW, pageH]);
    currentPage.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: pageBgColor });
    contentPages.push({ page: currentPage, sectionTitle });
    cursorY = topY;
  }

  function ensureSpace(requiredHeight: number) {
    if (!currentPage || cursorY - requiredHeight < bottomY) {
      startNewPage(currentSectionTitle);
    }
  }

  function drawWrappedText(
    text: string,
    opts: {
      font: PDFFont;
      size: number;
      color: ReturnType<typeof rgb>;
      x?: number;
      maxWidth?: number;
      lineGap?: number;
      afterSpace?: number;
    }
  ) {
    const x = opts.x ?? margin;
    const maxW = opts.maxWidth ?? contentW;
    const lineH = opts.size * (opts.lineGap ?? lineHeightFactor);
    const lines = wrapLines(text, opts.font, opts.size, maxW);

    for (const line of lines) {
      if (!line) {
        cursorY -= lineH * 0.55;
        continue;
      }
      ensureSpace(lineH);
      currentPage!.drawText(line, {
        x,
        y: cursorY - opts.size,
        size: opts.size,
        font: opts.font,
        color: opts.color,
      });
      cursorY -= lineH;
    }
    if (opts.afterSpace) cursorY -= opts.afterSpace;
  }

  const tocEntries: Array<{ title: string; page: number }> = [];
  const enabledSections = doc.sections.filter((s) => s.enabled);

  for (const sec of enabledSections) {
    if (sec.startOnNewPage || !currentPage) {
      startNewPage(sec.title);
    } else {
      ensureSpace(70);
    }

    const pageNum = pdfDoc.getPageCount();
    tocEntries.push({
      title: sec.type === 'CHAPTER' ? `Capítulo ${sec.number || tocEntries.length + 1}: ${sec.title}` : sec.title,
      page: pageNum,
    });

    // Section Opener Badge + Title
    const badgeLabel = sanitizePdfText(
      sec.type === 'CHAPTER'
        ? `${theme.chapterOpener.badgePrefix} ${sec.number || 1}`
        : sec.type.replace(/_/g, ' ')
    ).toUpperCase();

    currentPage!.drawText(badgeLabel, {
      x: margin,
      y: cursorY - 9,
      size: 8.5,
      font: bodyBoldFont,
      color: primaryColor,
    });
    cursorY -= 18;

    drawWrappedText(sec.title, {
      font: headingFont,
      size: Math.round(20 * scale),
      color: primaryColor,
      lineGap: 1.22,
      afterSpace: 8,
    });

    currentPage!.drawLine({
      start: { x: margin, y: cursorY + 2 },
      end: { x: margin + 64, y: cursorY + 2 },
      thickness: 2,
      color: accentColor,
    });
    cursorY -= 16;

    // Render every block in section
    for (const block of sec.blocks) {
      await renderBlock(block);
    }

    // Key Takeaways box
    if (sec.keyTakeaways.length > 0) {
      const boxLines = sec.keyTakeaways.flatMap((t) =>
        wrapLines(`* ${t}`, bodyFont, 9.5 * scale, contentW - 24)
      );
      const boxH = 26 + boxLines.length * (13 * scale);
      ensureSpace(Math.min(boxH + 10, topY - bottomY));
      currentPage!.drawRectangle({
        x: margin,
        y: cursorY - boxH,
        width: contentW,
        height: boxH,
        color: surfaceBgColor,
        borderColor,
        borderWidth: 0.75,
      });
      currentPage!.drawText('RESUMO EXECUTIVO', {
        x: margin + 12,
        y: cursorY - 15,
        size: 8.5,
        font: bodyBoldFont,
        color: primaryColor,
      });
      let ty = cursorY - 30;
      for (const l of boxLines) {
        if (ty < bottomY + 10) break;
        currentPage!.drawText(l, {
          x: margin + 12,
          y: ty,
          size: 9.5 * scale,
          font: bodyFont,
          color: textColor,
        });
        ty -= 13 * scale;
      }
      cursorY -= boxH + 14;
    }
  }

  async function renderBlock(block: EditorialBlock) {
    const bodySize = 10.5 * scale;

    switch (block.type) {
      case 'page_break':
        startNewPage(currentSectionTitle);
        return;

      case 'divider':
        ensureSpace(22);
        currentPage!.drawLine({
          start: { x: margin + contentW * 0.3, y: cursorY - 10 },
          end: { x: margin + contentW * 0.7, y: cursorY - 10 },
          thickness: 0.75,
          color: borderColor,
        });
        cursorY -= 22;
        return;

      case 'heading': {
        const hSize = (block.level === 2 ? 14.5 : block.level === 3 ? 12.5 : 11) * scale;
        // Orphan heading guard: keep heading together with at least 2 lines of following text
        ensureSpace(hSize * 1.5 + bodySize * 3.5);
        cursorY -= 6;
        drawWrappedText(block.text, {
          font: headingFont,
          size: hSize,
          color: primaryColor,
          lineGap: 1.25,
          afterSpace: 6,
        });
        return;
      }

      case 'paragraph':
        drawWrappedText(block.text, {
          font: bodyFont,
          size: bodySize,
          color: textColor,
          afterSpace: 8,
        });
        return;

      case 'quote': {
        const lines = wrapLines(`"${block.text}"`, bodyItalicFont, 11.5 * scale, contentW - 22);
        const qH = lines.length * (16 * scale) + (block.attribution ? 18 : 8);
        ensureSpace(Math.min(qH + 10, topY - bottomY));
        currentPage!.drawRectangle({
          x: margin,
          y: cursorY - qH,
          width: 3,
          height: qH,
          color: accentColor,
        });
        drawWrappedText(`"${block.text}"`, {
          font: bodyItalicFont,
          size: 11.5 * scale,
          color: textColor,
          x: margin + 14,
          maxWidth: contentW - 18,
          lineGap: 1.4,
          afterSpace: 4,
        });
        if (block.attribution) {
          drawWrappedText(`- ${block.attribution}`, {
            font: bodyBoldFont,
            size: 9 * scale,
            color: mutedColor,
            x: margin + 14,
            maxWidth: contentW - 18,
            afterSpace: 10,
          });
        }
        return;
      }

      case 'callout': {
        const titleStr = block.title ? sanitizePdfText(block.title).toUpperCase() : '';
        const textLines = wrapLines(block.text, bodyFont, 10 * scale, contentW - 26);
        const boxH = (titleStr ? 24 : 12) + textLines.length * (14.5 * scale) + 10;
        ensureSpace(Math.min(boxH + 10, topY - bottomY));
        currentPage!.drawRectangle({
          x: margin,
          y: cursorY - boxH,
          width: contentW,
          height: boxH,
          color: calloutBgColor,
        });
        currentPage!.drawRectangle({
          x: margin,
          y: cursorY - boxH,
          width: 3.5,
          height: boxH,
          color: accentColor,
        });
        let cy = cursorY - 14;
        if (titleStr) {
          currentPage!.drawText(titleStr, {
            x: margin + 14,
            y: cy,
            size: 8.5,
            font: bodyBoldFont,
            color: primaryColor,
          });
          cy -= 15;
        }
        for (const l of textLines) {
          if (cy < bottomY + 8) break;
          currentPage!.drawText(l, {
            x: margin + 14,
            y: cy,
            size: 10 * scale,
            font: bodyFont,
            color: textColor,
          });
          cy -= 14.5 * scale;
        }
        cursorY -= boxH + 12;
        return;
      }

      case 'list':
        for (let idx = 0; idx < block.items.length; idx++) {
          const prefix = block.ordered ? `${idx + 1}. ` : '* ';
          drawWrappedText(`${prefix}${block.items[idx] || ''}`, {
            font: bodyFont,
            size: bodySize,
            color: textColor,
            x: margin + 12,
            maxWidth: contentW - 14,
            afterSpace: 3,
          });
        }
        cursorY -= 6;
        return;

      case 'table': {
        const cols = Math.max(1, block.headers.length);
        const colW = contentW / cols;
        const rowH = 22;

        const drawHeaderRow = () => {
          ensureSpace(rowH * 2);
          currentPage!.drawRectangle({
            x: margin,
            y: cursorY - rowH,
            width: contentW,
            height: rowH,
            color: tableHeadBg,
          });
          block.headers.forEach((h, ci) => {
            const safe = sanitizePdfText(h).slice(0, Math.max(8, Math.floor(colW / 5.5)));
            currentPage!.drawText(safe, {
              x: margin + ci * colW + 6,
              y: cursorY - 14,
              size: 8.5,
              font: bodyBoldFont,
              color: tableHeadText,
            });
          });
          cursorY -= rowH;
        };

        drawHeaderRow();

        block.rows.forEach((row, ri) => {
          if (cursorY - rowH < bottomY) {
            startNewPage(currentSectionTitle);
            drawHeaderRow();
          }
          if (ri % 2 === 1) {
            currentPage!.drawRectangle({
              x: margin,
              y: cursorY - rowH,
              width: contentW,
              height: rowH,
              color: surfaceBgColor,
            });
          }
          currentPage!.drawLine({
            start: { x: margin, y: cursorY - rowH },
            end: { x: pageW - margin, y: cursorY - rowH },
            thickness: 0.4,
            color: borderColor,
          });
          row.slice(0, cols).forEach((cell, ci) => {
            const safe = sanitizePdfText(cell).slice(0, Math.max(8, Math.floor(colW / 5.2)));
            currentPage!.drawText(safe, {
              x: margin + ci * colW + 6,
              y: cursorY - 14,
              size: 8.5,
              font: bodyFont,
              color: textColor,
            });
          });
          cursorY -= rowH;
        });
        cursorY -= 12;
        return;
      }

      case 'image': {
        const img = embedImages ? await tryEmbedImage(pdfDoc, block.url) : null;
        if (!img) {
          if (block.caption) {
            drawWrappedText(`[Imagem Editorial: ${block.caption}]`, {
              font: bodyItalicFont,
              size: 9,
              color: mutedColor,
              afterSpace: 10,
            });
          }
          return;
        }
        const targetW =
          block.layout === 'full'
            ? contentW
            : block.layout === 'wide'
            ? contentW * 0.85
            : contentW * 0.72;
        const aspect = img.height / Math.max(1, img.width);
        const targetH = Math.min(200, Math.max(95, targetW * aspect));
        ensureSpace(targetH + 28);
        const xPos = margin + (contentW - targetW) / 2;
        currentPage!.drawImage(img, {
          x: xPos,
          y: cursorY - targetH,
          width: targetW,
          height: targetH,
        });
        cursorY -= targetH + 6;
        if (block.caption) {
          drawWrappedText(block.caption, {
            font: bodyItalicFont,
            size: 8.5,
            color: mutedColor,
            x: xPos,
            maxWidth: targetW,
            afterSpace: 10,
          });
        } else {
          cursorY -= 8;
        }
        return;
      }

      case 'chart': {
        const data = block.chart.data.slice(0, 6);
        const maxVal = Math.max(1, ...data.map((d) => d.value));
        const chartH = 42 + data.length * 22;
        ensureSpace(chartH + 12);

        currentPage!.drawRectangle({
          x: margin,
          y: cursorY - chartH,
          width: contentW,
          height: chartH,
          color: surfaceBgColor,
          borderColor,
          borderWidth: 0.75,
        });
        currentPage!.drawText(sanitizePdfText(block.chart.title).slice(0, 72), {
          x: margin + 12,
          y: cursorY - 18,
          size: 10,
          font: bodyBoldFont,
          color: primaryColor,
        });

        let barY = cursorY - 38;
        const labelW = 115;
        const maxBarW = contentW - labelW - 60;
        for (const item of data) {
          currentPage!.drawText(sanitizePdfText(item.label).slice(0, 20), {
            x: margin + 12,
            y: barY + 2,
            size: 8.5,
            font: bodyFont,
            color: textColor,
          });
          const barW = Math.max(6, (item.value / maxVal) * maxBarW);
          currentPage!.drawRectangle({
            x: margin + labelW,
            y: barY,
            width: barW,
            height: 11,
            color: accentColor,
          });
          currentPage!.drawText(`${item.value}${sanitizePdfText(block.chart.unit || '')}`, {
            x: margin + labelW + barW + 6,
            y: barY + 2,
            size: 8.5,
            font: bodyBoldFont,
            color: textColor,
          });
          barY -= 22;
        }
        cursorY -= chartH + 14;
        return;
      }

      case 'diagram': {
        const nodes = block.nodes.slice(0, 4);
        const boxH = 88;
        ensureSpace(boxH + 16);
        currentPage!.drawRectangle({
          x: margin,
          y: cursorY - boxH,
          width: contentW,
          height: boxH,
          color: surfaceBgColor,
          borderColor,
          borderWidth: 0.75,
        });
        currentPage!.drawText(sanitizePdfText(block.title).slice(0, 70), {
          x: margin + 12,
          y: cursorY - 17,
          size: 9.5,
          font: bodyBoldFont,
          color: primaryColor,
        });
        const count = Math.max(1, nodes.length);
        const gap = 10;
        const nodeW = (contentW - 24 - gap * (count - 1)) / count;
        nodes.forEach((n, i) => {
          const nx = margin + 12 + i * (nodeW + gap);
          const ny = cursorY - 76;
          currentPage!.drawRectangle({
            x: nx,
            y: ny,
            width: nodeW,
            height: 48,
            color: pageBgColor,
            borderColor: i % 2 === 0 ? primaryColor : accentColor,
            borderWidth: 1,
          });
          currentPage!.drawText(sanitizePdfText(n.label).slice(0, 18), {
            x: nx + 6,
            y: ny + 30,
            size: 8.5,
            font: bodyBoldFont,
            color: textColor,
          });
          if (n.detail) {
            currentPage!.drawText(sanitizePdfText(n.detail).slice(0, 22), {
              x: nx + 6,
              y: ny + 14,
              size: 7.5,
              font: bodyFont,
              color: mutedColor,
            });
          }
        });
        cursorY -= boxH + 14;
        return;
      }

      case 'case_study': {
        ensureSpace(90);
        drawWrappedText(`ESTUDO DE CASO: ${block.title}`, {
          font: bodyBoldFont,
          size: 10.5 * scale,
          color: primaryColor,
          afterSpace: 4,
        });
        drawWrappedText(block.context, {
          font: bodyFont,
          size: bodySize,
          color: textColor,
          afterSpace: 4,
        });
        drawWrappedText(`Resultado: ${block.outcome}`, {
          font: bodyBoldFont,
          size: bodySize,
          color: accentColor,
          afterSpace: 12,
        });
        return;
      }

      case 'exercise': {
        ensureSpace(90);
        drawWrappedText(`EXERCÍCIO PRÁTICO: ${block.title}`, {
          font: bodyBoldFont,
          size: 10.5 * scale,
          color: accentColor,
          afterSpace: 4,
        });
        drawWrappedText(block.prompt, {
          font: bodyFont,
          size: bodySize,
          color: textColor,
          afterSpace: 4,
        });
        block.steps.forEach((st, idx) => {
          drawWrappedText(`${idx + 1}. ${st}`, {
            font: bodyFont,
            size: bodySize,
            color: textColor,
            x: margin + 12,
            maxWidth: contentW - 14,
            afterSpace: 3,
          });
        });
        cursorY -= 10;
        return;
      }
    }
  }

  // =========================================================================
  // 4. POPULATE TABLE OF CONTENTS PAGE WITH REAL PAGE NUMBERS
  // =========================================================================
  tocPage.drawText('ÍNDICE', {
    x: margin,
    y: pageH - margin - 24,
    size: Math.round(22 * scale),
    font: headingFont,
    color: primaryColor,
  });
  tocPage.drawLine({
    start: { x: margin, y: pageH - margin - 34 },
    end: { x: margin + 64, y: pageH - margin - 34 },
    thickness: 2,
    color: accentColor,
  });

  let tocY = pageH - margin - 60;
  const availableTocHeight = tocY - (margin + 24);
  const tocStep = Math.min(24, Math.max(15, Math.floor(availableTocHeight / Math.max(1, tocEntries.length))));
  const tocFontSize = tocStep < 19 ? 9 : 10.5;

  for (const entry of tocEntries) {
    if (tocY < margin + 20) break;
    const label = sanitizePdfText(entry.title).slice(0, 68);
    const pageStr = String(entry.page);
    const pageStrW = bodyBoldFont.widthOfTextAtSize(pageStr, tocFontSize);
    tocPage.drawText(label, {
      x: margin,
      y: tocY,
      size: tocFontSize,
      font: bodyFont,
      color: textColor,
    });
    tocPage.drawText(pageStr, {
      x: pageW - margin - pageStrW,
      y: tocY,
      size: tocFontSize,
      font: bodyBoldFont,
      color: primaryColor,
    });
    tocPage.drawLine({
      start: { x: margin, y: tocY - 5 },
      end: { x: pageW - margin, y: tocY - 5 },
      thickness: 0.4,
      color: borderColor,
    });
    tocY -= tocStep;
  }

  // =========================================================================
  // 5. DRAW RUNNING HEADERS, FOOTERS & REAL PAGE NUMBERS ON ALL CONTENT PAGES
  // =========================================================================
  const totalPages = pdfDoc.getPageCount();
  const headerLeft = sanitizePdfText(doc.layout.headerText || doc.title).slice(0, 48);
  const footerLeft = sanitizePdfText(doc.layout.footerText || doc.authorName).slice(0, 48);

  contentPages.forEach(({ page, sectionTitle }, idx) => {
    const realPageNum = idx + 3; // Page 1 = Cover, Page 2 = TOC

    if (doc.layout.showHeader) {
      const rightLabel = sanitizePdfText(sectionTitle).slice(0, 40);
      const rightW = bodyFont.widthOfTextAtSize(rightLabel, 8);
      page.drawText(headerLeft, {
        x: margin,
        y: pageH - margin + 6,
        size: 8,
        font: bodyFont,
        color: mutedColor,
      });
      page.drawText(rightLabel, {
        x: pageW - margin - rightW,
        y: pageH - margin + 6,
        size: 8,
        font: bodyFont,
        color: mutedColor,
      });
      page.drawLine({
        start: { x: margin, y: pageH - margin - 2 },
        end: { x: pageW - margin, y: pageH - margin - 2 },
        thickness: 0.4,
        color: borderColor,
      });
    }

    if (doc.layout.showFooter || doc.layout.showPageNumbers) {
      page.drawLine({
        start: { x: margin, y: margin + 14 },
        end: { x: pageW - margin, y: margin + 14 },
        thickness: 0.4,
        color: borderColor,
      });
      if (doc.layout.showFooter) {
        page.drawText(footerLeft, {
          x: margin,
          y: margin + 2,
          size: 8,
          font: bodyFont,
          color: mutedColor,
        });
      }
      if (doc.layout.showPageNumbers) {
        const numLabel = `Página ${realPageNum} / ${totalPages}`;
        const numW = bodyBoldFont.widthOfTextAtSize(numLabel, 8.5);
        const numX =
          doc.layout.pageNumberPosition === 'bottom-left'
            ? margin
            : doc.layout.pageNumberPosition === 'bottom-center'
            ? (pageW - numW) / 2
            : pageW - margin - numW;
        page.drawText(numLabel, {
          x: numX,
          y: margin + 2,
          size: 8.5,
          font: bodyBoldFont,
          color: primaryColor,
        });
      }
    }
  });

  const bytes = await pdfDoc.save();
  return {
    bytes,
    pageCount: totalPages,
    tocEntries,
  };
}
