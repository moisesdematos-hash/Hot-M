import { z } from 'zod';
import { callGroqChatWithFailover, type GroqChatOptions } from '@/core/ai/groq-client';
import { getWhiteboardStylePreset } from './styles';
import { nextWhiteboardId, syncProjectTimeline } from './adapter';
import {
  getRecommendedAssetKeysForTopic,
  pickBestVectorAssetKey,
} from './vector-library';
import type {
  VoiceLocale,
  WhiteboardCreationMode,
  WhiteboardElement,
  WhiteboardProjectV2,
  WhiteboardSceneV2,
  WhiteboardStyleId,
} from './types';

export interface GenerateWhiteboardV2Input {
  creationMode: WhiteboardCreationMode;
  title: string;
  topic: string;
  sourceText?: string;
  styleId?: WhiteboardStyleId;
  aspectRatio?: '16:9' | '9:16' | '1:1';
  voiceLocale?: VoiceLocale;
  targetDurationMinutes?: number;
  presenterName?: string;
}

/**
 * Estimates natural spoken duration in seconds (~135 WPM adjusted by voiceRate).
 */
export function estimateNarrationDurationSec(narration: string, voiceRate = 1.0): number {
  const words = (narration || '').trim().split(/\s+/).filter(Boolean).length;
  const wordsPerSec = 2.25 * Math.max(0.7, Math.min(1.4, voiceRate));
  return Math.max(6, Math.min(45, Math.ceil(words / wordsPerSec) + 1));
}

function inferSemanticAssetKey(text: string, usedKeys?: Set<string>, nicheContext?: string): string {
  return pickBestVectorAssetKey(text, usedKeys, nicheContext);
}

function inferCharacterForNiche(text: string): string {
  const lower = text.toLowerCase();
  if (/engenh|el[eé]tric|obra|t[eé]cnic|software|c[oó]digo|saas|sistema|ia\b/i.test(lower)) return 'engineer';
  if (/neg[oó]cio|venda|marketing|beleza|moda|culin[aá]ria|sa[uú]de|finan[çc]|empresa|loja/i.test(lower)) return 'entrepreneur';
  if (/aluno|estudante|jovem|come[cç]ar|iniciante/i.test(lower)) return 'student';
  return 'professor';
}

/**
 * Composes a multi-stage technical electrical distribution diagram in exact
 * pedagogical order: High-Voltage Tower -> Cables -> Substation -> Transformer ->
 * Distribution Pole -> Buildings/Homes -> Labels -> Animated Energy Flow Arrows.
 */
