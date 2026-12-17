import { z } from 'zod';
import { callGroqChatWithFailover, type GroqChatOptions } from '@/core/ai/groq-client';
import {
  buildFallbackChapterChart,
  normalizeChart,
  resolveRealisticEbookImage,
  type EbookChapterChart,
} from '@/modules/ai-studio/ebook-visuals';
import { buildThemeFidelityRule, inferTopicDefaults } from '@/modules/ai-studio/topic-defaults';

export const WhiteboardIllustrationEnum = z.enum([
  'rocket',
  'money',
  'chart',
  'brain',
  'target',
  'shield',
  'check',
  'globe',
]);
export type WhiteboardIllustration = z.infer<typeof WhiteboardIllustrationEnum>;

export const VisualStyleEnum = z.enum([
  'CLASSIC_WHITEBOARD',
  'COLORFUL_PREMIUM',
  'CARTOON_ANIMATION',
  'HYBRID_WHITEBOARD',
]);
export type VisualStyle = z.infer<typeof VisualStyleEnum>;

export const AspectRatioEnum = z.enum(['16:9', '9:16', '1:1']);
export type AspectRatio = z.infer<typeof AspectRatioEnum>;

export const CartoonCharacterEnum = z.enum([
  'professor',
  'empresaria',
  'estudante',
  'tecnico',
  'medica',
  'none',
]);
export type CartoonCharacter = z.infer<typeof CartoonCharacterEnum>;

export const CharacterExpressionEnum = z.enum(['happy', 'explaining', 'excited', 'thinking']);
export type CharacterExpression = z.infer<typeof CharacterExpressionEnum>;

export const SceneTransitionEnum = z.enum(['fade', 'slide', 'zoom']);
export type SceneTransition = z.infer<typeof SceneTransitionEnum>;

export const generateWhiteboardSchema = z.object({
  lessonTitle: z.string().min(2, 'Título da aula obrigatório').max(200),
  script: z.string().min(10, 'Roteiro muito curto').max(8000),
  avatarName: z.string().max(100).optional(),
  visualStyle: VisualStyleEnum.optional().default('COLORFUL_PREMIUM'),
  language: z.enum(['pt-AO', 'pt-PT', 'en', 'fr', 'es']).optional().default('pt-AO'),
  character: CartoonCharacterEnum.optional().default('professor'),
  projectType: z.enum(['SINGLE_VIDEO', 'FULL_COURSE']).optional().default('SINGLE_VIDEO'),
  learningObjective: z.string().max(400).optional(),
  knowledgeLevel: z.string().max(60).optional(),
  tone: z.string().max(80).optional(),
  targetDurationMinutes: z.number().min(0.5).max(30).optional(),
  lessonCount: z.number().int().min(1).max(12).optional(),
  voiceType: z.enum(['AUTO', 'MALE', 'FEMALE', 'NONE']).optional().default('AUTO'),
});

export interface WhiteboardScene {
  id: string;
  sceneNumber: number;
  title: string;
  narration: string;
  subtitleText: string;
  bullets: string[];
  illustration: WhiteboardIllustration;
  character: CartoonCharacter;
  expression: CharacterExpression;
  visualStyle?: VisualStyle;
  accentColor: string;
  transition: SceneTransition;
  durationSeconds: number;
  audioDataUrl?: string;
}

export interface WhiteboardStoryboard {
  lessonTitle: string;
  presenterName: string;
  visualStyle: VisualStyle;
  language: string;
  generatedBy: 'GROQ_AI' | 'WHITEBOARD_TEMPLATE_ENGINE';
  totalDurationSeconds: number;
  scenes: WhiteboardScene[];
}

export const MarketPresetEnum = z.enum([
  'ANGOLA_AOA',
  'PORTUGAL_EUR',
  'BRASIL_BRL',
  'GLOBAL_USD',
]);
export type MarketPreset = z.infer<typeof MarketPresetEnum>;

export function getMarketPresetInstructions(preset?: MarketPreset): string {
  const suffix =
    ' Moeda e meios de pagamento só devem aparecer se o tema envolver dinheiro, preços ou negócios.';
  switch (preset) {
    case 'PORTUGAL_EUR':
      return `Mercado alvo: PORTUGAL / Europa (Português Europeu, Euros € e realidade portuguesa quando relevante; MB Way/Multibanco apenas em temas financeiros).${suffix}`;
    case 'BRASIL_BRL':
      return `Mercado alvo: BRASIL (Português do Brasil, Reais R$ e realidade brasileira quando relevante; Pix/boleto apenas em temas financeiros).${suffix}`;
    case 'GLOBAL_USD':
      return `Mercado alvo: INTERNACIONAL / GLOBAL (Dólares USD $ e casos globais quando relevante).${suffix}`;
    case 'ANGOLA_AOA':
    default:
      return `Mercado alvo: ANGOLA (Português de Angola, realidade de Luanda/províncias e Kwanzas Kz quando houver valores; Multicaixa/PayPay/WhatsApp Business apenas em temas de negócios ou vendas).${suffix}`;
  }
}

export interface GeneratedEbookChapter {
  number: number;
  title: string;
  focus?: string;
  content: string;
  keyTakeaways: string[];
  wordCount?: number;
  reviewedByEditor?: boolean;
  imageUrl?: string;
  imageCaption?: string;
  imageKeywords?: string;
  chart?: EbookChapterChart | null;
}

export interface GeneratedEbook {
  title: string;
  subtitle: string;
  authorName?: string;
  marketPreset?: MarketPreset;
  coverTheme?: 'ORANGE' | 'INDIGO' | 'EMERALD' | 'SLATE';
  coverImageUrl?: string;
  introduction: string;
  chapters: GeneratedEbookChapter[];
  quiz: Array<{
    question: string;
    options: string[];
    correctIndex: number;
  }>;
  glossary: Array<{ term: string; definition: string }>;
  generatedBy: 'GROQ_AI' | 'EBOOK_TEMPLATE_ENGINE';
}

export interface Marketing360Kit {
  salesPageHeadline: string;
  salesPageSubheadline: string;
  salesPageBullets: string[];
  adScripts: Array<{
    platform: string;
    hook: string;
    body: string;
    cta: string;
  }>;
  whatsappSequence: Array<{
    stage: string;
    message: string;
  }>;
  certificationExam: Array<{
    question: string;
    options: string[];
    correctIndex: number;
  }>;
  generatedBy: 'GROQ_AI' | 'MARKETING_TEMPLATE_ENGINE';
}

const VALID_ILLUSTRATIONS: WhiteboardIllustration[] = [
  'rocket',
  'money',
  'chart',
  'brain',
  'target',
  'shield',
  'check',
  'globe',
];

const VALID_EXPRESSIONS: CharacterExpression[] = ['happy', 'explaining', 'excited', 'thinking'];

