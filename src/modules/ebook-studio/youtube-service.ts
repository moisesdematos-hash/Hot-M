import { z } from 'zod';
import { callGroqChatWithFailover, type GroqChatOptions } from '@/core/ai/groq-client';
import { getEditorialTheme } from './themes';
import { nextEditorialId } from './adapter';
import { recommendEditorialTheme } from './visual-composer';
import { renumberChapters } from './document-operations';
import type {
  EditorialBlock,
  EditorialDocumentV2,
  EditorialSection,
  EditorialThemeId,
} from './types';

export type YouTubeCreationMode = 'ORIGINAL_INSPIRATION' | 'CONTENT_CONVERSION';

export interface YouTubeVideoMetadata {
  videoId: string;
  url: string;
  title: string;
  channelName: string;
  thumbnailUrl: string;
}

export interface YouTubeTranscriptSegment {
  startSeconds: number;
  timestamp: string;
  text: string;
}

export interface OriginalTitleSuggestion {
  title: string;
  subtitle: string;
  editorialPromise: string;
  targetAudience: string;
}

export interface OriginalChapterPlan {
  id: string;
  title: string;
  focus: string;
  pedagogicalGoal: string;
}

/**
 * MODO 1 — Inspiração 100% Original Blueprint (Steps 1–4 before User Approval in Step 5)
 */
export interface YouTubeOriginalInspirationBlueprint {
  sourceVideo: YouTubeVideoMetadata;
  thematicAnalysis: {
    centralTheme: string;
    mainIdea: string;
    knowledgeArea: string;
    problemAddressed: string;
    potentialAudience: string;
  };
  originalConcept: {
    uniqueAngle: string;
    editorialObjective: string;
    valueProposition: string;
    targetAudience: string;
    differentiatingApproach: string;
    recommendedThemeId: EditorialThemeId;
    recommendedThemeReason: string;
  };
  titleOptions: OriginalTitleSuggestion[];
  proposedOutline: OriginalChapterPlan[];
  generatedBy: 'AI' | 'HEURISTIC';
}

/**
 * Extracts canonical 11-char YouTube Video ID from watch, youtu.be, shorts, live or embed URLs.
 */
export function extractYouTubeVideoId(rawUrl: string): string | null {
  const input = (rawUrl || '').trim();
  if (!input) return null;

  if (/^[a-zA-Z0-9_-]{11}$/.test(input)) return input;

  try {
    const parsed = new URL(input.startsWith('http') ? input : `https://${input}`);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();

    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0];
      return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }

    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      const vParam = parsed.searchParams.get('v');
      if (vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)) return vParam;

      const parts = parsed.pathname.split('/').filter(Boolean);
      if (parts.length >= 2 && ['shorts', 'embed', 'live', 'v'].includes(parts[0]!)) {
        const id = parts[1];
        return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
      }
    }
  } catch {
    return null;
  }

  return null;
}

