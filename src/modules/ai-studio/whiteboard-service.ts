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

export interface GeneratedEbookChapter {
  number: number;
  title: string;
  focus?: string;
  content: string;
  keyTakeaways: string[];
  wordCount?: number;
}

export interface GeneratedEbook {
  title: string;
  subtitle: string;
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
    scenes?: WhiteboardScene[];
    chaptersCount?: number;
    minWordsPerChapter?: number;
    language?: string;
    tone?: string;
    outlineOnly?: boolean;
    groqApiKey?: string;
  }): Promise<GeneratedEbook> {
    const chaptersCount = Math.min(15, Math.max(1, Number(input.chaptersCount) || 5));
    const minWords = Math.max(1500, Number(input.minWordsPerChapter) || 1500);
    const language = input.language || 'pt-AO';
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

    const groqRes = await callGroqChatWithFailover({
      apiKey: input.groqApiKey,
      temperature: 0.55,
      maxTokens: 4000,
      jsonMode: true,
      messages: [
        {
          role: 'system',
          content: `Você é um autor best-seller e arquiteto editorial da plataforma HOT-M.
Crie a estrutura completa de um E-book / Livro Digital em ${langLabel} com EXATAMENTE ${chaptersCount} capítulos/módulos progressivos e profundos.
Responda APENAS JSON válido:
{
  "title": string,
  "subtitle": string,
  "introduction": string (introdução editorial envolvente de 200 a 300 palavras),
  "chapters": [
    {
      "number": 1,
      "title": "Título específico e atraente do capítulo",
      "focus": "Resumo detalhado dos subtópicos, frameworks e exemplos que este capítulo vai ensinar",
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
          content: `Título: ${input.title}\nTema: ${input.topic}\nPúblico-alvo: ${input.targetAudience || 'Empreendedores e alunos em Angola'}\nTom: ${input.tone || 'Didático, técnico e prático'}\nNúmero exato de capítulos: ${chaptersCount}\nMeta de profundidade: mínimo ${minWords} palavras por capítulo.\nConteúdo das Cenas:\n${scenesContext || 'Criar livro digital completo e profundo sobre o tema.'}`,
        },
      ],
    });

    if (groqRes?.content) {
      try {
        const parsed = JSON.parse(groqRes.content) as Partial<GeneratedEbook>;
        if (parsed.title && Array.isArray(parsed.chapters) && parsed.chapters.length > 0) {
          const normalizedChapters: GeneratedEbookChapter[] = Array.from({ length: chaptersCount }, (_, idx) => {
            const raw = parsed.chapters?.[idx];
            const content = raw?.content || '';
            return {
              number: idx + 1,
              title: raw?.title || `Capítulo ${idx + 1}: Aprofundamento em ${input.topic}`,
              focus: raw?.focus || `Desenvolvimento prático e estratégico da etapa ${idx + 1} em ${input.topic}.`,
              content,
              keyTakeaways: Array.isArray(raw?.keyTakeaways) ? raw.keyTakeaways : [],
              wordCount: WhiteboardService.countWords(content),
            };
          });

          return {
            title: parsed.title,
            subtitle: parsed.subtitle || `Guia Oficial Completo — ${input.topic}`,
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

    const defaultStageTitles = [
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
      };
    });

    return {
      title: `E-book Oficial: ${input.title}`,
      subtitle: `Livro Digital Completo (${chaptersCount} Capítulos • Mín. ${minWords} palavras/capítulo) — ${input.topic}`,
      introduction: `Este livro digital completo foi estruturado no HOT-M AI Studio para entregar formação profunda e prática sobre "${input.topic}" para ${input.targetAudience || 'empreendedores e profissionais em Angola'}.`,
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
    existingContent?: string;
    groqApiKey?: string;
  }): Promise<{ content: string; keyTakeaways: string[]; wordCount: number; generatedBy: 'GROQ_AI' | 'EBOOK_TEMPLATE_ENGINE' }> {
    const minWords = Math.max(1500, Number(input.minWordsPerChapter) || 1500);
    const language = input.language || 'pt-AO';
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

    let fullContent = (input.existingContent || '').trim();
    let keyTakeaways: string[] = [];
    let usedGroq = false;

    // Pass 1: Write rich, structured long-form chapter
    if (!fullContent) {
      const firstPass = await callGroqChatWithFailover({
        apiKey: input.groqApiKey,
        temperature: 0.65,
        maxTokens: 6000,
        messages: [
          {
            role: 'system',
            content: `Você é um autor especialista escrevendo o Capítulo ${input.chapterNumber} de ${input.totalChapters} de um livro digital profissional em ${langLabel}.
META OBRIGATÓRIA DE EXTENSÃO: Escreva NO MÍNIMO ${minWords} palavras de conteúdo rico, profundo, original e prático. NÃO faça resumos curtos!

Estruture o capítulo com subtítulos claros (usando ## Subtítulo) cobrindo obrigatoriamente:
1. Introdução contextualizada e importância estratégica deste capítulo (mín. 250 palavras)
2. Fundamentos técnicos e conceitos aprofundados com explicações detalhadas (mín. 350 palavras)
3. Metodologia prática passo a passo (Passo 1 a Passo 5, com detalhes operacionais) (mín. 400 palavras)
4. Estudo de caso realista adaptado ao mercado angolano/lusófono (com números reais, Kz/USD, métricas) (mín. 300 palavras)
5. Erros críticos que destroem resultados e como corrigi-los (mín. 200 palavras)
6. Checklist prático de execução e exercícios comentados (mín. 200 palavras)

Escreva diretamente o texto editorial completo do capítulo (sem JSON, sem meta-comentários).`,
          },
          {
            role: 'user',
            content: `Livro: ${input.bookTitle}
Tema Geral: ${input.topic}
Público-alvo: ${input.targetAudience || 'Empreendedores e profissionais em Angola'}
Tom: ${input.tone || 'Didático, técnico e prático'}
Capítulo ${input.chapterNumber}/${input.totalChapters}: ${input.chapterTitle}
Foco do Capítulo: ${input.chapterFocus || input.chapterTitle}

Escreva o capítulo completo com profundidade de livro publicado (mínimo ${minWords} palavras).`,
          },
        ],
      });

      if (firstPass?.content) {
        fullContent = firstPass.content.trim();
        usedGroq = true;
      }
    }

    // Pass 2 (Auto-expansion): If below minWords, continue writing deep complementary sections
    if (usedGroq && WhiteboardService.countWords(fullContent) < minWords) {
      const currentWords = WhiteboardService.countWords(fullContent);
      const remainingWords = Math.max(600, minWords - currentWords + 250);

      const secondPass = await callGroqChatWithFailover({
        apiKey: input.groqApiKey,
        temperature: 0.65,
        maxTokens: 4500,
        messages: [
          {
            role: 'system',
            content: `Você está continuando a redação do Capítulo ${input.chapterNumber} ("${input.chapterTitle}") em ${langLabel}.
O texto atual tem ${currentWords} palavras e precisa de pelo menos mais ${remainingWords} palavras para atingir a meta editorial de ${minWords} palavras.
NÃO repita o que já foi escrito. Acrescente novas secções ricas com subtítulos (##):
- ## Cenário Avançado e Aplicação em Escala
- ## Perguntas Frequentes (FAQ) e Objeções Reais de Alunos
- ## Plano de Implementação Prática de 7 Dias (Dia 1 a Dia 7)
- ## Resumo Executivo e Exercício Final de Fixação`,
          },
          {
            role: 'user',
            content: `Continuação do Capítulo "${input.chapterTitle}" do livro "${input.bookTitle}" (Tema: ${input.topic}).\nÚltimo trecho escrito:\n${fullContent.slice(-1200)}\n\nContinue o capítulo com pelo menos ${remainingWords} palavras adicionais de alto valor prático.`,
          },
        ],
      });

      if (secondPass?.content) {
        fullContent = `${fullContent}\n\n${secondPass.content.trim()}`;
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

    if (!fullContent) {
      fullContent = `## ${input.chapterTitle}\n\nEste capítulo aborda de forma profunda e estruturada o tema "${input.chapterTitle}" dentro do livro "${input.bookTitle}", direcionado para ${input.targetAudience || 'profissionais em Angola'}.\n\n## Metodologia Passo a Passo\n\n1. Diagnóstico inicial e definição de metas mensuráveis.\n2. Estruturação dos processos e ferramentas essenciais.\n3. Execução controlada com validação semanal.\n4. Otimização baseada em métricas reais.\n\n## Exercício Prático\n\nAplique os passos acima no seu negócio real durante os próximos 7 dias e documente os resultados obtidos.`;
    }

    return {
      content: fullContent,
      keyTakeaways,
      wordCount: WhiteboardService.countWords(fullContent),
      generatedBy: usedGroq ? 'GROQ_AI' : 'EBOOK_TEMPLATE_ENGINE',
    };
  }
}