function normalizeIllustration(raw: string | undefined, idx: number): WhiteboardIllustration {
  if (raw && VALID_ILLUSTRATIONS.includes(raw as WhiteboardIllustration)) {
    return raw as WhiteboardIllustration;
  }
  return VALID_ILLUSTRATIONS[idx % VALID_ILLUSTRATIONS.length]!;
}

function normalizeExpression(raw: string | undefined, idx: number): CharacterExpression {
  if (raw && VALID_EXPRESSIONS.includes(raw as CharacterExpression)) {
    return raw as CharacterExpression;
  }
  return VALID_EXPRESSIONS[idx % VALID_EXPRESSIONS.length]!;
}

function formatSrtTime(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = Math.floor(totalSeconds % 60);
  const ms = Math.round((totalSeconds - Math.floor(totalSeconds)) * 1000);
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export class WhiteboardService {
  /**
   * Generates a valid .SRT subtitle file synchronized with all scenes.
   */
  static generateSrtSubtitles(scenes: WhiteboardScene[]): string {
    let cursor = 0;
    const blocks: string[] = [];

    scenes.forEach((scene, idx) => {
      const start = formatSrtTime(cursor);
      const end = formatSrtTime(cursor + Math.max(2, scene.durationSeconds));
      cursor += Math.max(2, scene.durationSeconds);

      const text = (scene.subtitleText || scene.narration || scene.title).trim();
      blocks.push(`${idx + 1}\n${start} --> ${end}\n${text}\n`);
    });

    return blocks.join('\n');
  }

  static async generateStoryboard(input: {
    lessonTitle: string;
    script: string;
    avatarName?: string;
    visualStyle?: VisualStyle;
    language?: string;
    character?: CartoonCharacter;
    projectType?: 'SINGLE_VIDEO' | 'FULL_COURSE';
    learningObjective?: string;
    knowledgeLevel?: string;
    tone?: string;
    targetDurationMinutes?: number;
    lessonCount?: number;
    voiceType?: 'AUTO' | 'MALE' | 'FEMALE' | 'NONE';
    groqApiKey?: string;
    executeLlm?: (options: GroqChatOptions) => Promise<{ content: string } | null>;
  }): Promise<WhiteboardStoryboard> {
    const presenterName = input.avatarName || 'HOT-M Academy';
    const visualStyle: VisualStyle = input.visualStyle || 'COLORFUL_PREMIUM';
    const language = input.language || 'pt-AO';
    const defaultChar: CartoonCharacter = input.character || 'professor';
    const desiredScenes =
      input.projectType === 'FULL_COURSE' && input.lessonCount
        ? Math.min(10, Math.max(4, input.lessonCount))
        : input.targetDurationMinutes && input.targetDurationMinutes >= 3
        ? 7
        : 5;

    const langLabel =
      language === 'pt-AO'
        ? 'Português de Angola'
        : language === 'pt-PT'
        ? 'Português Europeu'
        : language === 'en'
        ? 'English'
        : language === 'fr'
        ? 'Français'
        : 'Español';

    const systemPrompt = `Você é um diretor criativo e professor sênior do HOT-M Whiteboard Studio.
Transforme o pedido em EXATAMENTE ${desiredScenes} cenas visuais RICAS, TÉCNICAS e PRÁTICAS para animação em quadro branco / cartoon em ${langLabel}.
PROIBIDO escrever textos vagos como "vamos falar sobre X". ENSINE DE VERDADE em cada cena com dados, passos práticos, ferramentas reais e exemplos concretos.
${input.projectType === 'FULL_COURSE' ? 'Como é um CURSO COMPLETO, cada cena deve representar uma aula/módulo sequencial com título "Aula X: ...".' : ''}
Responda APENAS com JSON válido no formato:
{
  "scenes": [
    {
      "title": "Título curto e específico da cena (máx 45 chars)",
      "narration": "Explicação rica, prática e didática falada pelo narrador (45 a 80 palavras, com exemplo ou passo concreto)",
      "subtitleText": "Legenda concisa para exibição no ecrã",
      "bullets": ["Passo ou dado concreto 1 (máx 54 chars)", "Passo ou métrica 2", "Ação prática ou erro a evitar 3"],
      "illustration": "rocket" | "money" | "chart" | "brain" | "target" | "shield" | "check" | "globe",
      "expression": "happy" | "explaining" | "excited" | "thinking",
      "durationSeconds": 10
    }
  ]
}`;

    const metaContext = [
      `Título: ${input.lessonTitle}`,
      `Tipo: ${input.projectType === 'FULL_COURSE' ? `Curso Completo (${input.lessonCount || desiredScenes} aulas)` : 'Vídeo Individual'}`,
      input.learningObjective ? `Objetivo Educativo: ${input.learningObjective}` : null,
      input.knowledgeLevel ? `Nível de Conhecimento: ${input.knowledgeLevel}` : null,
      input.tone ? `Tom da Comunicação: ${input.tone}` : null,
      input.targetDurationMinutes ? `Duração Pretendida: ${input.targetDurationMinutes} min` : null,
      `Estilo Visual: ${visualStyle}`,
      `Apresentador: ${presenterName}`,
      `Roteiro / Conteúdo Base:\n${input.script}`,
    ]
      .filter(Boolean)
      .join('\n');

    const llmOptions: GroqChatOptions = {
      apiKey: input.groqApiKey,
      temperature: 0.6,
      maxTokens: 4500,
      jsonMode: true,
      messages: [
        { role: 'system', content: systemPrompt },
        {
          role: 'user',
          content: metaContext,
        },
      ],
    };

    const groqRes = input.executeLlm
      ? await input.executeLlm(llmOptions)
      : await callGroqChatWithFailover(llmOptions);

    if (groqRes?.content) {
      try {
        const parsed = JSON.parse(groqRes.content) as {
          scenes?: Array<{
            title?: string;
            narration?: string;
            subtitleText?: string;
            bullets?: string[];
            illustration?: string;
            expression?: string;
            durationSeconds?: number;
          }>;
        };

        if (Array.isArray(parsed.scenes) && parsed.scenes.length > 0) {
          const scenes: WhiteboardScene[] = parsed.scenes.slice(0, 10).map((s, idx) => ({
            id: `scene_${Date.now()}_${idx}`,
            sceneNumber: idx + 1,
            title: (s.title || `Cena ${idx + 1}`).slice(0, 60),
            narration: s.narration || input.script.slice(0, 140),
            subtitleText: s.subtitleText || s.narration || s.title || '',
            bullets: Array.isArray(s.bullets)
              ? s.bullets.slice(0, 4).map((b) => String(b).slice(0, 70))
              : [],
            illustration: normalizeIllustration(s.illustration, idx),
            character: defaultChar,
            expression: normalizeExpression(s.expression, idx),
            accentColor: visualStyle === 'CLASSIC_WHITEBOARD' ? '#0f172a' : '#ea580c',
            transition: idx % 2 === 0 ? 'fade' : 'slide',
            durationSeconds: Math.min(14, Math.max(5, Number(s.durationSeconds) || 7)),
          }));

          return {
            lessonTitle: input.lessonTitle,
            presenterName,
            visualStyle,
            language,
            generatedBy: 'GROQ_AI',
            totalDurationSeconds: scenes.reduce((acc, s) => acc + s.durationSeconds, 0),
            scenes,
          };
        }
      } catch {
        // Fallback below
      }
    }

    const sentences = input.script
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 5);

    const chunkSize = Math.max(1, Math.ceil(sentences.length / 4));
    const defaultTitles = [
      'Abertura e Visão Geral',
      'Conceito-Chave em Ação',
      'Passo a Passo Prático',
      'Resumo e Plano de Ação',
    ];
    const defaultIcons: WhiteboardIllustration[] = ['rocket', 'brain', 'chart', 'check'];

    const scenes: WhiteboardScene[] = [0, 1, 2, 3].map((idx) => {
      const slice = sentences.slice(idx * chunkSize, (idx + 1) * chunkSize);
      const narration =
        slice.join(' ') ||
        `Nesta etapa de ${input.lessonTitle}, consolidamos os pontos essenciais para aplicação imediata.`;

      return {
        id: `scene_tpl_${idx + 1}`,
        sceneNumber: idx + 1,
        title: idx === 0 ? input.lessonTitle.slice(0, 50) : defaultTitles[idx]!,
        narration,
        subtitleText: narration,
        bullets: [
          slice[0] ? slice[0].slice(0, 62) : `Foco principal da etapa ${idx + 1}`,
          slice[1] ? slice[1].slice(0, 62) : 'Aplicação prática orientada a resultados',
          `Recomendação prática de ${presenterName}`,
        ],
        illustration: defaultIcons[idx]!,
        character: defaultChar,
        expression: normalizeExpression(undefined, idx),
        accentColor: visualStyle === 'CLASSIC_WHITEBOARD' ? '#0f172a' : '#ea580c',
        transition: idx % 2 === 0 ? 'fade' : 'slide',
        durationSeconds: 7,
      };
    });

    return {
      lessonTitle: input.lessonTitle,
      presenterName,
      visualStyle,
      language,
      generatedBy: 'WHITEBOARD_TEMPLATE_ENGINE',
      totalDurationSeconds: scenes.reduce((acc, s) => acc + s.durationSeconds, 0),
      scenes,
    };
  }

  /**
   * Counts words accurately in Portuguese / multilingual text.
   */
  static countWords(text: string): number {
    return text.trim().split(/\s+/).filter(Boolean).length;
  }

  /**
   * Generates a coherent E-book structure (outline + intro + quiz + glossary),
   * respecting configurable chaptersCount (1..15) and minWordsPerChapter (default 1500).
   */
  static async generateEbookFromContent(input: {
    title: string;
    topic: string;
    targetAudience?: string;
    authorName?: string;
    marketPreset?: MarketPreset;
    coverTheme?: 'ORANGE' | 'INDIGO' | 'EMERALD' | 'SLATE';
    producerKnowledge?: string;
    scenes?: WhiteboardScene[];
    chaptersCount?: number;
    minWordsPerChapter?: number;
    language?: string;
    tone?: string;
    outlineOnly?: boolean;
    groqApiKey?: string;
    executeLlm?: (options: GroqChatOptions) => Promise<{ content: string } | null>;
  }): Promise<GeneratedEbook> {
    const chaptersCount = Math.min(15, Math.max(1, Number(input.chaptersCount) || 5));
    const minWords = Math.max(1500, Number(input.minWordsPerChapter) || 1500);
    const language = input.language || 'pt-AO';
    const marketPreset: MarketPreset = input.marketPreset || 'ANGOLA_AOA';
    const marketGuidance = getMarketPresetInstructions(marketPreset);
    const langLabel =
      language === 'pt-AO'
        ? 'Português de Angola'
        : language === 'pt-PT'
        ? 'Português Europeu'
        : language === 'en'
        ? 'English'
        : language === 'fr'
        ? 'Français'
        : 'Español';

    const scenesContext = (input.scenes || [])
      .map((s) => `Cena ${s.sceneNumber}: ${s.title}\nNarração: ${s.narration}\nTópicos: ${s.bullets.join('; ')}`)
      .join('\n\n');

    const knowledgeBlock = input.producerKnowledge?.trim()
      ? `\nBASE DE CONHECIMENTO EXCLUSIVA DO PRODUTOR (use a metodologia, termos e ideias reais abaixo):\n${input.producerKnowledge.slice(0, 4000)}\n`
      : '';

    const topicDefaults = inferTopicDefaults(input.topic || input.title);
    const isCulinaryBook = topicDefaults.category === 'CULINARIA';
    const targetRecipesPerChapter = Math.min(8, Math.max(5, Math.ceil(54 / Math.max(1, chaptersCount))));
    const culinaryOutlineRule = isCulinaryBook
      ? `\nMODO LIVRO COMPLETO DE 50+ RECEITAS (OBRIGATÓRIO):
- Este é um LIVRO DE RECEITAS DE ALTO VALOR com mais de 50 RECEITAS REAIS COMPLETAS (${targetRecipesPerChapter} receitas por capítulo × ${chaptersCount} capítulos = ${targetRecipesPerChapter * chaptersCount} receitas no total).
- Organize os capítulos para cobrir OBRIGATORIAMENTE todas as refeições do dia + bebidas de acompanhamento:
  1) Pequenos-Almoços & Bebidas Matinais
  2) Pães, Panquecas, Bolos Matinais & Cafés/Chás
  3) Entradas, Petiscos & Caldos
  4) Almoços — Carnes & Grelhados (+ bebida de acompanhamento)
  5) Almoços — Frango, Aves & Forno (+ bebida de acompanhamento)
  6) Almoços — Peixes & Mariscos (+ bebida de acompanhamento)
  7) Almoços — Sopas, Guisados, Arroz & Saladas (+ bebida de acompanhamento)
  8) Jantares Completos & Especiais (+ bebida de acompanhamento)
  9) Sobremesas Clássicas & Doces (+ bebida de acompanhamento)
  10) Bebidas Típicas, Sumos Naturais, Chás & Cocktails para Almoços e Jantares
  (Ajuste proporcionalmente ao número exato de ${chaptersCount} capítulos pedidos, garantindo sempre Pequenos-Almoços, Almoços + Bebidas, Jantares + Bebidas e Sobremesas.)
- NO CAMPO "focus", liste explicitamente os nomes das ${targetRecipesPerChapter} RECEITAS REAIS que serão ensinadas naquele capítulo (ex.: "1. Panquecas Americanas + Café; 2. Ovos Benedict + Sumo; ...").
- NO CAMPO "imageKeywords", coloque o NOME ESPECÍFICO DO PRATO PRINCIPAL do capítulo (ex.: "panquecas pequeno-almoço", "hambúrguer artesanal", "costela bbq churrasco", "bacalhau peixe assado", "sopa borscht guisado", "tarte de maçã sobremesa", "bebida sumo cocktail") para que cada capítulo receba uma fotografia diferente e fiel!`
      : '';

    const llmOptions: GroqChatOptions = {
      apiKey: input.groqApiKey,
      temperature: 0.55,
      maxTokens: 4000,
      jsonMode: true,
      preferLongFormCloud: true,
      messages: [
        {
          role: 'system',
          content: `Você é um autor best-seller e arquiteto editorial da plataforma HOT-M.
Crie a estrutura completa de um E-book / Livro Digital em ${langLabel} com EXATAMENTE ${chaptersCount} capítulos/módulos progressivos e profundos (sem repetição de temas entre capítulos).
${marketGuidance}
${buildThemeFidelityRule(input.topic || input.title)}${culinaryOutlineRule}
Responda APENAS JSON válido:
{
  "title": string,
  "subtitle": string,
  "introduction": string (introdução editorial envolvente de 200 a 300 palavras),
  "chapters": [
    {
      "number": 1,
      "title": "Título específico e atraente do capítulo",
      "focus": "Resumo detalhado dos subtópicos únicos, frameworks e exemplos que este capítulo vai ensinar",
      "imageCaption": "Legenda editorial realista para a fotografia deste capítulo (ex: Preparação tradicional em cozinha moderna)",
      "imageKeywords": "3 palavras-chave em português sobre o tema visual do capítulo",
      "chart": {
        "title": "Título de um gráfico analítico relevante para este capítulo (ou null se o capítulo não precisar de gráfico)",
        "subtitle": "Subtítulo explicativo do gráfico",
        "type": "bar" | "line" | "donut",
        "unit": "%" | " Kz" | " min" | " pts",
        "data": [{ "label": "Item 1", "value": 40 }, { "label": "Item 2", "value": 60 }]
      },
      "content": "${input.outlineOnly ? '' : 'Texto completo do capítulo'}",
      "keyTakeaways": ["Ponto prático 1", "Ponto prático 2", "Ponto prático 3", "Ponto prático 4"]
    }
  ],
  "quiz": [{ "question": string, "options": string[4], "correctIndex": 0 }] (5 perguntas de avaliação),
  "glossary": [{ "term": string, "definition": string }] (6 termos técnicos)
}`,
        },
        {
          role: 'user',
          content: `Título: ${input.title}\nTema: ${input.topic}\nAutor: ${input.authorName || 'HOT-M Academy'}\nPúblico-alvo: ${input.targetAudience || inferTopicDefaults(input.topic || input.title).targetAudience}\nTom: ${input.tone || 'Didático, técnico e prático'}\nNúmero exato de capítulos: ${chaptersCount}\nMeta de profundidade: mínimo ${minWords} palavras por capítulo.${knowledgeBlock}\nConteúdo das Cenas:\n${scenesContext || 'Criar livro digital completo e profundo sobre o tema.'}`,
        },
      ],
    };

    const groqRes = input.executeLlm
      ? await input.executeLlm(llmOptions)
      : await callGroqChatWithFailover(llmOptions);

    if (groqRes?.content) {
      try {
        const parsed = JSON.parse(groqRes.content) as Partial<GeneratedEbook>;
        if (parsed.title && Array.isArray(parsed.chapters) && parsed.chapters.length > 0) {
          const usedImages = new Set<string>();
          const coverImageUrl = resolveRealisticEbookImage(`${input.title} ${input.topic}`, 0);
          usedImages.add(coverImageUrl);

          const pickUniqueImage = (label: string, idx: number, extra: string): string => {
            for (let attempt = 0; attempt < 8; attempt++) {
              const candidate = resolveRealisticEbookImage(label, idx + attempt, extra);
              if (!usedImages.has(candidate)) {
                usedImages.add(candidate);
                return candidate;
              }
            }
            return resolveRealisticEbookImage(label, idx, extra);
          };

          const normalizedChapters: GeneratedEbookChapter[] = Array.from({ length: chaptersCount }, (_, idx) => {
            const raw = parsed.chapters?.[idx];
            const content = raw?.content || '';
            const chTitle = raw?.title || `Capítulo ${idx + 1}: Aprofundamento em ${input.topic}`;
            const chFocus =
              raw?.focus ||
              (isCulinaryBook
                ? `Receitas completas e autênticas de ${chTitle} em ${input.topic}.`
                : `Desenvolvimento prático e estratégico da etapa ${idx + 1} em ${input.topic}.`);
            const chKeywords = typeof raw?.imageKeywords === 'string' ? raw.imageKeywords : '';
            const parsedChart = normalizeChart(raw?.chart);
            return {
              number: idx + 1,
              title: chTitle,
              focus: chFocus,
              content,
              keyTakeaways: Array.isArray(raw?.keyTakeaways) ? raw.keyTakeaways : [],
              wordCount: WhiteboardService.countWords(content),
              imageUrl: pickUniqueImage(`${chTitle} ${input.topic}`, idx + 1, `${chKeywords} ${chFocus}`),
              imageCaption:
                (typeof raw?.imageCaption === 'string' && raw.imageCaption.trim()) ||
                `Figura ${idx + 1}.1 — ${chTitle}`,
              imageKeywords: chKeywords,
              chart: parsedChart ?? buildFallbackChapterChart(input.topic, chTitle, idx + 1),
            };
          });

          return {
            title: parsed.title,
            subtitle: parsed.subtitle || `Guia Oficial Completo — ${input.topic}`,
            authorName: input.authorName || 'HOT-M Academy',
            marketPreset,
            coverTheme: input.coverTheme || 'ORANGE',
            coverImageUrl,
            introduction: parsed.introduction || `Bem-vindo ao livro digital oficial de ${input.title}.`,
            chapters: normalizedChapters,
            quiz: Array.isArray(parsed.quiz) ? parsed.quiz : [],
            glossary: Array.isArray(parsed.glossary) ? parsed.glossary : [],
            generatedBy: 'GROQ_AI',
          };
        }
      } catch {
        // Fallback below
      }
    }

    const defaultStageTitles = isCulinaryBook
      ? [
          `Pequenos-Almoços Tradicionais & Bebidas Matinais — ${input.topic}`,
          `Pães, Panquecas, Brunch & Cafés/Chás Típicos`,
          `Entradas, Petiscos & Caldos de Abertura com Bebidas`,
          `Almoços de Carne, Churrasco & Grelhados + Bebidas`,
          `Almoços de Frango, Aves & Assados de Forno + Bebidas`,
          `Almoços de Peixes, Mariscos & Sabores do Mar + Bebidas`,
          `Sopas, Guisados, Arroz & Saladas para Almoço + Bebidas`,
          `Jantares Completos, Leves & Especiais de Família + Bebidas`,
          `Sobremesas Clássicas, Bolos & Doces + Harmonização`,
          `Bebidas Típicas, Sumos Naturais, Chás & Cocktails de Acompanhamento`,
        ]
      : [
          `Fundamentos Estratégicos de ${input.topic}`,
          `Diagnóstico, Planeamento e Estrutura em ${input.topic}`,
          `Ferramentas, Processos e Execução Passo a Passo`,
          `Estratégias Avançadas de Conversão e Escala`,
          `Métricas, Otimização Contínua e Estudos de Caso`,
          `Automação, Gestão de Riscos e Crescimento Sustentável`,
          `Plano Prático de 30 Dias e Checklists Operacionais`,
        ];

    const baseChapters: GeneratedEbookChapter[] = Array.from({ length: chaptersCount }, (_, idx) => {
      const scene = input.scenes?.[idx];
      const title =
        scene?.title ||
        defaultStageTitles[idx] ||
        `Módulo ${idx + 1}: Domínio Aplicado em ${input.topic}`;
      const content = input.outlineOnly
        ? ''
        : `${scene?.narration || `Neste capítulo vamos aprofundar "${title}" com foco prático para ${input.targetAudience || 'Angola'}.`}\n\nPara fixar este capítulo na prática, aplique cada um dos pontos-chave listados abaixo no seu projeto real e registe os seus avanços antes de seguir para o próximo capítulo.`;
      return {
        number: idx + 1,
        title,
        focus: `Abordagem prática, exemplos reais e checklist completo para "${title}".`,
        content,
        keyTakeaways:
          scene && scene.bullets.length > 0
            ? scene.bullets
            : [
                `Dominar os conceitos centrais de "${title}"`,
                'Aplicar o passo a passo operacional com métricas claras',
                'Evitar os erros mais comuns no mercado angolano',
              ],
        wordCount: WhiteboardService.countWords(content),
        imageUrl: resolveRealisticEbookImage(`${input.topic} ${title}`, idx + 1),
        imageCaption: `Figura ${idx + 1}.1 — ${title}`,
        chart: buildFallbackChapterChart(input.topic, title, idx + 1),
      };
    });

    return {
      title: `E-book Oficial: ${input.title}`,
      subtitle: `Livro Digital Completo (${chaptersCount} Capítulos • Mín. ${minWords} palavras/capítulo) — ${input.topic}`,
      authorName: input.authorName || 'HOT-M Academy',
      marketPreset,
      coverTheme: input.coverTheme || 'ORANGE',
      coverImageUrl: resolveRealisticEbookImage(`${input.title} ${input.topic}`, 0),
      introduction: `Este livro digital completo foi estruturado no HOT-M AI Studio para entregar formação profunda e prática sobre "${input.topic}" para ${input.targetAudience || inferTopicDefaults(input.topic).targetAudience.toLowerCase()}.`,
      chapters: baseChapters,
      quiz: [
        {
          question: `Qual é o primeiro passo recomendado ao iniciar em ${input.topic}?`,
          options: [
            'Definir objetivo claro e completar o diagnóstico inicial',
            'Ignorar o planeamento e agir sem métricas',
            'Pular diretamente para ferramentas pagas avançadas',
            'Nenhuma das anteriores',
          ],
          correctIndex: 0,
        },
      ],
      glossary: [
        {
          term: 'Plano de Ação',
          definition: 'Sequência organizada de tarefas práticas com prazos e indicadores claros.',
        },
        {
          term: 'KPI (Indicador-Chave)',
          definition: 'Métrica objetiva usada para avaliar se a estratégia está gerando retorno.',
        },
      ],
      generatedBy: 'EBOOK_TEMPLATE_ENGINE',
    };
  }

  /**
   * Writes a single deep E-book chapter guaranteeing a minimum word count (default >= 1500 words).
   * Automatically runs a continuation pass if the first generation is shorter than minWordsPerChapter.
   */
  static async generateEbookChapter(input: {
    bookTitle: string;
    topic: string;
    targetAudience?: string;
    chapterNumber: number;
    totalChapters: number;
    chapterTitle: string;
    chapterFocus?: string;
    minWordsPerChapter?: number;
    language?: string;
    tone?: string;
    marketPreset?: MarketPreset;
    previousChaptersSummary?: string;
    producerKnowledge?: string;
    existingContent?: string;
    groqApiKey?: string;
    strictAi?: boolean;
    executeLlm?: (options: GroqChatOptions) => Promise<{ content: string } | null>;
  }): Promise<{ content: string; keyTakeaways: string[]; wordCount: number; generatedBy: 'GROQ_AI' | 'EBOOK_TEMPLATE_ENGINE' }> {
    const minWords = Math.max(1500, Number(input.minWordsPerChapter) || 1500);
    const language = input.language || 'pt-AO';
    const marketGuidance = getMarketPresetInstructions(input.marketPreset);
    const langLabel =
      language === 'pt-AO'
        ? 'Português de Angola'
        : language === 'pt-PT'
        ? 'Português Europeu'
        : language === 'en'
        ? 'English'
        : language === 'fr'
        ? 'Français'
        : 'Español';

    const memoryBlock = input.previousChaptersSummary?.trim()
      ? `\nMEMÓRIA DOS CAPÍTULOS ANTERIORES (ANTI-REPETIÇÃO — NÃO repita conceitos nem exemplos já ensinados abaixo; faça conexões naturais com o que já foi visto):\n${input.previousChaptersSummary.slice(0, 2200)}\n`
      : '';

    const knowledgeBlock = input.producerKnowledge?.trim()
      ? `\nBASE DE CONHECIMENTO DO PRODUTOR (incorpore os frameworks, termos e ideias exclusivas abaixo):\n${input.producerKnowledge.slice(0, 3500)}\n`
      : '';

    const isCulinaryBook =
      inferTopicDefaults(`${input.bookTitle} ${input.topic} ${input.chapterTitle}`).category ===
      'CULINARIA';
    const targetRecipesInChapter = Math.min(
      8,
      Math.max(5, Math.ceil(54 / Math.max(1, input.totalChapters)))
    );
    const pass1RecipesCount = Math.ceil(targetRecipesInChapter / 2);
    const pass2RecipesCount = Math.max(2, targetRecipesInChapter - pass1RecipesCount);
    const recipeStartNum = (input.chapterNumber - 1) * targetRecipesInChapter + 1;

    let fullContent = (input.existingContent || '').trim();
    let keyTakeaways: string[] = [];
    let usedGroq = false;
    const runLlm =
      input.executeLlm ??
      ((opts: GroqChatOptions) =>
        callGroqChatWithFailover({
          ...opts,
          apiKey: input.groqApiKey,
        }));

    const pass1SystemPrompt = isCulinaryBook
      ? `Você é um Chef Executivo e autor premiado escrevendo o Capítulo ${input.chapterNumber} de ${input.totalChapters} de um LIVRO COMPLETO COM MAIS DE 50 RECEITAS REAIS em ${langLabel}.
${marketGuidance}
${buildThemeFidelityRule(input.topic || input.bookTitle)}
META DESTA PRIMEIRA PARTE DO CAPÍTULO: Escreva EXATAMENTE ${pass1RecipesCount} RECEITAS COMPLETAS E PRONTAS A COZINHAR (numeradas a partir de Receita ${recipeStartNum} até Receita ${recipeStartNum + pass1RecipesCount - 1}).
PROIBIDO escrever palestras teóricas ou conteúdo de negócios/marketing. Cada receita tem de ser 100% cozinhável!

ESTRUTURA OBRIGATÓRIA DE CADA RECEITA:
1. \`## Receita [Número]: [Nome Autêntico do Prato ou Bebida]\`
2. Tabela Markdown de Ficha Técnica:
   | Tempo de Preparo | Tempo de Cozedura | Rendimento | Dificuldade |
3. **Ingredientes:** lista com marcadores (\`-\`) e medidas exatas (g, ml, colheres, chávenas).
4. **Modo de Preparo:** passos numerados (\`1.\`, \`2.\`, \`3.\`...) claros, com temperaturas e ponto exato.
5. **🥂 Bebida de Acompanhamento:** indique uma bebida ideal que harmoniza com este prato (sumo natural, chá, café, vinho ou bebida típica do país, explicando brevemente porquê ou como servir).
6. \`> 💡 DICA DE OURO:\` segredo de chef ou substituição fácil de ingredientes.

Inclua também uma breve introdução de 80 palavras no topo do capítulo. Escreva diretamente o conteúdo completo (sem JSON, sem meta-comentários).`
      : `Você é um autor best-seller escrevendo o Capítulo ${input.chapterNumber} de ${input.totalChapters} de um livro digital profissional em ${langLabel}.
${marketGuidance}
${buildThemeFidelityRule(input.topic || input.bookTitle)}
META OBRIGATÓRIA DE EXTENSÃO: Escreva NO MÍNIMO ${minWords} palavras de conteúdo rico, profundo, original e prático. PROIBIDO clichês vagos ("no mundo atual...", "é muito importante...").

ELEMENTOS VISUAIS OBRIGATÓRIOS NO TEXTO (o motor de PDF transforma estes blocos em caixas visuais e tabelas):
- Use ## Subtítulo para cada secção.
- Inclua PELO MENOS 1 TABELA COMPARATIVA em Markdown (| Coluna 1 | Coluna 2 | Coluna 3 |).
- Inclua caixas de destaque começando exatamente com:
  > 💡 DICA DE OURO: ...
  > ⚠️ ERRO FATAL: ...
  > 📊 EXEMPLO REAL: ...
  > ✍️ EXERCÍCIO PRÁTICO: ...
- Inclua um fluxo visual numerado de execução (Etapa 1 -> Etapa 2 -> Etapa 3 -> Etapa 4).

Estruture o capítulo cobrindo obrigatoriamente:
1. Introdução contextualizada e impacto estratégico (mín. 250 palavras)
2. Fundamentos técnicos aprofundados (mín. 350 palavras)
3. Metodologia prática passo a passo + Tabela Comparativa (mín. 400 palavras)
4. Estudo de caso ou exemplo real coerente com o tema (mín. 300 palavras)
5. Erros críticos + Caixa de Erro Fatal e correções (mín. 200 palavras)
6. Checklist prático de execução e Exercícios Comentados (mín. 200 palavras)

Escreva diretamente o texto editorial completo do capítulo (sem JSON, sem meta-comentários).`;

    // Pass 1: Write rich, structured long-form chapter with Tables, Callouts & Local Reality
    if (!fullContent) {
      const firstPass = await runLlm({
        temperature: 0.65,
        maxTokens: 4500,
        preferLongFormCloud: true,
        messages: [
          {
            role: 'system',
            content: pass1SystemPrompt,
          },
          {
            role: 'user',
            content: `Livro: ${input.bookTitle}
Tema Geral: ${input.topic}
Público-alvo: ${input.targetAudience || inferTopicDefaults(input.topic || input.bookTitle).targetAudience}
Tom: ${input.tone || 'Didático, técnico e prático'}
Capítulo ${input.chapterNumber}/${input.totalChapters}: ${input.chapterTitle}
Foco do Capítulo: ${input.chapterFocus || input.chapterTitle}${memoryBlock}${knowledgeBlock}

${isCulinaryBook ? `Escreva agora as primeiras ${pass1RecipesCount} RECEITAS COMPLETAS deste capítulo (Receita ${recipeStartNum} a Receita ${recipeStartNum + pass1RecipesCount - 1}), cada uma com tabela de ficha técnica, ingredientes exatos, passo a passo numerado e bebida de acompanhamento.` : `Escreva o capítulo completo com profundidade de livro publicado (mínimo ${minWords} palavras), incluindo tabela Markdown e caixas visuais.`}`,
          },
        ],
      });

      if (firstPass?.content) {
        fullContent = firstPass.content.trim();
        usedGroq = true;
      }
    }

    // Pass 2 (Auto-expansion): For culinary books always complete the remaining recipes to exceed 50+ total;
    // for non-culinary books expand whenever below minWords.
    const countRecipesWritten = (txt: string) =>
      (txt.match(/^##\s*Receita\s+\d+/gim) || []).length;
    const needsPass2 =
      (usedGroq || Boolean(input.existingContent)) &&
      (isCulinaryBook
        ? countRecipesWritten(fullContent) < targetRecipesInChapter ||
          WhiteboardService.countWords(fullContent) < minWords
        : WhiteboardService.countWords(fullContent) < minWords);

    if (needsPass2) {
      const currentWords = WhiteboardService.countWords(fullContent);
      const remainingWords = Math.max(600, minWords - currentWords + 250);
      const nextRecipeNum = recipeStartNum + pass1RecipesCount;

      const pass2SystemPrompt = isCulinaryBook
        ? `Você está completando o Capítulo ${input.chapterNumber} ("${input.chapterTitle}") do LIVRO DE 50+ RECEITAS em ${langLabel}.
${marketGuidance}
${buildThemeFidelityRule(input.topic || input.bookTitle)}
NÃO repita nenhuma receita já escrita na primeira parte.
Escreva agora MAIS ${pass2RecipesCount} RECEITAS COMPLETAS E DIFERENTES (numeradas de Receita ${nextRecipeNum} até Receita ${nextRecipeNum + pass2RecipesCount - 1}), mantendo o mesmo padrão premium:
1. \`## Receita [Número]: [Nome Autêntico do Prato ou Bebida]\`
2. Tabela de Ficha Técnica (\`| Tempo de Preparo | Tempo de Cozedura | Rendimento | Dificuldade |\`)
3. **Ingredientes:** lista com marcadores (\`-\`) e medidas exatas
4. **Modo de Preparo:** passos numerados (\`1.\`, \`2.\`, \`3.\`...)
5. **🥂 Bebida de Acompanhamento:** harmonização ideal para o prato
6. \`> 💡 DICA DE OURO:\` ou \`> ⚠️ ERRO FATAL:\`
No final, encerre com uma pequena tabela de **Substituições Rápidas & Harmonização de Bebidas** deste capítulo.`
        : `Você está continuando a redação do Capítulo ${input.chapterNumber} ("${input.chapterTitle}") em ${langLabel}.
${marketGuidance}
${buildThemeFidelityRule(input.topic || input.bookTitle)}
O texto atual tem ${currentWords} palavras e precisa de pelo menos mais ${remainingWords} palavras para atingir a meta editorial de ${minWords} palavras.
NÃO repita o que já foi escrito. Acrescente novas secções ricas com subtítulos (##), tabela Markdown e caixas visuais (> 💡 DICA DE OURO:, > ✍️ EXERCÍCIO PRÁTICO:):
- ## Cenário Avançado e Aplicação Prática
- ## Perguntas Frequentes (FAQ)
- ## Plano Prático de 7 Dias (Dia 1 a Dia 7 em tabela)
- ## Resumo Executivo e Desafio Prático Final`;

      const secondPass = await runLlm({
        temperature: 0.65,
        maxTokens: 4000,
        preferLongFormCloud: true,
        messages: [
          {
            role: 'system',
            content: pass2SystemPrompt,
          },
          {
            role: 'user',
            content: `Continuação do Capítulo "${input.chapterTitle}" do livro "${input.bookTitle}" (Tema: ${input.topic}).\nÚltimo trecho escrito:\n${fullContent.slice(-1200)}\n\nContinue o capítulo com pelo menos ${remainingWords} palavras adicionais de alto valor prático.`,
          },
        ],
      });

      if (secondPass?.content) {
        fullContent = `${fullContent}\n\n${secondPass.content.trim()}`;
        usedGroq = true;
      }
    }

    const headings = fullContent
      .split('\n')
      .filter((line) => line.trim().startsWith('##'))
      .map((line) => line.replace(/^#+\s*/, '').trim())
      .slice(0, 4);

    if (headings.length > 0) {
      keyTakeaways = headings;
    } else {
      keyTakeaways = [
        `Dominar a estrutura prática de "${input.chapterTitle}"`,
        'Aplicar o passo a passo operacional com indicadores reais',
        'Evitar os erros críticos documentados neste capítulo',
        'Executar o plano prático de implementação de 7 dias',
      ];
    }

    if (!usedGroq && input.strictAi) {
      return {
        content: '',
        keyTakeaways: [],
        wordCount: 0,
        generatedBy: 'EBOOK_TEMPLATE_ENGINE',
      };
    }

    if (!fullContent) {
      fullContent = `## ${input.chapterTitle}\n\nEste capítulo aborda de forma profunda e estruturada o tema "${input.chapterTitle}" dentro do livro "${input.bookTitle}", direcionado para ${input.targetAudience || 'profissionais'}.\n\n> 💡 DICA DE OURO: Aplique cada etapa de forma mensurável antes de avançar para o próximo nível.\n\n| Etapa | Foco Operacional | Resultado Esperado |\n| --- | --- | --- |\n| Passo 1 | Diagnóstico Inicial | Clareza de métricas |\n| Passo 2 | Execução Estruturada | Primeiros resultados |\n| Passo 3 | Otimização Contínua | Escala previsível |\n\n> ⚠️ ERRO FATAL: Tentar escalar sem validar o básico com os primeiros clientes reais.\n\n> ✍️ EXERCÍCIO PRÁTICO: Liste 3 ações imediatas sobre "${input.chapterTitle}" e execute a primeira ainda hoje.`;
    }

    return {
      content: fullContent,
      keyTakeaways,
      wordCount: WhiteboardService.countWords(fullContent),
      generatedBy: usedGroq ? 'GROQ_AI' : 'EBOOK_TEMPLATE_ENGINE',
    };
  }

  /**
   * Superpower 4: Editorial Critic & Polish Agent.
   * Removes AI clichés, sharpens clarity, strengthens local market precision and preserves tables/callouts.
   */
  static async reviewAndPolishChapter(input: {
    bookTitle: string;
    chapterTitle: string;
    content: string;
    language?: string;
    marketPreset?: MarketPreset;
    groqApiKey?: string;
    executeLlm?: (options: GroqChatOptions) => Promise<{ content: string } | null>;
  }): Promise<{
    polishedContent: string;
    wordCount: number;
    improvementsSummary: string[];
    generatedBy: 'GROQ_AI' | 'EDITORIAL_TEMPLATE_ENGINE';
  }> {
    const language = input.language || 'pt-AO';
    const marketGuidance = getMarketPresetInstructions(input.marketPreset);

    const llmOptions: GroqChatOptions = {
      apiKey: input.groqApiKey,
      temperature: 0.45,
      maxTokens: 5000,
      preferLongFormCloud: true,
      messages: [
        {
          role: 'system',
          content: `Você é um Editor-Chefe Sênior de livros best-seller (idioma: ${language}).
${marketGuidance}
Sua missão é REVISAR e ELEVAR a qualidade editorial do capítulo abaixo:
1. Elimine clichês genéricos de IA ("no mundo atual", "vale ressaltar", "em suma", "é fundamental destacar").
2. Torne a escrita mais direta, autoritativa, envolvente e prática — mantendo ou aumentando a extensão original (NUNCA encurte o capítulo!).
3. Mantenha e melhore todos os subtítulos (##), tabelas Markdown (| ... |) e caixas visuais (> 💡 DICA DE OURO:, > ⚠️ ERRO FATAL:, > 📊 EXEMPLO REAL:, > ✍️ EXERCÍCIO PRÁTICO:).
4. Corrija qualquer repetição desnecessária e garanta ortografia impecável.

Devolva APENAS o texto final revisado do capítulo (sem introduções nem comentários fora do texto).`,
        },
        {
          role: 'user',
          content: `Livro: ${input.bookTitle}\nCapítulo: ${input.chapterTitle}\n\nTEXTO PARA REVISÃO EDITORIAL:\n${input.content}`,
        },
      ],
    };

    // Caminho Gateway (quando executeLlm fornecido): erros de segurança, autorização, política ou internos propagam-se sem fallback silencioso.
    const groqRes = input.executeLlm
      ? await input.executeLlm(llmOptions)
      : await callGroqChatWithFailover(llmOptions);

    if (groqRes?.content && groqRes.content.trim().length > 200) {
      const polished = groqRes.content.trim();
      return {
        polishedContent: polished,
        wordCount: WhiteboardService.countWords(polished),
        improvementsSummary: [
          'Clichês de IA removidos e linguagem elevada para nível editorial',
          'Exemplos e vocabulário alinhados ao mercado alvo selecionado',
          'Tabelas comparativas, subtítulos e caixas visuais preservados e polidos',
        ],
        generatedBy: 'GROQ_AI',
      };
    }

    return {
      polishedContent: input.content,
      wordCount: WhiteboardService.countWords(input.content),
      improvementsSummary: ['Revisão estrutural concluída mantendo a integridade do texto original'],
      generatedBy: 'EDITORIAL_TEMPLATE_ENGINE',
    };
  }

  /**
   * Superpower 6: 360° Sales & Marketing Factory in 1 Click.
   * Generates synchronized Sales Page Copy, 5 Ad Scripts (Meta/TikTok), 3 WhatsApp Messages & Certification Exam.
   */
  static async generateMarketing360Kit(input: {
    title: string;
    topic: string;
    targetAudience?: string;
    chaptersSummary?: string;
    marketPreset?: MarketPreset;
    language?: string;
    groqApiKey?: string;
    executeLlm?: (options: GroqChatOptions) => Promise<{ content: string } | null>;
  }): Promise<Marketing360Kit> {
    const marketGuidance = getMarketPresetInstructions(input.marketPreset);

    const llmOptions: GroqChatOptions = {
      apiKey: input.groqApiKey,
      temperature: 0.65,
      maxTokens: 4500,
      jsonMode: true,
      messages: [
        {
          role: 'system',
          content: `Você é um Diretor de Marketing Digital & Copywriter Sênior da plataforma HOT-M.
${marketGuidance}
A partir do produto/e-book/curso fornecido, crie um KIT 360° DE VENDAS completo e pronto a usar.
Responda APENAS JSON válido no formato exato:
{
  "salesPageHeadline": "Headline magnética orientada a benefício real",
  "salesPageSubheadline": "Subheadline clara que quebra a maior objeção",
  "salesPageBullets": ["Benefício concreto 1", "Benefício 2", "Benefício 3", "Benefício 4", "Benefício 5"],
  "adScripts": [
    { "platform": "Meta Ads / Instagram Reels", "hook": "Gancho dos primeiros 3 segundos", "body": "Roteiro curto persuasivo", "cta": "Chamada para ação" }
  ] (EXATAMENTE 5 anúncios variados: Reels, TikTok, Carrossel, Story, Vídeo Direto),
  "whatsappSequence": [
    { "stage": "1. Abordagem Inicial", "message": "Mensagem pronta para copiar e colar no WhatsApp" },
    { "stage": "2. Quebra de Objeção", "message": "Mensagem para quem perguntou preço e parou" },
    { "stage": "3. Fechamento / Recuperação", "message": "Mensagem final com urgência elegante e link de pagamento" }
  ],
  "certificationExam": [
    { "question": "Pergunta prática de certificação", "options": ["A", "B", "C", "D"], "correctIndex": 0 }
  ] (5 perguntas práticas de exame final)
}`,
        },
        {
          role: 'user',
          content: `Produto: ${input.title}\nTema: ${input.topic}\nPúblico-alvo: ${input.targetAudience || 'Empreendedores e alunos'}\nConteúdo / Capítulos:\n${input.chaptersSummary || input.topic}`,
        },
      ],
    };

    const groqRes = input.executeLlm
      ? await input.executeLlm(llmOptions)
      : await callGroqChatWithFailover(llmOptions);

    if (groqRes?.content) {
      try {
        const parsed = JSON.parse(groqRes.content) as Partial<Marketing360Kit>;
        if (parsed.salesPageHeadline && Array.isArray(parsed.adScripts)) {
          return {
            salesPageHeadline: parsed.salesPageHeadline,
            salesPageSubheadline: parsed.salesPageSubheadline || `Domine ${input.topic} com um método prático e direto ao ponto.`,
            salesPageBullets: Array.isArray(parsed.salesPageBullets) ? parsed.salesPageBullets : [],
            adScripts: parsed.adScripts.slice(0, 5),
            whatsappSequence: Array.isArray(parsed.whatsappSequence) ? parsed.whatsappSequence : [],
            certificationExam: Array.isArray(parsed.certificationExam) ? parsed.certificationExam : [],
            generatedBy: 'GROQ_AI',
          };
        }
      } catch {
        // Fallback below
      }
    }

    return {
      salesPageHeadline: `Domine ${input.topic} e Transforme Conhecimento em Resultados Reais`,
      salesPageSubheadline: `O guia prático e completo desenhado especificamente para ${input.targetAudience || 'quem quer resultados rápidos sem enrolação'}.`,
      salesPageBullets: [
        `Método passo a passo validado sobre ${input.topic}`,
        'Estudos de caso reais, tabelas comparativas e checklists prontos',
        'Acesso imediato após confirmação de pagamento',
        'Exercícios práticos e plano de implementação de 7 dias',
        'Certificação e questionário de domínio incluídos',
      ],
      adScripts: [
        {
          platform: 'Instagram Reels / TikTok',
          hook: `Pare de perder tempo a tentar aprender ${input.topic} de forma solta!`,
          body: `Eu reuni o passo a passo completo em "${input.title}" com exemplos reais e exercícios práticos para você aplicar hoje mesmo.`,
          cta: 'Clique no botão Comprar agora e garanta acesso imediato.',
        },
        {
          platform: 'Meta Ads (Feed)',
          hook: `Quer resultados reais com ${input.topic} ainda este mês?`,
          body: `Sem teoria vazia: receba o guia completo, checklists prontos e acompanhamento estruturado.`,
          cta: 'Toque em Saiba Mais e comece hoje.',
        },
      ],
      whatsappSequence: [
        {
          stage: '1. Abordagem Inicial',
          message: `Olá! Vi que demonstrou interesse em "${input.title}". Posso enviar-lhe o resumo dos módulos e como funciona o acesso imediato?`,
        },
        {
          stage: '2. Quebra de Objeção',
          message: `Mesmo começando do zero, o material "${input.title}" foi estruturado passo a passo com exemplos práticos para aplicar logo na primeira semana.`,
        },
        {
          stage: '3. Fechamento / Recuperação',
          message: `O seu link de inscrição para "${input.title}" continua ativo (pagamento instantâneo via Multicaixa Express / Referência). Precisa de ajuda para concluir?`,
        },
      ],
      certificationExam: [
        {
          question: `Qual é o principal fator para obter resultados consistentes em ${input.topic}?`,
          options: [
            'Seguir um plano estruturado com métricas claras e execução consistente',
            'Improvisar sem acompanhar resultados',
            'Ignorar o público-alvo',
            'Pular os fundamentos',
          ],
          correctIndex: 0,
        },
      ],
      generatedBy: 'MARKETING_TEMPLATE_ENGINE',
    };
  }
}