export function formatTimestamp(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Fetches public YouTube metadata via official oEmbed (no API key required).
 */
export async function fetchYouTubeMetadata(videoId: string): Promise<YouTubeVideoMetadata> {
  const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const fallback: YouTubeVideoMetadata = {
    videoId,
    url: canonicalUrl,
    title: `Vídeo YouTube (${videoId})`,
    channelName: 'Canal YouTube',
    thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
  };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`,
        { signal: controller.signal }
      );
      if (!res.ok) return fallback;
      const data = (await res.json()) as {
        title?: string;
        author_name?: string;
        thumbnail_url?: string;
      };
      return {
        videoId,
        url: canonicalUrl,
        title: data.title?.trim() || fallback.title,
        channelName: data.author_name?.trim() || fallback.channelName,
        thumbnailUrl: data.thumbnail_url?.trim() || fallback.thumbnailUrl,
      };
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return fallback;
  }
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)));
}

export class InvalidTranscriptTimestampError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidTranscriptTimestampError';
  }
}

function selectPreferredCaptionTrack(
  tracks: Array<{ baseUrl?: string; languageCode?: string }>,
  preferredLanguage?: string
): { baseUrl?: string; languageCode?: string } | undefined {
  const validTracks = tracks.filter((t) => Boolean(t?.baseUrl));
  if (validTracks.length === 0) return undefined;

  const normalizedPref = (preferredLanguage || '').trim().toLowerCase();
  if (normalizedPref) {
    const baseLang = normalizedPref.split('-')[0] || normalizedPref;

    const exactMatch = validTracks.find(
      (t) => (t.languageCode || '').trim().toLowerCase() === normalizedPref
    );
    if (exactMatch) return exactMatch;

    const baseMatch = validTracks.find((t) => {
      const code = (t.languageCode || '').trim().toLowerCase();
      return code === baseLang || code.startsWith(`${baseLang}-`);
    });
    if (baseMatch) return baseMatch;
  }

  // Fallback determinístico quando o idioma preferido não é fornecido ou não está disponível:
  // 1) Português (pt/pt-*), 2) Inglês (en/en-*), 3) primeira faixa disponível.
  const ptFallback = validTracks.find((t) => {
    const code = (t.languageCode || '').trim().toLowerCase();
    return code === 'pt' || code.startsWith('pt-');
  });
  if (ptFallback) return ptFallback;

  const enFallback = validTracks.find((t) => {
    const code = (t.languageCode || '').trim().toLowerCase();
    return code === 'en' || code.startsWith('en-');
  });
  if (enFallback) return enFallback;

  return validTracks[0];
}

/**
 * Attempts zero-cost caption extraction for Mode 2 (Authorized Content Conversion).
 * Gracefully returns empty array if captions are disabled or blocked on cloud IPs
 * so the UI can seamlessly show the 1-click manual transcript paste box.
 */
export async function tryFetchYouTubeTranscript(
  videoId: string,
  preferredLanguage?: string
): Promise<YouTubeTranscriptSegment[]> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    try {
      const watchRes = await fetch(`https://www.youtube.com/watch?v=${videoId}`, {
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          'Accept-Language': 'pt-PT,pt;q=0.9,en;q=0.8',
        },
      });
      if (!watchRes.ok) return [];
      const html = await watchRes.text();

      const trackMatch = html.match(/"captionTracks":(\[[\s\S]*?\])/);
      if (!trackMatch?.[1]) return [];

      const tracks = JSON.parse(trackMatch[1]) as Array<{
        baseUrl?: string;
        languageCode?: string;
      }>;
      if (!Array.isArray(tracks) || tracks.length === 0) return [];

      const preferred = selectPreferredCaptionTrack(tracks, preferredLanguage);
      if (!preferred?.baseUrl) return [];

      const xmlRes = await fetch(preferred.baseUrl, { signal: controller.signal });
      if (!xmlRes.ok) return [];
      const xml = await xmlRes.text();

      const segments: YouTubeTranscriptSegment[] = [];
      const regex = /<text\s+start="([\d.]+)"[^>]*>([\s\S]*?)<\/text>/g;
      let m: RegExpExecArray | null;
      while ((m = regex.exec(xml)) !== null) {
        const start = Number(m[1] || 0);
        const text = decodeHtmlEntities((m[2] || '').replace(/<[^>]+>/g, ' '))
          .replace(/\s+/g, ' ')
          .trim();
        if (text) {
          segments.push({
            startSeconds: start,
            timestamp: formatTimestamp(start),
            text,
          });
        }
      }
      return segments;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return [];
  }
}

