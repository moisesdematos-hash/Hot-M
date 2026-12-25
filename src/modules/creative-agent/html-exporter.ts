import { CREATIVE_THEMES, type CreativeDocument } from './types';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Exports any CreativeDocument as a standalone, responsive HTML presentation/document
 * with clean print-to-PDF styling. Pure client/server isomorphic utility.
 */
export function renderCreativeDocumentStandaloneHtml(doc: CreativeDocument): string {
  const theme = CREATIVE_THEMES[doc.themeId] || CREATIVE_THEMES.HOTM_EDITORIAL;
  const cardsHtml = doc.cards
    .map((card, idx) => {
      const isHero = card.layout === 'HERO' || card.layout === 'CTA_BANNER';
      const bulletsHtml =
        card.bullets.length > 0
          ? `<ul class="bullets">${card.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>`
          : '';
      const metricsHtml =
        card.metrics.length > 0
          ? `<div class="metrics">${card.metrics
              .map(
                (m) =>
                  `<div class="metric"><div class="mval">${escapeHtml(m.value)}</div><div class="mlab">${escapeHtml(m.label)}</div>${
                    m.hint ? `<div class="mhint">${escapeHtml(m.hint)}</div>` : ''
                  }</div>`
              )
              .join('')}</div>`
          : '';
      const colsHtml =
        card.columns.length > 0
          ? `<div class="cols">${card.columns
              .map(
                (col) =>
                  `<div class="col"><h3>${escapeHtml(col.title)}</h3><ul>${col.items
                    .map((it) => `<li>${escapeHtml(it)}</li>`)
                    .join('')}</ul></div>`
              )
              .join('')}</div>`
          : '';
      return `<section class="card ${isHero ? 'hero' : ''}" data-idx="${idx}">
        <div class="eyebrow">${escapeHtml(card.eyebrow || `CARTÃO ${idx + 1}`)}</div>
        <h2>${escapeHtml(card.title)}</h2>
        ${card.subtitle ? `<p class="sub">${escapeHtml(card.subtitle)}</p>` : ''}
        ${card.body ? `<p class="body">${escapeHtml(card.body)}</p>` : ''}
        ${metricsHtml}${colsHtml}${bulletsHtml}
        ${card.ctaLabel ? `<div class="cta">${escapeHtml(card.ctaLabel)}</div>` : ''}
      </section>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="pt">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(doc.title)} — HOT-M AI Agent</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, Segoe UI, sans-serif; background: ${theme.pageBg}; color: ${theme.textPrimary}; padding: 32px 16px 64px; }
    .wrap { max-width: 960px; margin: 0 auto; display: flex; flex-direction: column; gap: 28px; }
    .card { background: ${theme.cardBg}; border: 1px solid ${theme.cardBorder}; border-radius: 24px; padding: 44px; box-shadow: 0 18px 45px rgba(0,0,0,0.08); page-break-inside: avoid; }
    .card.hero { background: ${theme.heroGradient}; color: #ffffff; border: none; }
    .card.hero .sub, .card.hero .body { color: rgba(255,255,255,0.86); }
    .eyebrow { font-size: 11px; font-weight: 900; letter-spacing: 0.14em; text-transform: uppercase; color: ${theme.accent}; margin-bottom: 12px; }
    h2 { font-size: 32px; line-height: 1.15; margin: 0 0 12px; font-weight: 900; }
    .sub { font-size: 17px; line-height: 1.5; color: ${theme.textMuted}; margin: 0 0 18px; }
    .body { font-size: 15px; line-height: 1.7; color: ${theme.textMuted}; margin: 0 0 18px; }
    .bullets { margin: 14px 0 0; padding-left: 20px; display: grid; gap: 10px; font-size: 15px; line-height: 1.5; }
    .metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 16px; margin-top: 18px; }
    .metric { background: ${theme.accentSoft}; border: 1px solid ${theme.cardBorder}; border-radius: 16px; padding: 20px; }
    .mval { font-size: 32px; font-weight: 900; color: ${theme.accent}; }
    .mlab { font-size: 13px; font-weight: 800; margin-top: 4px; }
    .mhint { font-size: 12px; color: ${theme.textMuted}; margin-top: 4px; }
    .cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px; margin-top: 18px; }
    .col { background: ${theme.accentSoft}; border: 1px solid ${theme.cardBorder}; border-radius: 16px; padding: 20px; }
    .col h3 { margin: 0 0 10px; font-size: 16px; }
    .cta { display: inline-block; margin-top: 22px; background: ${theme.accent}; color: #fff; font-weight: 900; padding: 14px 26px; border-radius: 14px; font-size: 14px; }
    footer { text-align: center; font-size: 12px; color: ${theme.textMuted}; margin-top: 16px; }
    @media print { body { padding: 0; } .card { box-shadow: none; page-break-after: always; } }
  </style>
</head>
<body>
  <div class="wrap">
    ${cardsHtml}
    <footer>Criado com HOT-M AI Agent • ${escapeHtml(doc.title)}</footer>
  </div>
</body>
</html>`;
}
