import JSZip from 'jszip';
import { getEditorialTheme } from './themes';
import type { EditorialBlock, EditorialDocumentV2 } from './types';

function escapeXml(str: string): string {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function renderBlockToXhtml(block: EditorialBlock): string {
  switch (block.type) {
    case 'heading':
      return `<h${block.level}>${escapeXml(block.text)}</h${block.level}>`;
    case 'paragraph':
      return `<p${block.dropCap ? ' class="dropcap"' : ''}>${escapeXml(block.text)}</p>`;
    case 'quote':
      return `<blockquote><p>${escapeXml(block.text)}</p>${
        block.attribution ? `<cite>— ${escapeXml(block.attribution)}</cite>` : ''
      }</blockquote>`;
    case 'callout':
      return `<div class="callout">${
        block.title ? `<strong>${escapeXml(block.title)}</strong>` : ''
      }<p>${escapeXml(block.text)}</p></div>`;
    case 'list': {
      const tag = block.ordered ? 'ol' : 'ul';
      return `<${tag}>${block.items.map((it) => `<li>${escapeXml(it)}</li>`).join('')}</${tag}>`;
    }
    case 'table':
      return `<table><thead><tr>${block.headers
        .map((h) => `<th>${escapeXml(h)}</th>`)
        .join('')}</tr></thead><tbody>${block.rows
        .map((r) => `<tr>${r.map((c) => `<td>${escapeXml(c)}</td>`).join('')}</tr>`)
        .join('')}</tbody></table>`;
    case 'image':
      return `<figure><p class="img-ref">[Imagem: ${escapeXml(block.caption || block.alt || 'Ilustração')}]</p></figure>`;
    case 'chart':
      return `<div class="callout"><strong>${escapeXml(block.chart.title)}</strong><ul>${block.chart.data
        .map((d) => `<li>${escapeXml(d.label)}: ${d.value}${escapeXml(block.chart.unit || '')}</li>`)
        .join('')}</ul></div>`;
    case 'diagram':
      return `<div class="callout"><strong>${escapeXml(block.title)}</strong><ol>${block.nodes
        .map((n) => `<li><strong>${escapeXml(n.label)}</strong>${n.detail ? ` — ${escapeXml(n.detail)}` : ''}</li>`)
        .join('')}</ol></div>`;
    case 'case_study':
      return `<div class="case-study"><h4>Estudo de Caso: ${escapeXml(block.title)}</h4><p>${escapeXml(
        block.context
      )}</p><p><strong>Resultado:</strong> ${escapeXml(block.outcome)}</p></div>`;
    case 'exercise':
      return `<div class="exercise"><h4>Exercício: ${escapeXml(block.title)}</h4><p>${escapeXml(
        block.prompt
      )}</p><ol>${block.steps.map((s) => `<li>${escapeXml(s)}</li>`).join('')}</ol></div>`;
    case 'divider':
      return '<hr />';
    case 'page_break':
      return '<div class="page-break"></div>';
  }
}

/**
 * Generates a standards-compliant EPUB 3 (.epub) binary archive using JSZip.
 */
export async function exportEditorialToEpub(doc: EditorialDocumentV2): Promise<Uint8Array> {
  const zip = new JSZip();
  const theme = getEditorialTheme(doc.themeId);
  const uid = `urn:uuid:hotm-${Date.now()}`;
  const enabledSections = doc.sections.filter((s) => s.enabled);

  // EPUB spec requires uncompressed mimetype as first entry
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });

  zip.file(
    'META-INF/container.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`
  );

  zip.file(
    'OEBPS/styles.css',
    `body { font-family: Georgia, serif; line-height: ${doc.layout.lineHeight}; color: ${theme.palette.textPrimary}; margin: 1.5em; }
h1, h2, h3, h4 { color: ${theme.palette.primary}; }
blockquote { border-left: 3px solid ${theme.palette.accent}; padding-left: 1em; font-style: italic; }
.callout, .case-study, .exercise { background: ${theme.palette.calloutBg}; border-left: 4px solid ${theme.palette.accent}; padding: 0.8em 1em; margin: 1em 0; }
table { width: 100%; border-collapse: collapse; margin: 1em 0; }
th { background: ${theme.palette.tableHeaderBg}; color: ${theme.palette.tableHeaderText}; padding: 6px; text-align: left; }
td { border: 1px solid ${theme.palette.border}; padding: 6px; }
.page-break { page-break-before: always; }`
  );

  // Cover XHTML
  zip.file(
    'OEBPS/cover.xhtml',
    `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" lang="${escapeXml(doc.language)}">
<head><title>${escapeXml(doc.title)}</title><link rel="stylesheet" href="styles.css" type="text/css"/></head>
<body>
  <div style="padding:3em 2em;background:${theme.palette.coverBg};color:${theme.palette.coverText};">
    <p style="font-size:0.8em;letter-spacing:2px;text-transform:uppercase;">${escapeXml(doc.cover.badgeText)}</p>
    <h1>${escapeXml(doc.cover.title || doc.title)}</h1>
    <p>${escapeXml(doc.cover.subtitle || doc.subtitle)}</p>
    <p><strong>${escapeXml(doc.cover.authorName || doc.authorName)}</strong></p>
  </div>
</body>
</html>`
  );

  const manifestItems: string[] = [
    '<item id="css" href="styles.css" media-type="text/css"/>',
    '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>',
    '<item id="cover" href="cover.xhtml" media-type="application/xhtml+xml"/>',
  ];
  const spineItems: string[] = ['<itemref idref="cover"/>', '<itemref idref="nav"/>'];
  const navLinks: string[] = [];

  enabledSections.forEach((sec, idx) => {
    const fileId = `sec_${idx + 1}`;
    const fileName = `${fileId}.xhtml`;
    const bodyHtml = sec.blocks.map(renderBlockToXhtml).join('\n');

    zip.file(
      `OEBPS/${fileName}`,
      `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" lang="${escapeXml(doc.language)}">
<head><title>${escapeXml(sec.title)}</title><link rel="stylesheet" href="styles.css" type="text/css"/></head>
<body>
  <section>
    <h1>${escapeXml(sec.title)}</h1>
    ${bodyHtml}
  </section>
</body>
</html>`
    );

    manifestItems.push(`<item id="${fileId}" href="${fileName}" media-type="application/xhtml+xml"/>`);
    spineItems.push(`<itemref idref="${fileId}"/>`);
    navLinks.push(`<li><a href="${fileName}">${escapeXml(sec.title)}</a></li>`);
  });

  zip.file(
    'OEBPS/nav.xhtml',
    `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${escapeXml(doc.language)}">
<head><title>Índice</title><link rel="stylesheet" href="styles.css" type="text/css"/></head>
<body>
  <nav epub:type="toc" id="toc">
    <h1>Índice</h1>
    <ol>${navLinks.join('\n')}</ol>
  </nav>
</body>
</html>`
  );

  zip.file(
    'OEBPS/content.opf',
    `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="pub-id">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="pub-id">${uid}</dc:identifier>
    <dc:title>${escapeXml(doc.title)}</dc:title>
    <dc:creator>${escapeXml(doc.authorName)}</dc:creator>
    <dc:language>${escapeXml(doc.language)}</dc:language>
    <meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</meta>
  </metadata>
  <manifest>${manifestItems.join('\n')}</manifest>
  <spine>${spineItems.join('\n')}</spine>
</package>`
  );

  return zip.generateAsync({ type: 'uint8array' });
}

