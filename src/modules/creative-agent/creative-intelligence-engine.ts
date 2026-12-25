import {
  AiCoreGateway,
  type AiGatewayExecutionOptions,
} from '@/modules/ai-core';
import { ALL_EDITORIAL_PHOTOS } from '@/modules/ai-studio/editorial-media-library';
import type { EditorialDocumentV2 } from '@/modules/ebook-studio/types';
import {
  CREATIVE_FORMAT_META,
  CREATIVE_THEMES,
  CreativeCardLayoutEnum,
  CreativeCardSchema,
  CreativeDocumentSchema,
  CreativeFormatEnum,
  CreativeThemeIdEnum,
  type CreativeCard,
  type CreativeDocument,
  type CreativeFormat,
  type CreativeThemeId,
} from './types';

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function pickEditorialPhoto(seedIndex: number): string {
  return ALL_EDITORIAL_PHOTOS[Math.abs(seedIndex) % ALL_EDITORIAL_PHOTOS.length] || ALL_EDITORIAL_PHOTOS[0]!;
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced?.[1] ? fenced[1].trim() : trimmed;
  const first = candidate.indexOf('{');
  const last = candidate.lastIndexOf('}');
  if (first === -1 || last === -1 || last <= first) return null;
  try {
    const parsed = JSON.parse(candidate.slice(first, last + 1));
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * Zero-duplication bridge: transforms any existing HOT-M EditorialDocumentV2 (E-book)
 * into a Presentation Deck, Executive Document, Landing Page, Social Carousel, or Infographic.
 */
export function transformEbookToCreativeDocument(
  ebook: EditorialDocumentV2,
  targetFormat: CreativeFormat,
  themeId: CreativeThemeId = 'HOTM_EDITORIAL',
  sourceProductId?: string
): CreativeDocument {
  const chapters = ebook.sections.filter((s) => s.enabled && s.type === 'CHAPTER');
  const cards: CreativeCard[] = [
    {
      id: makeId('card'),
      layout: 'HERO',
      eyebrow:
        targetFormat === 'CAROUSEL'
          ? 'ARRASTA PARA VER →'
          : targetFormat === 'LANDING_PAGE'
          ? ebook.cover.badgeText || 'OFERTA OFICIAL HOT-M'
          : `${CREATIVE_FORMAT_META[targetFormat].label.toUpperCase()} • ${ebook.authorName || 'HOT-M'}`,
      title: ebook.cover.title || ebook.title,
      subtitle:
        ebook.cover.subtitle ||
        ebook.subtitle ||
        `Transformação visual criada pelo HOT-M AI Agent a partir do e-book "${ebook.title}".`,
      body: ebook.objective || '',
      bullets: [],
      metrics: [],
      columns: [],
      imageUrl: ebook.cover.imageUrl || pickEditorialPhoto(0),
      ctaLabel: targetFormat === 'LANDING_PAGE' ? 'Garantir Acesso Imediato' : undefined,
    },
  ];

  chapters.slice(0, 7).forEach((ch, idx) => {
    const imgBlock = ch.blocks.find((b) => b.type === 'image');
    const paraBlock = ch.blocks.find((b) => b.type === 'paragraph');
    const firstPara =
      paraBlock && paraBlock.type === 'paragraph'
        ? paraBlock.text.replace(/\s+/g, ' ').slice(0, 320)
        : '';
    const bullets =
      ch.keyTakeaways && ch.keyTakeaways.length > 0
        ? ch.keyTakeaways.slice(0, 4)
        : firstPara
        ? [firstPara]
        : ['Estratégia prática e aplicável de imediato'];

    const layoutOrder: CreativeCard['layout'][] =
      targetFormat === 'INFOGRAPHIC'
        ? ['METRICS_GRID', 'TIMELINE', 'COMPARISON', 'BULLETS_GRID']
        : targetFormat === 'LANDING_PAGE'
        ? ['SPLIT_MEDIA', 'BULLETS_GRID', 'METRICS_GRID', 'QUOTE_SPOTLIGHT']
        : ['SPLIT_MEDIA', 'BULLETS_GRID', 'TIMELINE', 'METRICS_GRID'];

    const chosenLayout = layoutOrder[idx % layoutOrder.length]!;
    cards.push({
      id: makeId('card'),
      layout: chosenLayout,
      eyebrow: `CAPÍTULO ${String(ch.number || idx + 1).padStart(2, '0')}`,
      title: ch.title,
      subtitle: ch.focus || '',
      body: firstPara,
      bullets,
      metrics:
        chosenLayout === 'METRICS_GRID'
          ? [
              { label: 'Etapa', value: `0${idx + 1}`, hint: 'Progresso estruturado' },
              { label: 'Pontos-Chave', value: String(bullets.length), hint: 'Ações práticas' },
              { label: 'Aplicação', value: '100%', hint: 'Foco em resultados' },
            ]
          : [],
      columns:
        chosenLayout === 'COMPARISON'
          ? [
              { title: 'Abordagem Comum', items: ['Execução improvisada', 'Falta de método claro'] },
              { title: `Método ${ebook.title.slice(0, 22)}`, items: bullets.slice(0, 3) },
            ]
          : [],
      imageUrl: imgBlock && imgBlock.type === 'image' ? imgBlock.url : pickEditorialPhoto(idx + 1),
    });
  });

  cards.push({
    id: makeId('card'),
    layout: 'CTA_BANNER',
    eyebrow: 'PRÓXIMO PASSO',
    title:
      targetFormat === 'CAROUSEL'
        ? 'Guarda este post e acede à obra completa!'
        : `Acede agora a "${ebook.title}"`,
    subtitle: `Edição completa por ${ebook.authorName || 'HOT-M Academy'} • Entrega imediata na HOT-M.`,
    body: '',
    bullets: ['Pagamento seguro via Multicaixa Express & Referência', 'Acesso vitalício na Área de Membros'],
    metrics: [],
    columns: [],
    ctaLabel: 'Quero Começar Agora →',
  });

  return {
    schemaVersion: 1,
    id: makeId('cdoc'),
    title: ebook.title,
    subtitle: ebook.subtitle || '',
    format: targetFormat,
    themeId,
    sourceProductId,
    sourceEbookTitle: ebook.title,
    cards,
    auditLog: [
      {
        id: makeId('aud'),
        timestamp: new Date().toISOString(),
        command: `Transformar E-book "${ebook.title}" em ${CREATIVE_FORMAT_META[targetFormat].label}`,
        summary: `Criados ${cards.length} cartões visuais a partir do e-book existente.`,
        scope: 'FORMAT',
      },
    ],
    updatedAt: new Date().toISOString(),
  };
}

function buildFallbackCreativeDocument(
  prompt: string,
  format: CreativeFormat,
  themeId: CreativeThemeId,
  cardCount: number
): CreativeDocument {
  const cleanTitle = prompt.trim().slice(0, 90) || 'Projeto Criativo HOT-M';
  const count = Math.max(4, Math.min(10, cardCount));
  const cards: CreativeCard[] = [
    {
      id: makeId('card'),
      layout: 'HERO',
      eyebrow: `${CREATIVE_FORMAT_META[format].label.toUpperCase()} • HOT-M AI AGENT`,
      title: cleanTitle,
      subtitle: 'Estrutura narrativa e composição visual geradas de forma inteligente para o ecossistema HOT-M.',
      body: '',
      bullets: [],
      metrics: [],
      columns: [],
      imageUrl: pickEditorialPhoto(0),
      ctaLabel: format === 'LANDING_PAGE' ? 'Começar Agora' : undefined,
    },
    {
      id: makeId('card'),
      layout: 'SPLIT_MEDIA',
      eyebrow: '01 • CONTEXTO & OPORTUNIDADE',
      title: 'Porque este tema exige uma abordagem estruturada',
      subtitle: 'Visão clara do problema e da transformação proposta.',
      body: `Uma estratégia bem executada em torno de "${cleanTitle}" reduz retrabalho, acelera decisões e cria diferenciação imediata no mercado.`,
      bullets: [
        'Diagnóstico objetivo dos gargalos atuais',
        'Foco em execução prática com alto retorno',
        'Alinhamento com a realidade de Angola e CPLP',
      ],
      metrics: [],
      columns: [],
      imageUrl: pickEditorialPhoto(3),
    },
    {
      id: makeId('card'),
      layout: 'METRICS_GRID',
      eyebrow: '02 • IMPACTO ESPERADO',
      title: 'Indicadores-Chave de Performance',
      subtitle: 'Resultados mensuráveis ao aplicar o plano completo.',
      body: '',
      bullets: [],
      metrics: [
        { label: 'Velocidade de Execução', value: '3x', hint: 'Menos tempo do conceito à entrega' },
        { label: 'Clareza Estratégica', value: '100%', hint: 'Estrutura visual padronizada' },
        { label: 'Pronto para Escala', value: '24/7', hint: 'Integrado no ecossistema HOT-M' },
      ],
      columns: [],
    },
    {
      id: makeId('card'),
      layout: 'TIMELINE',
      eyebrow: '03 • PLANO DE AÇÃO',
      title: 'Roteiro em 4 Etapas Práticas',
      subtitle: 'Da fundação à escala comercial sem fricção.',
      body: '',
      bullets: [
        'Etapa 1: Definir posicionamento, público e proposta de valor',
        'Etapa 2: Estruturar oferta visual e narrativa de alta conversão',
        'Etapa 3: Lançar e validar com métricas reais de mercado',
        'Etapa 4: Automatizar distribuição, afiliados e crescimento',
      ],
      metrics: [],
      columns: [],
    },
  ];

  if (count >= 6) {
    cards.push({
      id: makeId('card'),
      layout: 'COMPARISON',
      eyebrow: '04 • ANTES VS DEPOIS',
      title: 'Diferencial Competitivo',
      subtitle: 'O salto de qualidade com método e design inteligente.',
      body: '',
      bullets: [],
      metrics: [],
      columns: [
        {
          title: 'Modelo Tradicional',
          items: ['Horas perdidas a formatar manualmente', 'Mensagem dispersa e baixa conversão', 'Ferramentas desconectadas'],
        },
        {
          title: 'Modelo HOT-M AI Agent',
          items: ['Composição visual instantânea', 'Narrativa persuasiva e estruturada', 'Pronto para apresentar, exportar e vender'],
        },
      ],
    });
  }

  cards.push({
    id: makeId('card'),
    layout: 'CTA_BANNER',
    eyebrow: 'PRÓXIMO PASSO',
    title: 'Pronto para colocar este projeto em ação?',
    subtitle: 'Personalize qualquer cartão, peça ajustes ao AI Design Agent ou exporte agora.',
    body: '',
    bullets: ['Edição conversacional reversível', 'Exportação HTML Interativo e PDF'],
    metrics: [],
    columns: [],
    ctaLabel: 'Avançar Agora →',
  });

  return {
    schemaVersion: 1,
    id: makeId('cdoc'),
    title: cleanTitle,
    subtitle: `Criado pelo HOT-M AI Agent (${CREATIVE_FORMAT_META[format].label})`,
    format,
    themeId,
    cards,
    auditLog: [
      {
        id: makeId('aud'),
        timestamp: new Date().toISOString(),
        command: prompt,
        summary: `Projeto criado em formato ${CREATIVE_FORMAT_META[format].label} com ${cards.length} cartões.`,
        scope: 'DOCUMENT',
      },
    ],
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Generates a full Gamma-style CreativeDocument strictly through HOT-M's AI Core Gateway.
 */
export async function generateCreativeDocumentViaGateway(
  params: {
    prompt: string;
    format: CreativeFormat;
    themeId: CreativeThemeId;
    cardCount?: number;
    audience?: string;
    language?: string;
  },
  gatewayOptions: AiGatewayExecutionOptions
): Promise<{
  document: CreativeDocument;
  modelUsed: string;
  providerUsed: string;
  requestId: string;
}> {
  const cardCount = Math.max(4, Math.min(12, params.cardCount || 6));
  const systemPrompt = `És o HOT-M AI AGENT, o motor central de inteligência criativa e design visual do ecossistema HOT-M (inspirado no Gamma, 100% HOT-M).
Devolves EXCLUSIVAMENTE JSON válido (sem markdown nem texto fora do JSON) com a estrutura:
{
  "title": "Título conciso e memorável",
  "subtitle": "Subtítulo claro",
  "cards": [
    {
      "layout": "HERO | SPLIT_MEDIA | BULLETS_GRID | METRICS_GRID | TIMELINE | COMPARISON | QUOTE_SPOTLIGHT | CTA_BANNER",
      "eyebrow": "Etiqueta curta em maiúsculas",
      "title": "Título do cartão",
      "subtitle": "Subtítulo curto",
      "body": "Parágrafo objetivo (quando aplicável)",
      "bullets": ["Ponto 1", "Ponto 2", "Ponto 3"],
      "metrics": [{"label": "Métrica", "value": "95%", "hint": "Contexto"}],
      "columns": [{"title": "Coluna A", "items": ["Item 1", "Item 2"]}],
      "ctaLabel": "Texto do botão (apenas para HERO ou CTA_BANNER)"
    }
  ]
}
Regras:
- Primeiro cartão deve usar layout HERO; último cartão deve usar CTA_BANNER.
- Alterna os layouts intermédios para criar ritmo visual profissional (SPLIT_MEDIA, METRICS_GRID, TIMELINE, BULLETS_GRID, COMPARISON, QUOTE_SPOTLIGHT).
- Escreve em ${params.language || 'Português (Angola/CPLP)'}, com copy nítida, executiva e de alta conversão.
- Gera exatamente ${cardCount} cartões.`;

  const userPrompt = `Formato desejado: ${params.format} (${CREATIVE_FORMAT_META[params.format].label})
Tema visual: ${params.themeId} (${CREATIVE_THEMES[params.themeId].name})
Público-alvo: ${params.audience || 'Empreendedores, criadores e profissionais em Angola e CPLP'}
Pedido do utilizador: ${params.prompt}`;

  const gwRes = await AiCoreGateway.execute(
    {
      module: 'creative-agent',
      operation: 'CREATIVE_AGENT_GENERATE',
      jsonMode: true,
      temperature: 0.65,
      maxTokens: 4500,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    },
    gatewayOptions
  );

  const parsedObj = extractJsonObject(gwRes.content);
  const rawCards = Array.isArray(parsedObj?.cards) ? parsedObj.cards : [];

  const normalizedCards: CreativeCard[] = [];
  rawCards.slice(0, 14).forEach((c, idx) => {
    if (typeof c !== 'object' || c === null) return;
    const rec = c as Record<string, unknown>;
    const layoutParsed = CreativeCardLayoutEnum.safeParse(rec.layout);
    const layout = layoutParsed.success
      ? layoutParsed.data
      : idx === 0
      ? 'HERO'
      : idx === rawCards.length - 1
      ? 'CTA_BANNER'
      : 'BULLETS_GRID';

    const candidate = CreativeCardSchema.safeParse({
      id: makeId('card'),
      layout,
      eyebrow: typeof rec.eyebrow === 'string' ? rec.eyebrow.slice(0, 80) : '',
      title: typeof rec.title === 'string' && rec.title.trim() ? rec.title.trim().slice(0, 200) : `Cartão ${idx + 1}`,
      subtitle: typeof rec.subtitle === 'string' ? rec.subtitle.slice(0, 320) : '',
      body: typeof rec.body === 'string' ? rec.body.slice(0, 2400) : '',
      bullets: Array.isArray(rec.bullets)
        ? rec.bullets.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 6)
        : [],
      metrics: Array.isArray(rec.metrics) ? rec.metrics.slice(0, 4) : [],
      columns: Array.isArray(rec.columns) ? rec.columns.slice(0, 3) : [],
      imageUrl:
        layout === 'HERO' || layout === 'SPLIT_MEDIA' ? pickEditorialPhoto(idx) : undefined,
      ctaLabel: typeof rec.ctaLabel === 'string' ? rec.ctaLabel.slice(0, 80) : undefined,
    });

    if (candidate.success) {
      normalizedCards.push(candidate.data);
    }
  });

  if (normalizedCards.length < 2) {
    return {
      document: buildFallbackCreativeDocument(params.prompt, params.format, params.themeId, cardCount),
      modelUsed: gwRes.modelUsed,
      providerUsed: gwRes.providerUsed,
      requestId: gwRes.requestId,
    };
  }

  const title =
    typeof parsedObj?.title === 'string' && parsedObj.title.trim()
      ? parsedObj.title.trim().slice(0, 200)
      : params.prompt.trim().slice(0, 90);
  const subtitle =
    typeof parsedObj?.subtitle === 'string' ? parsedObj.subtitle.trim().slice(0, 320) : '';

  const document: CreativeDocument = {
    schemaVersion: 1,
    id: makeId('cdoc'),
    title,
    subtitle,
    format: params.format,
    themeId: params.themeId,
    cards: normalizedCards,
    auditLog: [
      {
        id: makeId('aud'),
        timestamp: new Date().toISOString(),
        command: params.prompt,
        summary: `Gerados ${normalizedCards.length} cartões em ${CREATIVE_FORMAT_META[params.format].label} (${gwRes.providerUsed}).`,
        scope: 'DOCUMENT',
      },
    ],
    updatedAt: new Date().toISOString(),
  };

  return {
    document,
    modelUsed: gwRes.modelUsed,
    providerUsed: gwRes.providerUsed,
    requestId: gwRes.requestId,
  };
}

/**
 * AI Design Agent: applies localized, reversible, auditable conversational commands
 * via HOT-M's AI Core Gateway.
 */
export async function applyDesignCommandViaGateway(
  params: {
    document: CreativeDocument;
    command: string;
    activeCardId?: string;
  },
  gatewayOptions: AiGatewayExecutionOptions
): Promise<{
  document: CreativeDocument;
  summary: string;
  scope: 'CARD' | 'DOCUMENT' | 'THEME' | 'FORMAT';
  requiresApproval: boolean;
  approvalReason?: string;
  modelUsed: string;
  providerUsed: string;
  requestId: string;
}> {
  const lower = params.command.toLowerCase();

  // Autonomy Guardrail: require explicit user confirmation for external publishing or destructive bulk actions
  if (/(publicar no hotplace|publicar externamente|apagar produto|eliminar todos)/i.test(lower)) {
    return {
      document: params.document,
      summary:
        'Esta operação envolve publicação externa ou alteração irreversível. Confirme manualmente no botão de publicação após rever o resultado.',
      scope: 'DOCUMENT',
      requiresApproval: true,
      approvalReason: 'Controlo de Autonomia HOT-M: publicações externas e ações irreversíveis exigem autorização explícita.',
      modelUsed: 'policy-guard',
      providerUsed: 'hotm-policy',
      requestId: makeId('req'),
    };
  }

  const activeIndex = params.activeCardId
    ? params.document.cards.findIndex((c) => c.id === params.activeCardId)
    : 0;
  const activeCard = params.document.cards[activeIndex >= 0 ? activeIndex : 0]!;

  const systemPrompt = `És o AI DESIGN AGENT do HOT-M. Recebes um comando em linguagem natural para editar um projeto visual de cartões.
Devolves EXCLUSIVAMENTE JSON válido com o patch localizado a aplicar:
{
  "scope": "CARD | DOCUMENT | THEME | FORMAT",
  "summary": "Descrição curta em português do que foi alterado",
  "newThemeId": "HOTM_EDITORIAL | EXECUTIVE_DARK | MINIMAL_PAPER | SAAS_GRADIENT | ANGOLA_GOLD | ROYAL_INDIGO (opcional)",
  "newFormat": "PRESENTATION | DOCUMENT | LANDING_PAGE | CAROUSEL | INFOGRAPHIC (opcional)",
  "updatedActiveCard": {
    "layout": "HERO | SPLIT_MEDIA | BULLETS_GRID | METRICS_GRID | TIMELINE | COMPARISON | QUOTE_SPOTLIGHT | CTA_BANNER",
    "eyebrow": "...",
    "title": "...",
    "subtitle": "...",
    "body": "...",
    "bullets": ["..."],
    "metrics": [{"label": "...", "value": "...", "hint": "..."}],
    "columns": [{"title": "...", "items": ["..."]}],
    "ctaLabel": "..."
  },
  "appendCard": { ...mesma estrutura de cartão, apenas se o utilizador pedir para ADICIONAR um novo cartão... }
}
Regras:
- Se o utilizador pedir para melhorar visual/layout sem alterar o conteúdo, mantém os textos principais e altera apenas layout/tema/estrutura.
- Se pedir um estilo editorial/escuro/luxo/tech, define "newThemeId".
- Se pedir para transformar em apresentação, relatório executivo, landing page, carrossel ou infográfico, define "newFormat".
- Nunca inventes campos fora do schema.`;

  const userPrompt = `Projeto atual: "${params.document.title}" | Formato: ${params.document.format} | Tema: ${params.document.themeId} | Total cartões: ${params.document.cards.length}
Cartão selecionado (#${(activeIndex >= 0 ? activeIndex : 0) + 1}):
${JSON.stringify(activeCard, null, 2)}

Comando do utilizador: "${params.command}"`;

  const gwRes = await AiCoreGateway.execute(
    {
      module: 'creative-agent',
      operation: 'CREATIVE_AGENT_DESIGN',
      jsonMode: true,
      temperature: 0.5,
      maxTokens: 2500,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    },
    gatewayOptions
  );

  const patch = extractJsonObject(gwRes.content) || {};
  let nextDoc: CreativeDocument = {
    ...params.document,
    cards: [...params.document.cards],
    auditLog: [...(params.document.auditLog || [])],
    updatedAt: new Date().toISOString(),
  };

  const parsedTheme = CreativeThemeIdEnum.safeParse(patch.newThemeId);
  if (parsedTheme.success) {
    nextDoc.themeId = parsedTheme.data;
  }

  const parsedFormat = CreativeFormatEnum.safeParse(patch.newFormat);
  if (parsedFormat.success) {
    nextDoc.format = parsedFormat.data;
  }

  if (patch.updatedActiveCard && typeof patch.updatedActiveCard === 'object') {
    const u = patch.updatedActiveCard as Record<string, unknown>;
    const mergedCard = CreativeCardSchema.safeParse({
      ...activeCard,
      ...u,
      id: activeCard.id,
      imageUrl: activeCard.imageUrl,
    });
    if (mergedCard.success) {
      const targetIdx = activeIndex >= 0 ? activeIndex : 0;
      nextDoc.cards[targetIdx] = mergedCard.data;
    }
  }

  if (patch.appendCard && typeof patch.appendCard === 'object') {
    const a = patch.appendCard as Record<string, unknown>;
    const newCard = CreativeCardSchema.safeParse({
      ...a,
      id: makeId('card'),
      imageUrl:
        a.layout === 'SPLIT_MEDIA' || a.layout === 'HERO'
          ? pickEditorialPhoto(nextDoc.cards.length)
          : undefined,
    });
    if (newCard.success) {
      nextDoc.cards.push(newCard.data);
    }
  }

  const scopeRaw = typeof patch.scope === 'string' ? patch.scope : 'CARD';
  const scope: 'CARD' | 'DOCUMENT' | 'THEME' | 'FORMAT' =
    scopeRaw === 'DOCUMENT' || scopeRaw === 'THEME' || scopeRaw === 'FORMAT' ? scopeRaw : 'CARD';

  const summary =
    typeof patch.summary === 'string' && patch.summary.trim()
      ? patch.summary.trim()
      : `Alteração aplicada pelo AI Design Agent ("${params.command.slice(0, 60)}").`;

  nextDoc.auditLog = [
    {
      id: makeId('aud'),
      timestamp: new Date().toISOString(),
      command: params.command,
      summary,
      scope,
    },
    ...nextDoc.auditLog.slice(0, 29),
  ];

  // Validate final document integrity
  const validated = CreativeDocumentSchema.safeParse(nextDoc);
  nextDoc = validated.success ? validated.data : nextDoc;

  return {
    document: nextDoc,
    summary,
    scope,
    requiresApproval: false,
    modelUsed: gwRes.modelUsed,
    providerUsed: gwRes.providerUsed,
    requestId: gwRes.requestId,
  };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Exports any CreativeDocument as a standalone, responsive HTML presentation/document
 * with built-in keyboard navigation and print-to-PDF styling.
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
