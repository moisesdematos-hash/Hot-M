import { describe, expect, it } from 'vitest';
import {
  getExportPixelDimensions,
  WhiteboardElementTypeEnum,
  WhiteboardProjectV2Schema,
} from '@/modules/whiteboard-studio/types';
import {
  getWhiteboardStylePreset,
  WHITEBOARD_STYLE_LIST,
} from '@/modules/whiteboard-studio/styles';
import {
  createBlankWhiteboardProjectV2,
  isWhiteboardSceneV2Array,
  legacyScenesToWhiteboardV2,
  syncProjectTimeline,
  whiteboardV2ToLegacyScenes,
} from '@/modules/whiteboard-studio/adapter';
import type { WhiteboardScene } from '@/modules/ai-studio/whiteboard-service';

describe('Whiteboard Studio 2.0 — Phase 1 Architecture & Schema', () => {
  it('provides all 8 configurable visual whiteboard styles and 15 animatable element types', () => {
    expect(WHITEBOARD_STYLE_LIST).toHaveLength(8);
    expect(WhiteboardElementTypeEnum.options).toHaveLength(15);

    const names = new Set(WHITEBOARD_STYLE_LIST.map((s) => s.name));
    expect(names.size).toBe(8);

    expect(getWhiteboardStylePreset('TECHNICAL').paperPattern).toBe('blueprint');
    expect(getWhiteboardStylePreset('UNKNOWN').id).toBe('COLOR_ACCENTS');

    expect(getExportPixelDimensions('720p', '16:9')).toEqual({ width: 1280, height: 720 });
    expect(getExportPixelDimensions('1080p', '16:9')).toEqual({ width: 1920, height: 1080 });
    expect(getExportPixelDimensions('4k', '16:9')).toEqual({ width: 3840, height: 2160 });
  });

  it('creates a valid blank WhiteboardProjectV2 and synchronizes scene/element timelines deterministically', () => {
    const project = createBlankWhiteboardProjectV2({
      title: 'Distribuição de Energia Elétrica',
      styleId: 'TECHNICAL',
      creationMode: 'IDEA',
    });

    expect(WhiteboardProjectV2Schema.safeParse(project).success).toBe(true);
    expect(isWhiteboardSceneV2Array(project.scenes)).toBe(true);

    // Add a second scene and verify exact startTimeSec & totalDurationSeconds calculation
    project.scenes.push({
      ...project.scenes[0]!,
      id: 'sc_2',
      sceneNumber: 2,
      title: 'Subestação e Transformadores',
      durationSeconds: 10,
    });
    const synced = syncProjectTimeline(project);
    expect(synced.scenes[0]!.startTimeSec).toBe(0);
    expect(synced.scenes[1]!.startTimeSec).toBe(8.4); // 8s + 0.4s pause
    expect(synced.totalDurationSeconds).toBe(18.4);
  });

  it('migrates legacy v1 WhiteboardScene[] to WhiteboardProjectV2 and projects back without data loss', () => {
    const legacy: WhiteboardScene[] = [
      {
        id: 'leg_1',
        sceneNumber: 1,
        title: 'Introdução ao Mercado',
        narration: 'Vamos entender os três pilares do negócio digital.',
        subtitleText: 'Os três pilares do negócio digital.',
        bullets: ['Audiência qualificada', 'Oferta irresistível', 'Entrega automática'],
        illustration: 'rocket',
        character: 'professor',
        expression: 'explaining',
        accentColor: '#ea580c',
        transition: 'fade',
        durationSeconds: 9,
      },
    ];

    const v2 = legacyScenesToWhiteboardV2({
      title: 'Negócio Digital',
      visualStyle: 'CLASSIC_WHITEBOARD',
      scenes: legacy,
    });

    expect(WhiteboardProjectV2Schema.safeParse(v2).success).toBe(true);
    expect(v2.style.styleId).toBe('CLASSIC_BW');
    expect(v2.scenes[0]!.elements.length).toBeGreaterThanOrEqual(5);

    const projected = whiteboardV2ToLegacyScenes(v2);
    expect(projected).toHaveLength(1);
    expect(projected[0]!.title).toBe('Introdução ao Mercado');
    expect(projected[0]!.bullets).toHaveLength(3);
  });
});
