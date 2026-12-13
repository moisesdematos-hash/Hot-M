import zlib from 'zlib';
import JSZip from 'jszip';
import { importPlainTextToEditorialV2 } from './document-operations';
import { recommendEditorialTheme } from './visual-composer';
import type { EditorialDocumentV2, EditorialThemeId } from './types';

function decodeXmlEntities(xml: string): string {
  return xml
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16)));
}

/**
 * Extracts structured Markdown (headings, lists, paragraphs) from a real .docx binary buffer
 * using JSZip to read word/document.xml.
 */
export async function extractDocxToMarkdown(buffer: Buffer | Uint8Array): Promise<string> {
  const zip = await JSZip.loadAsync(buffer);
  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new Error('Ficheiro DOCX inválido: word/document.xml não encontrado.');
  }

  const xml = await docFile.async('string');
  const paragraphMatches = xml.match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g) || [];
  const lines: string[] = [];

  for (const pXml of paragraphMatches) {
    const textRuns = Array.from(pXml.matchAll(/<w:t(?:\s+[^>]*)?>([\s\S]*?)<\/w:t>/g)).map((m) =>
      decodeXmlEntities(m[1] || '')
    );
    const text = textRuns.join('').replace(/\s+/g, ' ').trim();
    if (!text) continue;

    const styleMatch = pXml.match(/<w:pStyle\s+w:val="([^"]+)"/i);
    const styleVal = (styleMatch?.[1] || '').toLowerCase();
    const isList = /<w:numPr\b/i.test(pXml);

    if (/^(heading1|t[íi]tulo1|title)$/i.test(styleVal)) {
      lines.push(`# ${text}`);
    } else if (/^(heading2|t[íi]tulo2|subtitle)$/i.test(styleVal)) {
      lines.push(`## ${text}`);
    } else if (/^(heading3|t[íi]tulo3)$/i.test(styleVal)) {
      lines.push(`### ${text}`);
    } else if (isList) {
      lines.push(`- ${text}`);
    } else {
      lines.push(text);
    }
  }

  const result = lines.join('\n\n').trim();
  if (!result) {
    throw new Error('Não foi possível extrair texto legível deste documento DOCX.');
  }
  return result;
}

function decodePdfLiteralString(raw: string): string {
  return raw
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, ' ')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')')
    .replace(/\\\\/g, '\\')
    .replace(/\\([0-7]{1,3})/g, (_m, oct) => String.fromCharCode(parseInt(oct, 8)));
}

function decodePdfHexString(hex: string): string {
  const clean = hex.replace(/\s+/g, '');
  if (clean.length < 2) return '';
  let out = '';
  for (let i = 0; i + 1 < clean.length; i += 2) {
    const code = parseInt(clean.slice(i, i + 2), 16);
    if (!Number.isNaN(code) && (code >= 32 || code === 10 || code === 9)) {
      out += String.fromCharCode(code);
    }
  }
  return out;
}

function extractTextFromPdfContentStream(streamText: string): string[] {
  const chunks: string[] = [];

  // Extract (text) Tj
  const tjMatches = streamText.matchAll(/\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj/g);
  for (const m of tjMatches) {
    const decoded = decodePdfLiteralString(m[1] || '').trim();
    if (decoded) chunks.push(decoded);
  }

  // Extract <HEX> Tj (used by pdf-lib and many modern PDF generators)
  const hexTjMatches = streamText.matchAll(/<([0-9a-fA-F\s]+)>\s*Tj/g);
  for (const m of hexTjMatches) {
    const decoded = decodePdfHexString(m[1] || '').trim();
    if (decoded) chunks.push(decoded);
  }

  // Extract [(text) -12 (more)] TJ and [<HEX> -12 <HEX>] TJ
  const tjArrayMatches = streamText.matchAll(/\[([\s\S]*?)\]\s*TJ/g);
  for (const m of tjArrayMatches) {
    const inner = m[1] || '';
    const literalParts = Array.from(inner.matchAll(/\(([^()\\]*(?:\\.[^()\\]*)*)\)/g)).map((p) =>
      decodePdfLiteralString(p[1] || '')
    );
    const hexParts = Array.from(inner.matchAll(/<([0-9a-fA-F\s]+)>/g)).map((p) =>
      decodePdfHexString(p[1] || '')
    );
    const joined = [...literalParts, ...hexParts].join('').trim();
    if (joined) chunks.push(joined);
  }

  return chunks;
}

/**
 * Pure-Node PDF text extractor supporting uncompressed and FlateDecode (zlib) streams
 * without heavy native Chromium/Canvas binaries.
 */
export function extractPdfToText(buffer: Buffer | Uint8Array): string {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  const rawLatin = buf.toString('latin1');
  const extracted: string[] = [];

  // Scan all PDF stream ... endstream blocks
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\n?endstream/g;
  let match: RegExpExecArray | null;

  while ((match = streamRegex.exec(rawLatin)) !== null) {
    const streamBody = match[1] || '';
    const startOffset = match.index + match[0].indexOf(streamBody);
    const slice = buf.subarray(startOffset, startOffset + streamBody.length);

    let decodedText = '';
    try {
      const inflated = zlib.inflateSync(slice);
      decodedText = inflated.toString('latin1');
    } catch {
      decodedText = streamBody;
    }

    if (decodedText.includes('Tj') || decodedText.includes('TJ')) {
      extracted.push(...extractTextFromPdfContentStream(decodedText));
    }
  }

  const text = extracted
    .join('\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (text.length < 12) {
    throw new Error(
      'Este PDF parece ser composto apenas por imagens digitalizadas (sem camada de texto selecionável). Converta-o para DOCX/TXT ou copie o texto.'
    );
  }

  return text;
}

export async function importUploadedDocumentBuffer(params: {
  filename: string;
  buffer: Buffer | Uint8Array;
  authorName?: string;
  themeId?: EditorialThemeId;
}): Promise<{
  document: EditorialDocumentV2;
  extractedChars: number;
  detectedFormat: 'DOCX' | 'PDF' | 'MD' | 'TXT';
}> {
  const ext = params.filename.split('.').pop()?.toLowerCase() || 'txt';
  let extractedText = '';
  let detectedFormat: 'DOCX' | 'PDF' | 'MD' | 'TXT' = 'TXT';

  if (ext === 'docx') {
    detectedFormat = 'DOCX';
    extractedText = await extractDocxToMarkdown(params.buffer);
  } else if (ext === 'pdf') {
    detectedFormat = 'PDF';
    extractedText = extractPdfToText(params.buffer);
  } else if (ext === 'md' || ext === 'markdown') {
    detectedFormat = 'MD';
    extractedText = Buffer.from(params.buffer).toString('utf-8');
  } else if (ext === 'txt') {
    detectedFormat = 'TXT';
    extractedText = Buffer.from(params.buffer).toString('utf-8');
  } else {
    throw new Error(`Formato .${ext.toUpperCase()} não suportado. Utilize DOCX, PDF, MD ou TXT.`);
  }

  const recommended = recommendEditorialTheme(params.filename, extractedText.slice(0, 400));
  const document = importPlainTextToEditorialV2({
    filename: params.filename,
    text: extractedText,
    authorName: params.authorName,
    themeId: params.themeId || recommended.themeId,
  });

  return {
    document,
    extractedChars: extractedText.length,
    detectedFormat,
  };
}