export function buildPowerDistributionSceneElements(
  title: string,
  durationSeconds: number,
  markerColor: string,
  accentColor: string
): WhiteboardElement[] {
  const dur = Math.max(10, durationSeconds);
  const step = (dur - 1.2) / 8;

  return [
    {
      id: nextWhiteboardId('title'),
      type: 'title',
      label: 'Título Técnico',
      x: 90,
      y: 55,
      width: 1740,
      height: 84,
      rotation: 0,
      startTimeSec: 0.1,
      durationSec: Math.min(1.4, step),
      animationType: 'write_text',
      color: markerColor,
      text: title,
      fontSize: 50,
    },
    {
      id: nextWhiteboardId('tower'),
      type: 'technical_schematic',
      label: '1. Torre de Alta Tensão',
      x: 80,
      y: 230,
      width: 240,
      height: 360,
      rotation: 0,
      startTimeSec: step * 1,
      durationSec: step * 0.9,
      animationType: 'draw_stroke',
      color: markerColor,
      fillColor: accentColor,
      assetKey: 'power_tower',
      text: 'Alta Tensão',
    },
    {
      id: nextWhiteboardId('cable1'),
      type: 'line',
      label: '2. Cabos de Transmissão',
      x: 310,
      y: 295,
      width: 185,
      height: 40,
      rotation: 0,
      startTimeSec: step * 2,
      durationSec: step * 0.7,
      animationType: 'draw_stroke',
      color: accentColor,
      points: [
        { x: 300, y: 315 },
        { x: 395, y: 342 },
        { x: 495, y: 315 },
      ],
    },
    {
      id: nextWhiteboardId('sub'),
      type: 'technical_schematic',
      label: '3. Subestação',
      x: 495,
      y: 265,
      width: 260,
      height: 325,
      rotation: 0,
      startTimeSec: step * 2.8,
      durationSec: step * 0.9,
      animationType: 'draw_stroke',
      color: markerColor,
      fillColor: accentColor,
      assetKey: 'substation',
      text: 'Subestação',
    },
    {
      id: nextWhiteboardId('transf'),
      type: 'technical_schematic',
      label: '4. Transformador',
      x: 830,
      y: 310,
      width: 210,
      height: 280,
      rotation: 0,
      startTimeSec: step * 3.8,
      durationSec: step * 0.85,
      animationType: 'draw_stroke',
      color: markerColor,
      fillColor: accentColor,
      assetKey: 'transformer',
      text: 'Transformador',
    },
    {
      id: nextWhiteboardId('pole'),
      type: 'technical_schematic',
      label: '5. Poste de Distribuição',
      x: 1120,
      y: 280,
      width: 185,
      height: 310,
      rotation: 0,
      startTimeSec: step * 4.8,
      durationSec: step * 0.85,
      animationType: 'draw_stroke',
      color: markerColor,
      fillColor: accentColor,
      assetKey: 'utility_pole',
      text: 'Distribuição',
    },
    {
      id: nextWhiteboardId('bldg'),
      type: 'illustration',
      label: '6. Edifícios',
      x: 1380,
      y: 250,
      width: 205,
      height: 340,
      rotation: 0,
      startTimeSec: step * 5.7,
      durationSec: step * 0.8,
      animationType: 'draw_stroke',
      color: markerColor,
      fillColor: accentColor,
      assetKey: 'building',
      text: 'Empresas',
    },
    {
      id: nextWhiteboardId('house'),
      type: 'illustration',
      label: '7. Residências',
      x: 1625,
      y: 330,
      width: 215,
      height: 260,
      rotation: 0,
      startTimeSec: step * 6.5,
      durationSec: step * 0.8,
      animationType: 'draw_stroke',
      color: markerColor,
      fillColor: accentColor,
      assetKey: 'house',
      text: 'Residências',
    },
    {
      id: nextWhiteboardId('flow'),
      type: 'arrow',
      label: '8. Fluxo de Energia',
      x: 160,
      y: 710,
      width: 1580,
      height: 40,
      rotation: 0,
      startTimeSec: step * 7.2,
      durationSec: Math.min(1.4, step),
      animationType: 'flow_arrow',
      color: accentColor,
      points: [
        { x: 160, y: 730 },
        { x: 1740, y: 730 },
      ],
    },
    {
      id: nextWhiteboardId('legend'),
      type: 'text',
      label: 'Legenda Explicativa',
      x: 160,
      y: 775,
      width: 1580,
      height: 90,
      rotation: 0,
      startTimeSec: step * 7.5,
      durationSec: 1.0,
      animationType: 'write_text',
      color: markerColor,
      text: 'Fluxo contínuo: Geração → Alta Tensão → Subestação → Transformação → Consumo Seguro',
      fontSize: 30,
    },
  ];
}

/**
 * Composes rich, non-overlapping pedagogical visual elements for any scene
 * based on its layout role (technical_power, flowchart, chart, or visual_explainer).
 */