function buildHeuristicOriginalBlueprint(
  meta: YouTubeVideoMetadata,
  topicHint: string,
  chaptersCount: number
): YouTubeOriginalInspirationBlueprint {
  const cleanTopic = (topicHint || meta.title).replace(/[\[\]|#]+/g, ' ').trim();
  const themeRec = recommendEditorialTheme(cleanTopic);

  return {
    sourceVideo: meta,
    thematicAnalysis: {
      centralTheme: cleanTopic,
      mainIdea: `Explorar de forma estruturada e independente os princípios práticos de ${cleanTopic}.`,
      knowledgeArea: 'Desenvolvimento Prático & Especialização',
      problemAddressed: `Falta de um método organizado, profundo e aplicável passo a passo sobre ${cleanTopic}.`,
      potentialAudience: `Profissionais, empreendedores e leitores que buscam domínio prático em ${cleanTopic}.`,
    },
    originalConcept: {
      uniqueAngle: `Abordagem editorial independente orientada a resultados mensuráveis e aplicação imediata em ${cleanTopic}.`,
      editorialObjective: `Capacitar o leitor a sair da teoria dispersa para uma execução estruturada em ${cleanTopic}.`,
      valueProposition: `Um manual completo com frameworks próprios, exercícios guiados e plano de ação de 30 dias.`,
      targetAudience: `Leitores exigentes em Angola e na CPLP interessados em dominar ${cleanTopic}.`,
      differentiatingApproach: `Estrutura pedagógica progressiva com estudos de caso originais, tabelas de decisão e checklists.`,
      recommendedThemeId: themeRec.themeId,
      recommendedThemeReason: themeRec.reason,
    },
    titleOptions: [
      {
        title: `${cleanTopic}: O Manual Prático Definitivo`,
        subtitle: 'Do conceito à execução consistente com método próprio e casos reais',
        editorialPromise: 'Domine os fundamentos e aplique estratégias claras já na primeira semana.',
        targetAudience: 'Iniciantes ambiciosos e profissionais em transição',
      },
      {
        title: `Arquitetura Moderna de ${cleanTopic}`,
        subtitle: 'Frameworks, decisões estratégicas e exercícios para resultados reais',
        editorialPromise: 'Transforme conhecimento solto num sistema replicável de alta performance.',
        targetAudience: 'Gestores, criadores e empreendedores digitais',
      },
      {
        title: `Guia Editorial Completo de ${cleanTopic}`,
        subtitle: 'Tudo o que precisa de saber para evitar erros comuns e acelerar resultados',
        editorialPromise: 'Roteiro direto ao ponto com checklists, métricas e plano de ação.',
        targetAudience: 'Leitores práticos que valorizam clareza e profundidade',
      },
    ],
    proposedOutline: Array.from({ length: chaptersCount }, (_, i) => ({
      id: nextEditorialId('chp'),
      title:
        i === 0
          ? `Fundamentos e Mentalidade Estratégica em ${cleanTopic}`
          : i === chaptersCount - 1
          ? `Plano de Ação de 30 Dias e Evolução Contínua`
          : `Pilar ${i + 1}: Metodologia Aplicada e Ferramentas Práticas`,
      focus: `Desenvolvimento original do pilar ${i + 1} com exemplos inéditos e checklist prático.`,
      pedagogicalGoal: `Permitir ao leitor executar com autonomia a etapa ${i + 1}.`,
    })),
    generatedBy: 'HEURISTIC',
  };
}

const aiYouTubeBlueprintResponseSchema = z.object({
  thematicAnalysis: z.object({
    centralTheme: z.string().trim().min(1),
    mainIdea: z.string().trim().min(1),
    knowledgeArea: z.string().trim().min(1),
    problemAddressed: z.string().trim().min(1),
    potentialAudience: z.string().trim().min(1),
  }),
  originalConcept: z.object({
    uniqueAngle: z.string().trim().min(1),
    editorialObjective: z.string().trim().min(1),
    valueProposition: z.string().trim().min(1),
    targetAudience: z.string().trim().min(1),
    differentiatingApproach: z.string().trim().min(1),
  }),
  titleOptions: z
    .array(
      z.object({
        title: z.string().trim().min(1),
        subtitle: z.string().trim().min(1),
        editorialPromise: z.string().trim().min(1),
        targetAudience: z.string().trim().min(1),
      })
    )
    .length(3),
  proposedOutline: z
    .array(
      z.object({
        title: z.string().trim().min(1),
        focus: z.string().trim().min(1),
        pedagogicalGoal: z.string().trim().min(1),
      })
    )
    .min(4)
    .max(12),
});

type ValidatedYouTubeBlueprintPayload = z.infer<typeof aiYouTubeBlueprintResponseSchema>;

/**
 * Isola estritamente o parsing e a validação estrutural da resposta LLM.
 * Exige exactamente 3 títulos válidos e o número exacto de capítulos solicitado.
 * Retorna null apenas para resposta vazia, JSON inválido ou estrutura/quantidades inválidas.
 */
function parseAndValidateYouTubeBlueprint(
  content: string | null | undefined,
  expectedChaptersCount: number
): ValidatedYouTubeBlueprintPayload | null {
  if (typeof content !== 'string' || !content.trim()) {
    return null;
  }

  let rawParsed: unknown;
  try {
    rawParsed = JSON.parse(content);
  } catch {
    return null;
  }

  const validated = aiYouTubeBlueprintResponseSchema.safeParse(rawParsed);
  if (!validated.success) {
    return null;
  }

  if (validated.data.proposedOutline.length !== expectedChaptersCount) {
    return null;
  }

  return validated.data;
}

/**
 * MODO 1 — INSPIRAÇÃO 100% ORIGINAL
 * Analyzes ONLY the topic/theme of the video (NEVER uses transcript as rewrite source)
 * to create an independent editorial concept, 3 original titles, and a brand-new outline.
 */
export async function generateOriginalInspirationFromYouTube(
  params: {
    meta: YouTubeVideoMetadata;
    topicHint?: string;
    language?: 'pt-AO' | 'pt-PT' | 'en' | 'fr' | 'es';
    chaptersCount?: number;
    regenerateTitlesOnly?: boolean;
  },
  options?: {
    executeLlm?: (options: GroqChatOptions) => Promise<{ content: string } | null>;
  }
): Promise<YouTubeOriginalInspirationBlueprint> {
  const language = params.language || 'pt-AO';
  const chaptersCount = Math.min(12, Math.max(4, params.chaptersCount || 6));
  const themeAnchor = (params.topicHint?.trim() || params.meta.title).slice(0, 220);
  const themeRec = recommendEditorialTheme(themeAnchor);

  const llmOptions: GroqChatOptions = {
    jsonMode: true,
    temperature: params.regenerateTitlesOnly ? 0.85 : 0.7,
    maxTokens: 2200,
    messages: [
      {
        role: 'system',
        content: `És um Diretor Editorial Sénior especializado em criar obras 100% ORIGINAIS.
REGRAS ABSOLUTAS DE ORIGINALIDADE:
1. O título do vídeo serve APENAS para identificar a área temática e o problema geral.
2. NÃO reescrevas nem imites o vídeo, o canal ou o apresentador.
3. Cria um conceito editorial INÉDITO com ângulo próprio, 3 títulos comerciais originais e um índice pedagógico completamente novo.
4. Responde estritamente em JSON válido no idioma "${language}".`,
      },
      {
        role: 'user',
        content: `Tema identificado para inspiração (NÃO copiar estrutura nem texto): "${themeAnchor}".
Número de capítulos desejado: ${chaptersCount}.

Retorna exatamente este JSON:
{
  "thematicAnalysis": {
    "centralTheme": "Tema central em 1 frase",
    "mainIdea": "Ideia principal por detrás desta necessidade",
    "knowledgeArea": "Área de conhecimento",
    "problemAddressed": "Problema ou dor que o público enfrenta",
    "potentialAudience": "Quem tem interesse neste tema"
  },
  "originalConcept": {
    "uniqueAngle": "Ângulo editorial inédito e diferenciador",
    "editorialObjective": "Objetivo concreto do livro",
    "valueProposition": "Por que este livro vale muito mais do que conteúdo solto",
    "targetAudience": "Público-alvo bem definido",
    "differentiatingApproach": "O que torna esta abordagem única"
  },
  "titleOptions": [
    { "title": "Título Original 1", "subtitle": "Subtítulo 1", "editorialPromise": "Promessa 1", "targetAudience": "Público 1" },
    { "title": "Título Original 2", "subtitle": "Subtítulo 2", "editorialPromise": "Promessa 2", "targetAudience": "Público 2" },
    { "title": "Título Original 3", "subtitle": "Subtítulo 3", "editorialPromise": "Promessa 3", "targetAudience": "Público 3" }
  ],
  "proposedOutline": [
    { "title": "Título pedagógico do capítulo", "focus": "O que será aprofundado originalmente", "pedagogicalGoal": "Competência prática adquirida" }
  ]
}`,
      },
    ],
  };

  let completion: { content: string } | null = null;
  if (options?.executeLlm) {
    // Caminho Gateway: NÃO absorve erros de segurança, autorização, política ou internos
    completion = await options.executeLlm(llmOptions);
  } else {
    try {
      completion = await callGroqChatWithFailover(llmOptions);
    } catch {
      completion = null;
    }
  }

  // Isolamento estrito: apenas parsing e validação estrutural/quantitativa do JSON LLM podem acionar fallback.
  // Erros internos na construção do blueprint propagam-se sem fallback silencioso.
  const parsed = parseAndValidateYouTubeBlueprint(completion?.content, chaptersCount);
  if (parsed) {
    return {
      sourceVideo: params.meta,
      thematicAnalysis: parsed.thematicAnalysis,
      originalConcept: {
        ...parsed.originalConcept,
        recommendedThemeId: themeRec.themeId,
        recommendedThemeReason: themeRec.reason,
      },
      titleOptions: parsed.titleOptions,
      proposedOutline: parsed.proposedOutline.map((ch) => ({
        id: nextEditorialId('chp'),
        title: ch.title,
        focus: ch.focus,
        pedagogicalGoal: ch.pedagogicalGoal,
      })),
      generatedBy: 'AI',
    };
  }

  return buildHeuristicOriginalBlueprint(params.meta, themeAnchor, chaptersCount);
}

/**
 * MODO 1 — ETAPA 5 → ETAPA 6:
 * Converts the USER-APPROVED concept, chosen title, and edited outline into a clean
 * EditorialDocumentV2 ready for 100% original chapter writing (zero video transcript).
 */
export function buildOriginalDocumentFromApprovedBlueprint(params: {
  title: string;
  subtitle: string;
  authorName: string;
  objective: string;
  targetAudience: string;
  centralTheme: string;
  uniqueAngle: string;
  themeId: EditorialThemeId;
  language: 'pt-AO' | 'pt-PT' | 'en' | 'fr' | 'es';
  outline: OriginalChapterPlan[];
}): EditorialDocumentV2 {
  const theme = getEditorialTheme(params.themeId);
  const title = params.title.trim() || 'Obra Editorial Original';
  const authorName = params.authorName.trim() || 'HOT-M Academy';

  const sections: EditorialSection[] = [
    {
      id: nextEditorialId('sec'),
      type: 'TITLE_PAGE',
      title: 'Página de Rosto',
      enabled: true,
      startOnNewPage: true,
      keyTakeaways: [],
      blocks: [
        {
          id: nextEditorialId('p'),
          type: 'paragraph',
          text: `${title} — ${params.subtitle}`,
        },
      ],
    },
    {
      id: nextEditorialId('sec'),
      type: 'COPYRIGHT',
      title: 'Direitos Autorais',
      enabled: true,
      startOnNewPage: true,
      keyTakeaways: [],
      blocks: [
        {
          id: nextEditorialId('p'),
          type: 'paragraph',
          text: `© ${new Date().getFullYear()} ${authorName}. Obra original criada no Estúdio Editorial HOT-M. Todos os direitos reservados.`,
        },
      ],
    },
    {
      id: nextEditorialId('sec'),
      type: 'INTRODUCTION',
      title: 'Introdução',
      enabled: true,
      startOnNewPage: true,
      keyTakeaways: [],
      blocks: [
        {
          id: nextEditorialId('p'),
          type: 'paragraph',
          text: `${params.objective} ${params.uniqueAngle}`,
          dropCap: theme.typography.dropCapEnabled,
        },
      ],
    },
    ...params.outline.map((item, idx): EditorialSection => ({
      id: nextEditorialId('sec'),
      type: 'CHAPTER',
      number: idx + 1,
      title: item.title,
      focus: `${item.focus} Objetivo pedagógico: ${item.pedagogicalGoal}`.trim(),
      enabled: true,
      startOnNewPage: true,
      keyTakeaways: item.pedagogicalGoal ? [item.pedagogicalGoal] : [],
      blocks: [
        {
          id: nextEditorialId('p'),
          type: 'paragraph',
          text: `Capítulo aprovado e pronto para redação original profunda na Etapa 4 (Foco: ${item.focus || item.title}).`,
        },
      ],
    })),
    {
      id: nextEditorialId('sec'),
      type: 'CONCLUSION',
      title: 'Conclusão & Plano de Ação',
      enabled: true,
      startOnNewPage: true,
      keyTakeaways: [],
      blocks: [
        {
          id: nextEditorialId('p'),
          type: 'paragraph',
          text: 'Consolide os aprendizados centrais desta obra original e execute o primeiro passo ainda hoje.',
        },
      ],
    },
    {
      id: nextEditorialId('sec'),
      type: 'ABOUT_AUTHOR',
      title: 'Sobre o Autor',
      enabled: true,
      startOnNewPage: true,
      keyTakeaways: [],
      blocks: [
        {
          id: nextEditorialId('p'),
          type: 'paragraph',
          text: `${authorName} é autor e produtor digital na plataforma HOT-M.`,
        },
      ],
    },
  ];

  return {
    schemaVersion: 2,
    creationMode: 'YOUTUBE',
    title,
    subtitle: params.subtitle,
    topic: params.centralTheme || title,
    objective: params.objective,
    targetAudience: params.targetAudience,
    authorName,
    authorBio: '',
    language: params.language,
    tone: 'Editorial original, profundo e prático',
    themeId: params.themeId,
    cover: {
      layout: theme.defaultCoverLayout,
      badgeText: 'EDIÇÃO ORIGINAL',
      title,
      subtitle: params.subtitle,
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
      headerText: title,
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
        label: 'Estrutura Original Aprovada (Modo 1)',
        wordCount: 0,
        sectionCount: sections.length,
      },
    ],
    updatedAt: new Date().toISOString(),
  };
}

function parseStrictTimestampToken(token: string): number | null {
  const match = token.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!match) return null;

  if (match[3] !== undefined) {
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    const seconds = Number(match[3]);
    if (hours < 0 || minutes < 0 || minutes > 59 || seconds < 0 || seconds > 59) {
      return null;
    }
    return hours * 3600 + minutes * 60 + seconds;
  }

  const minutes = Number(match[1]);
  const seconds = Number(match[2]);
  if (minutes < 0 || minutes > 59 || seconds < 0 || seconds > 59) {
    return null;
  }
  return minutes * 60 + seconds;
}