function wParagraph(text: string, style?: string): string {
  const pPr = style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : '';
  return `<w:p>${pPr}<w:r><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`;
}

function renderBlockToWordXml(block: EditorialBlock): string {
  switch (block.type) {
    case 'heading':
      return wParagraph(block.text, block.level === 2 ? 'Heading2' : 'Heading3');
    case 'paragraph':
      return wParagraph(block.text);
    case 'quote':
      return wParagraph(`"${block.text}"${block.attribution ? ` — ${block.attribution}` : ''}`, 'Quote');
    case 'callout':
      return wParagraph(`${block.title ? `${block.title}: ` : ''}${block.text}`, 'Quote');
    case 'list':
      return block.items
        .map((it, idx) => wParagraph(`${block.ordered ? `${idx + 1}. ` : '• '}${it}`))
        .join('');
    case 'table': {
      const headerRow = `<w:tr>${block.headers
        .map((h) => `<w:tc><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>${escapeXml(h)}</w:t></w:r></w:p></w:tc>`)
        .join('')}</w:tr>`;
      const bodyRows = block.rows
        .map(
          (r) =>
            `<w:tr>${r
              .map((c) => `<w:tc><w:p><w:r><w:t>${escapeXml(c)}</w:t></w:r></w:p></w:tc>`)
              .join('')}</w:tr>`
        )
        .join('');
      return `<w:tbl>${headerRow}${bodyRows}</w:tbl>`;
    }
    case 'case_study':
      return `${wParagraph(`Estudo de Caso: ${block.title}`, 'Heading3')}${wParagraph(
        block.context
      )}${wParagraph(`Resultado: ${block.outcome}`)}`;
    case 'exercise':
      return `${wParagraph(`Exercício: ${block.title}`, 'Heading3')}${wParagraph(block.prompt)}${block.steps
        .map((s, i) => wParagraph(`${i + 1}. ${s}`))
        .join('')}`;
    case 'diagram':
      return `${wParagraph(block.title, 'Heading3')}${block.nodes
        .map((n, i) => wParagraph(`${i + 1}. ${n.label}${n.detail ? ` — ${n.detail}` : ''}`))
        .join('')}`;
    case 'chart':
      return `${wParagraph(block.chart.title, 'Heading3')}${block.chart.data
        .map((d) => wParagraph(`• ${d.label}: ${d.value}${block.chart.unit || ''}`))
        .join('')}`;
    case 'image':
      return block.caption ? wParagraph(`[Imagem: ${block.caption}]`) : '';
    case 'divider':
      return wParagraph('— — —');
    case 'page_break':
      return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
  }
}

/**
 * Generates a valid Microsoft Word OpenXML (.docx) binary archive using JSZip.
 */
export async function exportEditorialToDocx(doc: EditorialDocumentV2): Promise<Uint8Array> {
  const zip = new JSZip();

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );

  zip.file(
    'word/_rels/document.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`
  );

  zip.file(
    'word/styles.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:rPr><w:b/><w:sz w:val="40"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:rPr><w:b/><w:sz w:val="30"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:rPr><w:b/><w:sz w:val="24"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:rPr><w:i/></w:rPr></w:style>
</w:styles>`
  );

  const enabledSections = doc.sections.filter((s) => s.enabled);
  const bodyChunks: string[] = [
    wParagraph(doc.title, 'Heading1'),
    doc.subtitle ? wParagraph(doc.subtitle) : '',
    wParagraph(`Autor: ${doc.authorName}`),
    '<w:p><w:r><w:br w:type="page"/></w:r></w:p>',
  ];

  for (const sec of enabledSections) {
    bodyChunks.push(wParagraph(sec.title, 'Heading1'));
    for (const block of sec.blocks) {
      bodyChunks.push(renderBlockToWordXml(block));
    }
    bodyChunks.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
  }

  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyChunks.join('\n')}
    <w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>
  </w:body>
</w:document>`
  );

  return zip.generateAsync({ type: 'uint8array' });
}