export function composeSceneElements(params: {
  sceneIndex: number;
  title: string;
  points: string[];
  visualLayout: 'technical_power' | 'flowchart' | 'chart' | 'visual_explainer';
  assetKey?: string;
  usedAssetKeys?: Set<string>;
  nicheContext?: string;
  durationSeconds: number;
  markerColor: string;
  accentColor: string;
  includeCharacter?: boolean;
}): WhiteboardElement[] {
  const { title, points, visualLayout, durationSeconds, markerColor, accentColor } = params;

  if (visualLayout === 'technical_power') {
    return buildPowerDistributionSceneElements(title, durationSeconds, markerColor, accentColor);
  }

  const dur = Math.max(6, durationSeconds);
  const elements: WhiteboardElement[] = [
    {
      id: nextWhiteboardId('title'),
      type: 'title',
      label: 'Título da Cena',
      x: 96,
      y: 64,
      width: 1720,
      height: 92,
      rotation: 0,
      startTimeSec: 0.1,
      durationSec: Math.min(1.5, dur * 0.18),
      animationType: 'write_text',
      color: markerColor,
      text: title,
      fontSize: 52,
    },
  ];

  if (visualLayout === 'flowchart') {
    const flowItems = (points.length >= 3 ? points : ['1. Diagnóstico', '2. Estrutura', '3. Execução', '4. Resultado'])
      .slice(0, 4)
      .map((p, i) => ({ label: p.length > 18 ? `${i + 1}. ${p.slice(0, 15)}` : p }));

    elements.push(
      {
        id: nextWhiteboardId('flow'),
        type: 'flowchart',
        label: 'Fluxograma de Etapas',
        x: 110,
        y: 250,
        width: 1700,
        height: 290,
        rotation: 0,
        startTimeSec: 1.5,
        durationSec: Math.max(2.5, dur * 0.48),
        animationType: 'draw_stroke',
        color: markerColor,
        fillColor: accentColor,
        items: flowItems,
      },
      {
        id: nextWhiteboardId('note'),
        type: 'text',
        label: 'Síntese Pedagógica',
        x: 130,
        y: 610,
        width: 1660,
        height: 180,
        rotation: 0,
        startTimeSec: Math.min(dur - 1.8, dur * 0.65),
        durationSec: 1.5,
        animationType: 'write_text',
        color: markerColor,
        text: points.join('  •  ').slice(0, 220),
        fontSize: 32,
      }
    );
    return elements;
  }

  if (visualLayout === 'chart') {
    const chartItems = (points.length >= 3 ? points : ['Base', 'Otimização', 'Escala'])
      .slice(0, 4)
      .map((p, i) => ({
        label: p.slice(0, 14),
        value: 30 + (i + 1) * 18,
      }));

    elements.push(
      {
        id: nextWhiteboardId('cht'),
        type: 'chart',
        label: 'Gráfico Comparativo',
        x: 100,
        y: 230,
        width: 860,
        height: 540,
        rotation: 0,
        startTimeSec: 1.4,
        durationSec: Math.max(2.4, dur * 0.42),
        animationType: 'draw_stroke',
        color: markerColor,
        fillColor: accentColor,
        items: chartItems,
      },
      {
        id: nextWhiteboardId('arr'),
        type: 'arrow',
        label: 'Seta de Destaque',
        x: 990,
        y: 470,
        width: 140,
        height: 40,
        rotation: 0,
        startTimeSec: dur * 0.55,
        durationSec: 0.7,
        animationType: 'flow_arrow',
        color: accentColor,
        points: [
          { x: 990, y: 490 },
          { x: 1130, y: 490 },
        ],
      }
    );

    points.slice(0, 3).forEach((pt, idx) => {
      elements.push({
        id: nextWhiteboardId('txt'),
        type: 'text',
        label: `Insight ${idx + 1}`,
        x: 1160,
        y: 260 + idx * 170,
        width: 660,
        height: 130,
        rotation: 0,
        startTimeSec: Math.min(dur - 1.2, dur * 0.58 + idx * 0.9),
        durationSec: 1.1,
        animationType: 'write_text',
        color: markerColor,
        text: `✓ ${pt}`,
        fontSize: 32,
      });
    });

    return elements;
  }

  // Default: Visual Explainer (Illustration + Flow Arrow + Key Points + Optional Character)
  const sceneSpecificText = `${title} ${points.join(' ')}`;
  const preferredUnused =
    params.assetKey && (!params.usedAssetKeys || !params.usedAssetKeys.has(params.assetKey))
      ? params.assetKey
      : undefined;
  const resolvedAsset =
    preferredUnused || inferSemanticAssetKey(sceneSpecificText, params.usedAssetKeys, params.nicheContext);
  params.usedAssetKeys?.add(resolvedAsset);
  elements.push(
    {
      id: nextWhiteboardId('ill'),
      type: 'illustration',
      label: `Ilustração (${resolvedAsset})`,
      x: 110,
      y: 230,
      width: 470,
      height: 430,
      rotation: 0,
      startTimeSec: 1.3,
      durationSec: Math.min(2.6, dur * 0.34),
      animationType: 'draw_stroke',
      color: markerColor,
      fillColor: accentColor,
      assetKey: resolvedAsset,
    },
    {
      id: nextWhiteboardId('arr'),
      type: 'arrow',
      label: 'Conexão Visual',
      x: 610,
      y: 425,
      width: 130,
      height: 40,
      rotation: 0,
      startTimeSec: Math.min(dur - 2.5, 3.6),
      durationSec: 0.7,
      animationType: 'flow_arrow',
      color: accentColor,
      points: [
        { x: 610, y: 445 },
        { x: 740, y: 445 },
      ],
    }
  );

  const safePoints = points.length > 0 ? points.slice(0, 3) : [title];
  safePoints.forEach((pt, idx) => {
    elements.push({
      id: nextWhiteboardId('txt'),
      type: 'text',
      label: `Ponto ${idx + 1}`,
      x: 775,
      y: 250 + idx * 185,
      width: params.includeCharacter ? 760 : 1030,
      height: 145,
      rotation: 0,
      startTimeSec: Math.min(dur - 1.2, 4.1 + idx * 1.1),
      durationSec: 1.2,
      animationType: 'write_text',
      color: markerColor,
      text: `${idx + 1}. ${pt}`,
      fontSize: 34,
    });
  });

  if (params.includeCharacter) {
    elements.push({
      id: nextWhiteboardId('char'),
      type: 'character',
      label: 'Apresentador',
      x: 1580,
      y: 340,
      width: 260,
      height: 420,
      rotation: 0,
      startTimeSec: 1.6,
      durationSec: 1.8,
      animationType: 'draw_stroke',
      color: markerColor,
      fillColor: accentColor,
      assetKey: inferCharacterForNiche(`${params.nicheContext || ''} ${sceneSpecificText}`),
    });
  }

  return elements;
}