/**
 * Parses a pasted transcript (with optional timestamps like "02:15 Texto...", "[02:15] Texto...",
 * "01:02:15 Texto..." or plain text without timestamps) into clean timestamped segments.
 * Rejects malformed or out-of-range timestamps explicitly instead of coercing them to 00:00.
 */
export function parseManualTranscriptText(rawText: string): YouTubeTranscriptSegment[] {
  const lines = (rawText || '').replace(/\r\n/g, '\n').split('\n');
  const segments: YouTubeTranscriptSegment[] = [];
  let currentSec = 0;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Caso 1: Linha inicia com '[' (ex: [02:15], [01:02:15], ou timestamp malformado entre parênteses rectos)
    if (line.startsWith('[')) {
      const bracketMatch = line.match(/^\[([^\]]*)\](?:\s+(.*)|\s*)$/);
      if (!bracketMatch) {
        if (/^\[[^\s]*[:\d-]/.test(line)) {
          throw new InvalidTranscriptTimestampError(
            'Timestamp inválido na transcrição manual. Utilize o formato MM:SS ou HH:MM:SS (ex: [02:15]).'
          );
        }
      } else {
        const inner = bracketMatch[1]!.trim();
        const looksLikeTimestamp = /[:\d]/.test(inner) && (/^[-+\d:a-zA-Z]+$/.test(inner) || inner.includes(':'));
        if (looksLikeTimestamp) {
          const parsedSec = parseStrictTimestampToken(inner);
          if (parsedSec === null) {
            throw new InvalidTranscriptTimestampError(
              'Timestamp inválido na transcrição manual. Utilize o formato MM:SS ou HH:MM:SS (minutos e segundos entre 00 e 59).'
            );
          }
          currentSec = parsedSec;
          const rest = (bracketMatch[2] || '').trim();
          if (rest) {
            segments.push({
              startSeconds: currentSec,
              timestamp: formatTimestamp(currentSec),
              text: rest,
            });
          }
          continue;
        }
      }
    }

    // Caso 2: Primeiro token aparenta ser um timestamp sem parênteses rectos (ex: 02:15, 01:02:15, 99:99, -01:20, 02:ab)
    const spaceIdx = line.search(/\s/);
    const firstToken = spaceIdx === -1 ? line : line.slice(0, spaceIdx);
    const restOfLine = spaceIdx === -1 ? '' : line.slice(spaceIdx).trim();

    const looksLikeBareTimestamp =
      firstToken.includes(':') &&
      /^(?:[-+]?\d+:|:\d+|\[)/.test(firstToken);

    if (looksLikeBareTimestamp) {
      const parsedSec = parseStrictTimestampToken(firstToken);
      if (parsedSec === null) {
        throw new InvalidTranscriptTimestampError(
          'Timestamp inválido na transcrição manual. Utilize o formato MM:SS ou HH:MM:SS (minutos e segundos entre 00 e 59).'
        );
      }
      currentSec = parsedSec;
      if (restOfLine) {
        segments.push({
          startSeconds: currentSec,
          timestamp: formatTimestamp(currentSec),
          text: restOfLine,
        });
      }
      continue;
    }

    // Caso 3: Texto simples sem timestamp (comportamento determinístico de incremento de 20s)
    segments.push({
      startSeconds: currentSec,
      timestamp: formatTimestamp(currentSec),
      text: line,
    });
    currentSec += 20;
  }

  return segments;
}

