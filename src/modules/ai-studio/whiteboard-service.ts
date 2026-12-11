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

export const generateWhiteboardSchema = z.object({
  lessonTitle: z.string().min(2, 'Título da aula obrigatório').max(200),
  script: z.string().min(10, 'Roteiro muito curto').max(6000),
  avatarName: z.string().max(100).optional(),
});

export interface WhiteboardScene {
  sceneNumber: number;
  title: string;
  narration: string;
  bullets: string[];
  illustration: WhiteboardIllustration;
  durationSeconds: number;
}

export interface WhiteboardStoryboard {
  lessonTitle: string;
  presenterName: string;
  generatedBy: 'GROQ_AI' | 'WHITEBOARD_TEMPLATE_ENGINE';
  totalDurationSeconds: number;
  scenes: WhiteboardScene[];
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

function normalizeIllustration(raw: string | undefined, idx: number): WhiteboardIllustration {
  if (raw && VALID_ILLUSTRATIONS.includes(raw as WhiteboardIllustration)) {
    return raw as WhiteboardIllustration;
  }
  return VALID_ILLUSTRATIONS[idx % VALID_ILLUSTRATIONS.length]!;
}

export class WhiteboardService {
  static async generateStoryboard(input: {
    lessonTitle: string;
    script: string;
    avatarName?: string;
    groqApiKey?: string;
  }): Promise<WhiteboardStoryboard> {
    const presenterName = input.avatarName || 'HOT-M Academy';

    const systemPrompt = `Você é um diretor de Whiteboard Animation (vídeo explicativo em quadro branco) da plataforma HOT-M (Angola).
Transforme o roteiro da aula em EXATAMENTE 4 a 5 cenas visuais claras para serem desenhadas num quadro branco HD.
Responda APENAS com JSON válido no formato:
{
  "scenes": [
    {
      "title": "Título curto da cena (máx 45 caracteres)",
      "narration": "Texto falado pelo narrador nesta cena (20 a 45 palavras, em português claro)",
      "bullets": ["Ponto curto 1 (máx 50 chars)", "Ponto curto 2", "Ponto curto 3"],
      "illustration": "rocket" | "money" | "chart" | "brain" | "target" | "shield" | "check" | "globe",
      "durationSeconds": 7
    }
  ]
}`;

    const groqRes = await callGroqChatWithFailover({
      apiKey: input.groqApiKey,
      temperature: 0.5,
      jsonMode: true,
      messages: [
        { role: 'system', content: systemPrompt },
        {
          role: 'user',
          content: `Título da Aula: ${input.lessonTitle}\nApresentador: ${presenterName}\nRoteiro:\n${input.script}`,
        },
      ],
    });

    if (groqRes?.content) {
      try {
        const parsed = JSON.parse(groqRes.content) as {
          scenes?: Array<{
            title?: string;
            narration?: string;
            bullets?: string[];
            illustration?: string;
            durationSeconds?: number;
          }>;
        };

        if (Array.isArray(parsed.scenes) && parsed.scenes.length > 0) {
          const scenes: WhiteboardScene[] = parsed.scenes.slice(0, 6).map((s, idx) => ({
            sceneNumber: idx + 1,
            title: (s.title || `Cena ${idx + 1}`).slice(0, 60),
            narration: s.narration || input.script.slice(0, 140),
            bullets: Array.isArray(s.bullets)
              ? s.bullets.slice(0, 4).map((b) => String(b).slice(0, 70))
              : [],
            illustration: normalizeIllustration(s.illustration, idx),
            durationSeconds: Math.min(14, Math.max(5, Number(s.durationSeconds) || 7)),
          }));

          return {
            lessonTitle: input.lessonTitle,
            presenterName,
            generatedBy: 'GROQ_AI',
            totalDurationSeconds: scenes.reduce((acc, s) => acc + s.durationSeconds, 0),
            scenes,
          };
        }
      } catch {
        // Fallback below
      }
    }

    // Deterministic smart fallback splitting the script into 4 whiteboard scenes
    const sentences = input.script
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 5);

    const chunkSize = Math.max(1, Math.ceil(sentences.length / 4));
    const defaultTitles = [
      'Abertura e Objetivo da Aula',
      'Conceito-Chave em Ação',
      'Passo a Passo Prático',
      'Resumo e Próximo Passo',
    ];
    const defaultIcons: WhiteboardIllustration[] = ['rocket', 'brain', 'chart', 'check'];

    const scenes: WhiteboardScene[] = [0, 1, 2, 3].map((idx) => {
      const slice = sentences.slice(idx * chunkSize, (idx + 1) * chunkSize);
      const narration =
        slice.join(' ') ||
        `Nesta etapa de ${input.lessonTitle}, consolidamos os pontos essenciais para aplicação imediata.`;

      return {
        sceneNumber: idx + 1,
        title: idx === 0 ? input.lessonTitle.slice(0, 50) : defaultTitles[idx]!,
        narration,
        bullets: [
          slice[0] ? slice[0].slice(0, 62) : `Foco principal da etapa ${idx + 1}`,
          slice[1] ? slice[1].slice(0, 62) : 'Aplicação prática orientada a resultados',
          `Ação recomendada por ${presenterName}`,
        ],
        illustration: defaultIcons[idx]!,
        durationSeconds: 7,
      };
    });

    return {
      lessonTitle: input.lessonTitle,
      presenterName,
      generatedBy: 'WHITEBOARD_TEMPLATE_ENGINE',
      totalDurationSeconds: scenes.reduce((acc, s) => acc + s.durationSeconds, 0),
      scenes,
    };
  }
}
