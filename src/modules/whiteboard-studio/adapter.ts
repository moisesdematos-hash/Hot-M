import type {
  AspectRatio,
  VisualStyle,
  WhiteboardScene,
} from '@/modules/ai-studio/whiteboard-service';
import { getWhiteboardStylePreset } from './styles';
import type {
  WhiteboardCreationMode,
  WhiteboardElement,
  WhiteboardProjectV2,
  WhiteboardSceneV2,
  WhiteboardStyleId,
} from './types';

let wbCounter = 0;
export function nextWhiteboardId(prefix = 'wb'): string {
  wbCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${wbCounter.toString(36)}`;
}

/**
 * Recomputes deterministic start/end times for every scene and clamps element
 * timelines so narration, drawing strokes, and scene transitions stay synced.
 */
export function syncProjectTimeline(project: WhiteboardProjectV2): WhiteboardProjectV2 {
  let cursorSec = 0;
  const pauseSec = (project.audio.pauseBetweenScenesMs || 0) / 1000;

  const syncedScenes: WhiteboardSceneV2[] = project.scenes.map((scene, idx) => {
    const duration = Math.max(2, Number(scene.durationSeconds) || 8);
    const syncedElements = scene.elements.map((el) => {
      const safeStart = Math.max(0, Math.min(duration - 0.3, el.startTimeSec));
      const safeDur = Math.max(0.25, Math.min(duration - safeStart, el.durationSec));
      return {
        ...el,
        startTimeSec: Number(safeStart.toFixed(2)),
        durationSec: Number(safeDur.toFixed(2)),
      };
    });

    const out: WhiteboardSceneV2 = {
      ...scene,
      sceneNumber: idx + 1,
      startTimeSec: Number(cursorSec.toFixed(2)),
      durationSeconds: duration,
      elements: syncedElements,
    };
    cursorSec += duration + (idx < project.scenes.length - 1 ? pauseSec : 0);
    return out;
  });

  return {
    ...project,
    scenes: syncedScenes,
    totalDurationSeconds: Number(Math.max(2, cursorSec).toFixed(2)),
    updatedAt: new Date().toISOString(),
  };
}

function mapLegacyStyleToV2(style?: VisualStyle): WhiteboardStyleId {
  switch (style) {
    case 'CLASSIC_WHITEBOARD':
      return 'CLASSIC_BW';
    case 'CARTOON_ANIMATION':
      return 'CHARACTERS';
    case 'HYBRID_WHITEBOARD':
      return 'EDUCATIONAL';
    case 'COLORFUL_PREMIUM':
    default:
      return 'COLOR_ACCENTS';
  }
}

export function isWhiteboardSceneV2Array(scenes: unknown): scenes is WhiteboardSceneV2[] {
  return (
    Array.isArray(scenes) &&
    scenes.length > 0 &&
    typeof scenes[0] === 'object' &&
    scenes[0] !== null &&
    Array.isArray((scenes[0] as { elements?: unknown }).elements)
  );
}

/**
 * Converts legacy v1 WhiteboardScene[] (from whiteboard_projects.scenes JSONB)
 * into rich WhiteboardProjectV2 with positioned, time-sequenced animatable elements.
 */
export function legacyScenesToWhiteboardV2(params: {
  id?: string;
  title: string;
  topic?: string;
  visualStyle?: VisualStyle;
  aspectRatio?: AspectRatio;
  language?: string;
  presenterName?: string;
  scenes: WhiteboardScene[];
}): WhiteboardProjectV2 {
  const styleId = mapLegacyStyleToV2(params.visualStyle);
  const preset = getWhiteboardStylePreset(styleId);

  const scenesV2: WhiteboardSceneV2[] = (params.scenes || []).map((legacy, idx) => {
    const dur = Math.max(4, legacy.durationSeconds || 8);
    const elements: WhiteboardElement[] = [
      {
        id: nextWhiteboardId('title'),
        type: 'title',
        label: 'Título da Cena',
        x: 96,
        y: 84,
        width: 1120,
        height: 92,
        rotation: 0,
        startTimeSec: 0.1,
        durationSec: Math.min(1.6, dur * 0.22),
        animationType: 'write_text',
        color: preset.config.markerColor,
        text: legacy.title,
        fontSize: 54,
      },
      {
        id: nextWhiteboardId('ill'),
        type: 'illustration',
        label: `Ilustração (${legacy.illustration})`,
        x: 1320,
        y: 160,
        width: 440,
        height: 360,
        rotation: 0,
        startTimeSec: Math.min(1.2, dur * 0.18),
        durationSec: Math.min(2.4, dur * 0.34),
        animationType: 'draw_stroke',
        color: preset.config.markerColor,
        fillColor: legacy.accentColor || preset.config.accentColor,
        assetKey: legacy.illustration,
      },
    ];

    if (legacy.character && legacy.character !== 'none') {
      elements.push({
        id: nextWhiteboardId('char'),
        type: 'character',
        label: `Personagem (${legacy.character})`,
        x: 1380,
        y: 560,
        width: 320,
        height: 360,
        rotation: 0,
        startTimeSec: Math.min(1.8, dur * 0.25),
        durationSec: Math.min(1.8, dur * 0.22),
        animationType: 'draw_stroke',
        assetKey: legacy.character,
      });
    }

    (legacy.bullets || []).slice(0, 4).forEach((bullet, bIdx) => {
      const start = Math.min(dur - 1.2, 1.8 + bIdx * ((dur - 2.4) / Math.max(1, legacy.bullets.length)));
      elements.push({
        id: nextWhiteboardId('txt'),
        type: 'text',
        label: `Tópico ${bIdx + 1}`,
        x: 110,
        y: 250 + bIdx * 145,
        width: 1100,
        height: 100,
        rotation: 0,
        startTimeSec: Math.max(0.5, start),
        durationSec: 1.3,
        animationType: 'write_text',
        color: preset.config.markerColor,
        text: `• ${bullet}`,
        fontSize: 34,
      });
    });

    return {
      id: legacy.id || nextWhiteboardId('sc'),
      sceneNumber: idx + 1,
      title: legacy.title,
      pedagogicalGoal: `Explicar "${legacy.title}" com clareza visual`,
      narration: legacy.narration || legacy.title,
      subtitleText: legacy.subtitleText || legacy.narration || legacy.title,
      startTimeSec: 0,
      durationSeconds: dur,
      transition: legacy.transition || 'fade',
      customAudioDataUrl: legacy.audioDataUrl,
      elements,
    };
  });

  const locale =
    params.language === 'en'
      ? 'en-US'
      : params.language === 'es'
      ? 'es-ES'
      : params.language === 'fr'
      ? 'fr-FR'
      : params.language === 'pt-AO'
      ? 'pt-AO'
      : 'pt-PT';

  return syncProjectTimeline({
    schemaVersion: 2,
    id: params.id,
    title: params.title,
    topic: params.topic || params.title,
    creationMode: 'IDEA',
    aspectRatio: params.aspectRatio || '16:9',
    resolution: '1080p',
    fps: 30,
    presenterName: params.presenterName || 'HOT-M Studio',
    style: { ...preset.config },
    audio: {
      voiceEnabled: true,
      voiceLocale: locale,
      voiceRate: 1.0,
      voicePitch: 1.0,
      pauseBetweenScenesMs: 400,
      backgroundMusicTrack: 'calm_study',
      backgroundMusicVolume: 0.18,
      markerSfxEnabled: true,
      markerSfxVolume: 0.28,
      transitionSfxEnabled: true,
    },
    scenes: scenesV2.length > 0 ? scenesV2 : createBlankWhiteboardProjectV2({ title: params.title }).scenes,
    totalDurationSeconds: 8,
  });
}

/**
 * Projects WhiteboardProjectV2 scenes back to legacy WhiteboardScene[] for
 * backward compatibility with SRT generators and legacy LMS modals.
 */
export function whiteboardV2ToLegacyScenes(project: WhiteboardProjectV2): WhiteboardScene[] {
  return project.scenes.map((sec, idx) => {
    const textBullets = sec.elements
      .filter((e) => e.type === 'text' && e.text)
      .map((e) => e.text!.replace(/^[•\-*]\s*/, '').trim())
      .slice(0, 4);

    return {
      id: sec.id,
      sceneNumber: idx + 1,
      title: sec.title,
      narration: sec.narration,
      subtitleText: sec.subtitleText || sec.narration,
      bullets: textBullets.length > 0 ? textBullets : [sec.pedagogicalGoal],
      illustration: 'brain',
      character: 'professor',
      expression: 'explaining',
      accentColor: project.style.accentColor,
      transition: sec.transition === 'wipe' || sec.transition === 'none' ? 'fade' : sec.transition,
      durationSeconds: sec.durationSeconds,
      audioDataUrl: sec.customAudioDataUrl,
    };
  });
}

export function createBlankWhiteboardProjectV2(params: {
  title: string;
  topic?: string;
  creationMode?: WhiteboardCreationMode;
  styleId?: WhiteboardStyleId;
}): WhiteboardProjectV2 {
  const preset = getWhiteboardStylePreset(params.styleId || 'COLOR_ACCENTS');
  const title = params.title.trim() || 'Novo Vídeo Whiteboard 2.0';

  return syncProjectTimeline({
    schemaVersion: 2,
    title,
    topic: params.topic || title,
    creationMode: params.creationMode || 'IDEA',
    aspectRatio: '16:9',
    resolution: '1080p',
    fps: 30,
    presenterName: 'HOT-M Studio',
    style: { ...preset.config },
    audio: {
      voiceEnabled: true,
      voiceLocale: 'pt-PT',
      voiceRate: 1.0,
      voicePitch: 1.0,
      pauseBetweenScenesMs: 400,
      backgroundMusicTrack: 'calm_study',
      backgroundMusicVolume: 0.18,
      markerSfxEnabled: true,
      markerSfxVolume: 0.28,
      transitionSfxEnabled: true,
    },
    scenes: [
      {
        id: nextWhiteboardId('sc'),
        sceneNumber: 1,
        title,
        pedagogicalGoal: 'Introduzir visualmente o tema principal ao espectador',
        narration: `Bem-vindo! Hoje vamos explorar de forma visual e clara: ${title}.`,
        subtitleText: `Bem-vindo! Hoje vamos explorar: ${title}.`,
        startTimeSec: 0,
        durationSeconds: 8,
        transition: 'fade',
        elements: [
          {
            id: nextWhiteboardId('title'),
            type: 'title',
            label: 'Título Principal',
            x: 120,
            y: 90,
            width: 1680,
            height: 100,
            rotation: 0,
            startTimeSec: 0.2,
            durationSec: 1.8,
            animationType: 'write_text',
            color: preset.config.markerColor,
            text: title,
            fontSize: 58,
          },
          {
            id: nextWhiteboardId('ill'),
            type: 'illustration',
            label: 'Ilustração Central',
            x: 220,
            y: 260,
            width: 520,
            height: 460,
            rotation: 0,
            startTimeSec: 1.8,
            durationSec: 2.8,
            animationType: 'draw_stroke',
            color: preset.config.markerColor,
            fillColor: preset.config.accentColor,
            assetKey: 'lightbulb_idea',
          },
          {
            id: nextWhiteboardId('arr'),
            type: 'arrow',
            label: 'Seta de Fluxo',
            x: 780,
            y: 470,
            width: 240,
            height: 60,
            rotation: 0,
            startTimeSec: 4.4,
            durationSec: 1.0,
            animationType: 'flow_arrow',
            color: preset.config.accentColor,
            points: [
              { x: 780, y: 500 },
              { x: 1020, y: 500 },
            ],
          },
          {
            id: nextWhiteboardId('txt'),
            type: 'text',
            label: 'Explicação Chave',
            x: 1060,
            y: 360,
            width: 720,
            height: 260,
            rotation: 0,
            startTimeSec: 5.2,
            durationSec: 2.0,
            animationType: 'write_text',
            color: preset.config.markerColor,
            text: 'Conceitos explicados por etapas com desenho progressivo sincronizado.',
            fontSize: 38,
          },
        ],
      },
    ],
    totalDurationSeconds: 8,
  });
}

/**
 * Cria um projeto promocional de 8 segundos (2 cenas de 4s, 720p) otimizado
 * para rodar em loop automático nos cards do Hotplace HOT-M.
 */
export function createHotplace8sCoverProject(productTitle: string): WhiteboardProjectV2 {
  const safeTitle = (productTitle || 'Produto Digital HOT-M').trim().slice(0, 72);
  const preset = getWhiteboardStylePreset('COLOR_ACCENTS');

  return syncProjectTimeline({
    schemaVersion: 2,
    title: `Capa Vídeo 8s — ${safeTitle}`,
    topic: safeTitle,
    creationMode: 'IDEA',
    aspectRatio: '16:9',
    resolution: '720p',
    fps: 30,
    presenterName: 'HOT-M Hotplace',
    style: { ...preset.config },
    audio: {
      voiceEnabled: false,
      voiceLocale: 'pt-AO',
      voiceRate: 1.05,
      voicePitch: 1.0,
      pauseBetweenScenesMs: 0,
      backgroundMusicTrack: 'corporate_pulse',
      backgroundMusicVolume: 0.22,
      markerSfxEnabled: true,
      markerSfxVolume: 0.25,
      transitionSfxEnabled: true,
    },
    scenes: [
      {
        id: nextWhiteboardId('sc'),
        sceneNumber: 1,
        title: 'Gancho Visual (0–4s)',
        pedagogicalGoal: 'Captar atenção imediata no Hotplace com o nome do produto',
        narration: `Descubra ${safeTitle} agora na HOT-M.`,
        subtitleText: safeTitle,
        startTimeSec: 0,
        durationSeconds: 4,
        transition: 'fade',
        elements: [
          {
            id: nextWhiteboardId('ttl'),
            type: 'title',
            label: 'Título do Produto',
            x: 110,
            y: 90,
            width: 1700,
            height: 150,
            rotation: 0,
            startTimeSec: 0.1,
            durationSec: 1.4,
            animationType: 'write_text',
            color: preset.config.markerColor,
            text: safeTitle,
            fontSize: 64,
          },
          {
            id: nextWhiteboardId('ill'),
            type: 'illustration',
            label: 'Ícone Destaque',
            x: 240,
            y: 320,
            width: 420,
            height: 420,
            rotation: 0,
            startTimeSec: 1.0,
            durationSec: 1.6,
            animationType: 'draw_stroke',
            color: preset.config.markerColor,
            fillColor: preset.config.accentColor,
            assetKey: 'lightbulb_idea',
          },
          {
            id: nextWhiteboardId('txt'),
            type: 'text',
            label: 'Promessa Rápida',
            x: 760,
            y: 410,
            width: 1020,
            height: 240,
            rotation: 0,
            startTimeSec: 2.0,
            durationSec: 1.6,
            animationType: 'write_text',
            color: preset.config.accentColor,
            text: 'Método prático • Acesso imediato • Resultados reais',
            fontSize: 44,
          },
        ],
      },
      {
        id: nextWhiteboardId('sc'),
        sceneNumber: 2,
        title: 'Chamada para Ação (4–8s)',
        pedagogicalGoal: 'Converter cliques com Multicaixa Express e entrega instantânea',
        narration: 'Garanta já o seu acesso imediato com Multicaixa Express na HOT-M!',
        subtitleText: 'Acesso Imediato • Multicaixa Express',
        startTimeSec: 4,
        durationSeconds: 4,
        transition: 'slide',
        elements: [
          {
            id: nextWhiteboardId('ttl'),
            type: 'title',
            label: 'CTA Principal',
            x: 110,
            y: 120,
            width: 1700,
            height: 140,
            rotation: 0,
            startTimeSec: 0.15,
            durationSec: 1.3,
            animationType: 'write_text',
            color: preset.config.accentColor,
            text: 'GARANTA O SEU ACESSO HOJE!',
            fontSize: 66,
          },
          {
            id: nextWhiteboardId('arr'),
            type: 'arrow',
            label: 'Seta de Conversão',
            x: 420,
            y: 480,
            width: 300,
            height: 60,
            rotation: 0,
            startTimeSec: 1.3,
            durationSec: 0.9,
            animationType: 'flow_arrow',
            color: preset.config.accentColor,
            points: [
              { x: 420, y: 510 },
              { x: 720, y: 510 },
            ],
          },
          {
            id: nextWhiteboardId('txt'),
            type: 'text',
            label: 'Entrega & Pagamento',
            x: 780,
            y: 380,
            width: 980,
            height: 280,
            rotation: 0,
            startTimeSec: 2.0,
            durationSec: 1.7,
            animationType: 'write_text',
            color: preset.config.markerColor,
            text: '✓ Multicaixa Express & Referência\n✓ Entrega Automática na HOT-M',
            fontSize: 44,
          },
        ],
      },
    ],
    totalDurationSeconds: 8,
  });
}