/**
 * MODO 2 — CONVERSÃO DE CONTEÚDO AUTORIZADO
 * Organizes authorized video transcript into structured thematic chapters,
 * preserving timestamp references, source links, summaries, exercises, and
 * clearly distinguishing source content from editorial additions.
 */
export function buildConversionDocumentFromTranscript(params: {
  meta: YouTubeVideoMetadata;
  segments: YouTubeTranscriptSegment[];
  authorName?: string;
  language?: 'pt-AO' | 'pt-PT' | 'en' | 'fr' | 'es';
  chaptersCount?: number;
  includeThumbnailInCover?: boolean;
}): EditorialDocumentV2 {
  const themeRec = recommendEditorialTheme(params.meta.title);
  const theme = getEditorialTheme(themeRec.themeId);
  const authorName = params.authorName?.trim() || params.meta.channelName || 'HOT-M Academy';
  const targetChapters = Math.min(10, Math.max(2, params.chaptersCount || 5));

  const segs = params.segments.length > 0
    ? params.segments
    : [{ startSeconds: 0, timestamp: '00:00', text: params.meta.title }];

  const chunkSize = Math.max(1, Math.ceil(segs.length / targetChapters));
  const chapterSections: EditorialSection[] = [];

  for (let i = 0; i < segs.length; i += chunkSize) {
    const slice = segs.slice(i, i + chunkSize);
    const chNum = chapterSections.length + 1;
    const startTs = slice[0]?.timestamp || '00:00';
    const endTs = slice[slice.length - 1]?.timestamp || startTs;
    const joinedText = slice.map((s) => s.text).join(' ').replace(/\s+/g, ' ').trim();

    // Split into clean readable paragraphs (~90 words each)
    const words = joinedText.split(/\s+/).filter(Boolean);
    const paragraphs: string[] = [];
    for (let w = 0; w < words.length; w += 95) {
      paragraphs.push(words.slice(w, w + 95).join(' '));
    }

    const blocks: EditorialBlock[] = [
      {
        id: nextEditorialId('cal'),
        type: 'callout',
        tone: 'example',
        title: `Conteúdo da Fonte Original (${startTs} – ${endTs})`,
        text: `Secção organizada a partir da transcrição autorizada do vídeo "${params.meta.title}" no intervalo [${startTs} – ${endTs}].`,
      },
      ...paragraphs.map(
        (p): EditorialBlock => ({
          id: nextEditorialId('p'),
          type: 'paragraph',
          text: p,
        })
      ),
      {
        id: nextEditorialId('ex'),
        type: 'exercise',
        title: `Complemento Editorial — Aplicação Prática (Cap. ${chNum})`,
        prompt:
          '[Informação Adicional Editorial] Utilize os pontos apresentados neste bloco do vídeo para aplicar na sua realidade:',
        steps: [
          `Reveja o trecho [${startTs} – ${endTs}] e anote a principal decisão prática.`,
          'Identifique 1 ação imediata que pode executar hoje.',
          'Registe o resultado esperado antes de avançar para o próximo capítulo.',
        ],
      },
    ];

    chapterSections.push({
      id: nextEditorialId('sec'),
      type: 'CHAPTER',
      number: chNum,
      title: `Parte ${chNum} — Desenvolvimento Temático [${startTs}]`,
      enabled: true,
      startOnNewPage: true,
      keyTakeaways: [
        `Trecho de referência na fonte original: ${startTs} – ${endTs}`,
        'Inclui complemento editorial com exercício de aplicação',
      ],
      blocks,
    });
  }

  const sections: EditorialSection[] = [
    {
      id: nextEditorialId('sec'),
      type: 'TITLE_PAGE',
      title: 'Página de Rosto',
      enabled: true,
      startOnNewPage: true,
      keyTakeaways: [],
      blocks: [
        {
          id: nextEditorialId('p'),
          type: 'paragraph',
          text: `${params.meta.title} — Edição Editorial Organizada (${authorName})`,
        },
      ],
    },
    {
      id: nextEditorialId('sec'),
      type: 'INTRODUCTION',
      title: 'Introdução & Nota Metodológica',
      enabled: true,
      startOnNewPage: true,
      keyTakeaways: [],
      blocks: [
        {
          id: nextEditorialId('p'),
          type: 'paragraph',
          text: `Este eBook foi organizado a partir do conteúdo autorizado do vídeo "${params.meta.title}" (${params.meta.channelName}), estruturado em capítulos com referências temporais [MM:SS] e complementos editoriais claramente identificados.`,
        },
      ],
    },
    ...chapterSections,
    {
      id: nextEditorialId('sec'),
      type: 'REFERENCES',
      title: 'Referências & Fonte Original',
      enabled: true,
      startOnNewPage: true,
      keyTakeaways: [],
      blocks: [
        {
          id: nextEditorialId('list'),
          type: 'list',
          ordered: false,
          items: [
            `Vídeo Original Autorizado: ${params.meta.title} — ${params.meta.channelName}`,
            `Link Oficial da Fonte: ${params.meta.url}`,
            `Nota Editorial: Blocos marcados como "Complemento Editorial" correspondem a sínteses e exercícios adicionais criados no Estúdio Editorial HOT-M.`,
          ],
        },
      ],
    },
  ];

  return {
    schemaVersion: 2,
    creationMode: 'YOUTUBE',
    title: params.meta.title,
    subtitle: `Guia estruturado com referências temporais • ${params.meta.channelName}`,
    topic: params.meta.title,
    objective: `Organizar em formato editorial o conteúdo autorizado de "${params.meta.title}".`,
    targetAudience: 'Leitores e alunos que acompanham o conteúdo do autor',
    authorName,
    authorBio: '',
    language: params.language || 'pt-AO',
    tone: 'Didático e estruturado',
    themeId: themeRec.themeId,
    cover: {
      layout: theme.defaultCoverLayout,
      badgeText: 'EDIÇÃO BASEADA EM VÍDEO AUTORIZADO',
      title: params.meta.title,
      subtitle: `Edição organizada com referências temporais • ${params.meta.channelName}`,
      authorName,
      publisherLabel: 'HOT-M Editorial Studio',
      imageUrl: params.includeThumbnailInCover ? params.meta.thumbnailUrl : undefined,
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
      headerText: params.meta.title,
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
        label: 'Convertido de Vídeo Autorizado (Modo 2)',
        wordCount: 0,
        sectionCount: sections.length,
      },
    ],
    updatedAt: new Date().toISOString(),
  };
}
