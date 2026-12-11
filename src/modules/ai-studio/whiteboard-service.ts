import { z } from 'zod';
import { callGroqChatWithFailover } from '@/core/ai/groq-client';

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

export interface GeneratedEbook {
  title: string;
  subtitle: string;
  introduction: string;
  chapters: Array<{
    number: number;
    title: string;
    content: string;
    keyTakeaways: string[];
  }>;
  quiz: Array<{
    question: string;
    options: string[];
    correctIndex: number;
  }>;
  glossary: Array<{ term: string; definition: string }>;
  generatedBy: 'GROQ_AI' | 'EBOOK_TEMPLATE_ENGINE';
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

    const groqRes = await callGroqChatWithFailover({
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
    });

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
   * Generates a coherent E-book, Study Guide, Quiz and Glossary from the project topic or scenes.
   */
  static async generateEbookFromContent(input: {
    title: string;
    topic: string;
    targetAudience?: string;
    scenes?: WhiteboardScene[];
    groqApiKey?: string;
  }): Promise<GeneratedEbook> {
    const scenesContext = (input.scenes || [])
      .map((s) => `Cena ${s.sceneNumber}: ${s.title}\nNarração: ${s.narration}\nTópicos: ${s.bullets.join('; ')}`)
      .join('\n\n');

    const groqRes = await callGroqChatWithFailover({
      apiKey: input.groqApiKey,
      temperature: 0.55,
      jsonMode: true,
      messages: [
        {
          role: 'system',
          content: `Você é um autor didático da plataforma HOT-M. Crie um E-book/Apostila coerente com o conteúdo do curso.
Responda APENAS JSON válido:
{
  "title": string,
  "subtitle": string,
  "introduction": string,
  "chapters": [{ "number": 1, "title": string, "content": string (2 parágrafos ricos), "keyTakeaways": string[3] }] (3 a 4 capítulos),
  "quiz": [{ "question": string, "options": string[4], "correctIndex": 0 }] (3 perguntas),
  "glossary": [{ "term": string, "definition": string }] (4 termos)
}`,
        },
        {
          role: 'user',
          content: `Título: ${input.title}\nTema: ${input.topic}\nPúblico-alvo: ${input.targetAudience || 'Alunos em Angola'}\nConteúdo das Cenas:\n${scenesContext || 'Gerar apostila prática completa sobre o tema.'}`,
        },
      ],
    });

    if (groqRes?.content) {
      try {
        const parsed = JSON.parse(groqRes.content) as Partial<GeneratedEbook>;
        if (parsed.title && Array.isArray(parsed.chapters) && parsed.chapters.length > 0) {
          return {
            title: parsed.title,
            subtitle: parsed.subtitle || `Guia Oficial de Estudo — ${input.topic}`,
            introduction: parsed.introduction || `Bem-vindo ao material oficial de ${input.title}.`,
            chapters: parsed.chapters,
            quiz: Array.isArray(parsed.quiz) ? parsed.quiz : [],
            glossary: Array.isArray(parsed.glossary) ? parsed.glossary : [],
            generatedBy: 'GROQ_AI',
          };
        }
      } catch {
        // Fallback below
      }
    }

    const baseChapters =
      input.scenes && input.scenes.length > 0
        ? input.scenes.map((s, idx) => ({
            number: idx + 1,
            title: s.title,
            content: `${s.narration}\n\nPara fixar este capítulo na prática, aplique cada um dos pontos-chave listados abaixo no seu projeto real e registre os seus avanços antes de seguir para o próximo capítulo.`,
            keyTakeaways: s.bullets.length > 0 ? s.bullets : ['Aplicar o conceito principal', 'Revisar os exemplos práticos'],
          }))
        : [
            {
              number: 1,
              title: `Fundamentos de ${input.topic}`,
              content: `Este capítulo apresenta a base estratégica de ${input.topic}, preparando você para aplicar o método com segurança e previsibilidade.`,
              keyTakeaways: ['Compreender a base teórica', 'Evitar erros comuns de iniciantes'],
            },
            {
              number: 2,
              title: `Execução Prática em ${input.topic}`,
              content: `Agora passamos da teoria à prática, estruturando um plano claro passo a passo adaptado à realidade de ${input.targetAudience || 'Angola'}.`,
              keyTakeaways: ['Executar o checklist operacional', 'Medir resultados semanalmente'],
            },
          ];

    return {
      title: `E-book Oficial: ${input.title}`,
      subtitle: `Apostila, Guia de Estudo e Exercícios — ${input.topic}`,
      introduction: `Este material complementar foi produzido no HOT-M AI Studio para acompanhar o curso "${input.title}", mantendo 100% de coerência com as aulas em vídeo.`,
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
}