function splitSourceIntoChunks(sourceText: string, desiredScenes: number): Array<{ title: string; body: string }> {
  const clean = (sourceText || '').replace(/\r\n/g, '\n').trim();
  if (!clean) return [];

  // Detect explicit script markers ("Cena 1:", "## Título", etc.)
  const blocks = clean
    .split(/\n(?=(?:#{1,3}\s+|cena\s+\d+|m[óo]dulo\s+\d+|parte\s+\d+))/i)
    .map((b) => b.trim())
    .filter(Boolean);

  if (blocks.length >= 2) {
    return blocks.slice(0, 18).map((b, i) => {
      const lines = b.split('\n').filter(Boolean);
      const heading = lines[0]!.replace(/^(?:#{1,3}\s+|cena\s+\d+[:.\-\s]*)/i, '').trim() || `Cena ${i + 1}`;
      const body = lines.slice(1).join(' ').trim() || heading;
      return { title: heading.slice(0, 90), body };
    });
  }

  let units = clean.split(/\n\s*\n/).filter((p) => p.trim());
  if (units.length <= 1) {
    const sentences = clean
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 10);
    if (sentences.length > 1) {
      units = sentences;
    }
  }
  const perScene = Math.max(1, Math.ceil(units.length / desiredScenes));
  const out: Array<{ title: string; body: string }> = [];
  for (let i = 0; i < units.length; i += perScene) {
    const body = units.slice(i, i + perScene).join(' ').trim();
    const firstSentence = body.split(/[.!?]/)[0]?.trim() || `Parte ${out.length + 1}`;
    out.push({ title: firstSentence.slice(0, 72), body });
  }
  return out;
}

const aiVisualLayoutSchema = z.enum([
  'technical_power',
  'flowchart',
  'chart',
  'visual_explainer',
]);

const aiStoryboardSceneSchema = z.object({
  title: z.string().trim().min(1),
  pedagogicalGoal: z.string().optional(),
  narration: z.string().trim().min(1),
  points: z.array(z.string()).optional(),
  visualLayout: aiVisualLayoutSchema.optional(),
  assetKey: z.string().optional(),
});

const aiStoryboardResponseSchema = z.object({
  scenes: z.array(aiStoryboardSceneSchema).min(1),
});

type ValidatedAiStoryboardScene = z.infer<typeof aiStoryboardSceneSchema>;

/**
 * Isola estritamente o parsing e a validação estrutural da resposta LLM.
 * Retorna null apenas para resposta vazia, JSON inválido ou estrutura inválida.
 */
function parseAndValidateAiStoryboard(
  content: string | null | undefined
): ValidatedAiStoryboardScene[] | null {
  if (typeof content !== 'string' || !content.trim()) {
    return null;
  }

  let rawParsed: unknown;
  try {
    rawParsed = JSON.parse(content);
  } catch {
    return null;
  }

  const validated = aiStoryboardResponseSchema.safeParse(rawParsed);
  if (!validated.success) {
    return null;
  }

  return validated.data.scenes;
}

/**
 * Generates a full Whiteboard Studio 2.0 Project from IDEA, TEXT, DOCUMENT, or SCRIPT
 * with pedagogically sequenced scenes, multi-stage vector visuals, and synchronized narration.
 */
export async function generateWhiteboardV2Project(
  input: GenerateWhiteboardV2Input,
  options?: {
    executeLlm?: (options: GroqChatOptions) => Promise<{ content: string } | null>;
  }
): Promise<{ project: WhiteboardProjectV2; generatedBy: 'AI' | 'COMPOSER_ENGINE' }> {
  const isPowerTopic = /energia\s+el[ée]trica|distribui[çc][ãa]o.*energia|subesta[çc][ãa]o|alta\s+tens[ãa]o/i.test(
    `${input.title} ${input.topic} ${input.sourceText || ''}`
  );
  const defaultStyleId: WhiteboardStyleId =
    input.styleId || (isPowerTopic ? 'TECHNICAL' : 'COLOR_ACCENTS');
  const preset = getWhiteboardStylePreset(defaultStyleId);
  const desiredScenes = Math.min(
    18,
    Math.max(4, Math.round((input.targetDurationMinutes || 2) * 3.5))
  );

  const sourceExcerpt = (input.sourceText || '').slice(0, 7000);
  const recommendedAssetKeys = getRecommendedAssetKeysForTopic(
    `${input.title} ${input.topic} ${sourceExcerpt.slice(0, 600)}`,
    44,
  );
  const llmOptions: GroqChatOptions = {
    jsonMode: true,
    temperature: 0.6,
    maxTokens: 2800,
    messages: [
      {
        role: 'system',
        content: `És um Diretor de Animação Educativa Whiteboard 2.0.
Transforma qualquer ideia, texto, documento ou roteiro num storyboard pedagógico de alta qualidade.
Cada cena DEVE ter um objetivo pedagógico real, narração clara e escolha de layout visual adequado ("technical_power", "flowchart", "chart" ou "visual_explainer").
Responde APENAS em JSON válido.`,
      },
      {
        role: 'user',
        content: `Modo de criação: ${input.creationMode}
Título: "${input.title}"
Tema: "${input.topic}"
Idioma/Localidade: "${input.voiceLocale || 'pt-PT'}"
Número de cenas alvo: ${desiredScenes}
${sourceExcerpt ? `Texto/Documento/Roteiro de origem (respeitar o conteúdo):\n"""${sourceExcerpt}"""` : ''}

Retorna estritamente este JSON:
{
  "scenes": [
    {
      "title": "Título curto e claro da cena",
      "pedagogicalGoal": "Objetivo pedagógico concreto desta cena",
      "narration": "Texto completo e natural que o narrador vai falar nesta cena (35 a 75 palavras)",
      "points": ["Ponto visual 1", "Ponto visual 2", "Ponto visual 3"],
      "visualLayout": "technical_power | flowchart | chart | visual_explainer",
      "assetKey": "${recommendedAssetKeys.join(' | ')} (OBRIGATÓRIO: escolha um assetKey DIFERENTE e específico do nicho em cada cena, sem repetir!)"
    }
  ]
}`,
      },
    ],
  };

  let completion: { content: string } | null = null;
  if (options?.executeLlm) {
    // Caminho Gateway: NÃO absorve erros de segurança, autorização ou internos
    completion = await options.executeLlm(llmOptions);
  } else {
    try {
      completion = await callGroqChatWithFailover(llmOptions);
    } catch {
      completion = null;
    }
  }

  // Isolamento estrito: apenas parsing e validação estrutural do JSON LLM podem acionar fallback.
  // Erros internos de composição (composeSceneElements / syncProjectTimeline) propagam-se sem fallback silencioso.
  const aiScenes = parseAndValidateAiStoryboard(completion?.content);

  if (aiScenes) {
    const aiUsedAssetKeys = new Set<string>();
    const projectNicheContext = `${input.title} ${input.topic}`;
    const scenes: WhiteboardSceneV2[] = aiScenes.map((sc, idx) => {
      const narration = sc.narration.trim();
      const durationSeconds = estimateNarrationDurationSec(narration, 1.0);
      const layout =
        isPowerTopic && idx === 1
          ? 'technical_power'
          : sc.visualLayout || (idx % 3 === 1 ? 'flowchart' : idx % 3 === 2 ? 'chart' : 'visual_explainer');

      return {
        id: nextWhiteboardId('sc'),
        sceneNumber: idx + 1,
        title: sc.title,
        pedagogicalGoal: sc.pedagogicalGoal || 'Consolidar o conceito principal desta cena',
        narration,
        subtitleText: narration,
        startTimeSec: 0,
        durationSeconds,
        transition: idx === 0 ? 'fade' : 'slide',
        elements: composeSceneElements({
          sceneIndex: idx,
          title: sc.title,
          points: sc.points ?? [],
          visualLayout: layout,
          assetKey: sc.assetKey,
          durationSeconds,
          markerColor: preset.config.markerColor,
          accentColor: preset.config.accentColor,
          includeCharacter: defaultStyleId === 'CHARACTERS',
          usedAssetKeys: aiUsedAssetKeys,
          nicheContext: projectNicheContext,
        }),
      };
    });

    const project = syncProjectTimeline({
      schemaVersion: 2,
      title: input.title.trim() || input.topic.trim(),
      topic: input.topic.trim() || input.title.trim(),
      creationMode: input.creationMode,
      aspectRatio: input.aspectRatio || '16:9',
      resolution: '1080p',
      fps: 30,
      presenterName: input.presenterName || 'HOT-M Studio',
      style: { ...preset.config },
      audio: {
        voiceEnabled: true,
        voiceLocale: input.voiceLocale || 'pt-PT',
        voiceRate: 1.0,
        voicePitch: 1.0,
        pauseBetweenScenesMs: 450,
        backgroundMusicTrack: isPowerTopic ? 'tech_ambient' : 'calm_study',
        backgroundMusicVolume: 0.16,
        markerSfxEnabled: true,
        markerSfxVolume: 0.28,
        transitionSfxEnabled: true,
      },
      scenes,
      totalDurationSeconds: 10,
    });

    return { project, generatedBy: 'AI' };
  }

  // Deterministic pedagogical composer fallback (always works offline / under rate limits)
  const chunks = splitSourceIntoChunks(input.sourceText || '', desiredScenes);
  const rawScenes =
    chunks.length > 0
      ? chunks.map((c, idx) => ({
          title: c.title,
          narration: c.body,
          points: c.body
            .split(/[.!?]/)
            .map((s) => s.trim())
            .filter((s) => s.length > 8)
            .slice(0, 3),
          layout: (isPowerTopic && idx === 0
            ? 'technical_power'
            : idx % 3 === 1
            ? 'flowchart'
            : idx % 3 === 2
            ? 'chart'
            : 'visual_explainer') as 'technical_power' | 'flowchart' | 'chart' | 'visual_explainer',
        }))
      : isPowerTopic
      ? [
          {
            title: 'Como Funciona a Distribuição de Energia Elétrica',
            narration:
              'A energia elétrica percorre uma rede coordenada desde as torres de alta tensão, passando pela subestação e transformadores até chegar com segurança aos postes, edifícios e residências.',
            points: ['Torres de Alta Tensão', 'Subestação e Transformadores', 'Postes, Edifícios e Casas'],
            layout: 'technical_power' as const,
          },
          {
            title: 'Etapas da Redução de Tensão',
            narration:
              'Para viajar longas distâncias sem perdas, a eletricidade circula em alta tensão e depois é reduzida progressivamente nos transformadores até à tensão segura de consumo doméstico.',
            points: ['Geração', 'Alta Tensão', 'Transformação', 'Consumo Final'],
            layout: 'flowchart' as const,
          },
          {
            title: 'Subestações e Controlo de Carga',
            narration:
              'As subestações equilibram a carga entre zonas industriais e residenciais, isolando falhas automaticamente antes que afetem bairros inteiros.',
            points: ['Balanceamento de carga', 'Relés de proteção', 'Isolamento rápido'],
            layout: 'visual_explainer' as const,
          },
          {
            title: 'Eficiência e Segurança na Rede',
            narration:
              'Sistemas modernos de proteção e monitorização reduzem perdas técnicas e garantem fornecimento contínuo para hospitais, indústrias, escritórios e famílias.',
            points: ['Proteção', 'Eficiência', 'Continuidade'],
            layout: 'chart' as const,
          },
          {
            title: 'Postes de Distribuição e Ramais Urbanos',
            narration:
              'Nos bairros e avenidas, postes e cabos isolados levam energia estabilizada até cada edifício comercial e cada moradia ligada à rede.',
            points: ['Rede urbana segura', 'Aterramento técnico', 'Estabilidade de tensão'],
            layout: 'visual_explainer' as const,
          },
          {
            title: 'Energia Solar e Redes Inteligentes',
            narration:
              'Com contadores digitais e painéis solares integrados, os consumidores passam a acompanhar o consumo em tempo real e reduzir custos mensais.',
            points: ['Geração distribuída', 'Medição inteligente', 'Poupança energética'],
            layout: 'flowchart' as const,
          },
          {
            title: 'Manutenção Preventiva e Boas Práticas',
            narration:
              'Inspeções periódicas de cabos, disjuntores e transformadores previnem sobrecargas e prolongam a vida útil de toda a infraestrutura elétrica.',
            points: ['Inspeção térmica', 'Disjuntores calibrados', 'Zero sobrecargas'],
            layout: 'chart' as const,
          },
          {
            title: 'Resumo Visual e Aplicação Prática',
            narration:
              'Agora você domina o trajeto completo da energia elétrica — da geração de alta potência até cada tomada da sua casa ou empresa.',
            points: ['Rede integrada', 'Segurança elétrica', 'Energia sustentável'],
            layout: 'visual_explainer' as const,
          },
        ].slice(0, Math.max(4, desiredScenes))
      : Array.from({ length: desiredScenes }, (_, idx) => ({
          title:
            idx === 0
              ? `Introdução Visual: ${input.title}`
              : idx === desiredScenes - 1
              ? 'Resumo Executivo e Próximo Passo'
              : `Etapa ${idx}: Aplicando ${input.topic}`,
          narration:
            idx === 0
              ? `Nesta apresentação visual sobre ${input.topic}, vamos construir passo a passo os conceitos essenciais com clareza e exemplos práticos.`
              : `Na etapa ${idx}, aplicamos a estrutura visual de ${input.topic} para transformar teoria em resultados mensuráveis.`,
          points: [
            `Conceito-chave da etapa ${idx + 1}`,
            'Aplicação prática imediata',
            'Indicador de resultado',
          ],
          layout: (idx % 3 === 1 ? 'flowchart' : idx % 3 === 2 ? 'chart' : 'visual_explainer') as
            | 'flowchart'
            | 'chart'
            | 'visual_explainer',
        }));

  const fallbackUsedAssetKeys = new Set<string>();
  const fallbackNicheContext = `${input.title} ${input.topic}`;
  const scenes: WhiteboardSceneV2[] = rawScenes.map((sc, idx) => {
    const durationSeconds = estimateNarrationDurationSec(sc.narration, 1.0);
    return {
      id: nextWhiteboardId('sc'),
      sceneNumber: idx + 1,
      title: sc.title,
      pedagogicalGoal: `Explicar "${sc.title}" com composição visual progressiva`,
      narration: sc.narration,
      subtitleText: sc.narration,
      startTimeSec: 0,
      durationSeconds,
      transition: idx === 0 ? 'fade' : 'slide',
      elements: composeSceneElements({
        sceneIndex: idx,
        title: sc.title,
        points: sc.points,
        visualLayout: sc.layout,
        durationSeconds,
        markerColor: preset.config.markerColor,
        accentColor: preset.config.accentColor,
        includeCharacter: defaultStyleId === 'CHARACTERS',
        usedAssetKeys: fallbackUsedAssetKeys,
        nicheContext: fallbackNicheContext,
      }),
    };
  });

  const project = syncProjectTimeline({
    schemaVersion: 2,
    title: input.title.trim() || input.topic.trim(),
    topic: input.topic.trim() || input.title.trim(),
    creationMode: input.creationMode,
    aspectRatio: input.aspectRatio || '16:9',
    resolution: '1080p',
    fps: 30,
    presenterName: input.presenterName || 'HOT-M Studio',
    style: { ...preset.config },
    audio: {
      voiceEnabled: true,
      voiceLocale: input.voiceLocale || 'pt-PT',
      voiceRate: 1.0,
      voicePitch: 1.0,
      pauseBetweenScenesMs: 450,
      backgroundMusicTrack: isPowerTopic ? 'tech_ambient' : 'calm_study',
      backgroundMusicVolume: 0.16,
      markerSfxEnabled: true,
      markerSfxVolume: 0.28,
      transitionSfxEnabled: true,
    },
    scenes,
    totalDurationSeconds: 10,
  });

  return { project, generatedBy: 'COMPOSER_ENGINE' };
}
