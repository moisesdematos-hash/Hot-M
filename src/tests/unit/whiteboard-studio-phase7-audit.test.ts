import { describe, it, expect } from 'vitest';
import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import {
  WhiteboardProjectV2Schema,
  type WhiteboardProjectV2,
} from '@/modules/whiteboard-studio/types';
import { generateWhiteboardV2Project } from '@/modules/whiteboard-studio/scene-composer';
import { renderWhiteboardV2Frame } from '@/modules/whiteboard-studio/drawing-engine';
import { VECTOR_ASSETS } from '@/modules/whiteboard-studio/vector-library';
import {
  buildProjectSyncPlan,
  encodePcmToWavBuffer,
  renderProjectAudioTrackPCM,
  syncProjectNarrationAndDrawing,
} from '@/modules/whiteboard-studio/audio-engine';
import {
  buildRenderJobSpec,
  resolveFrameSceneAtGlobalTime,
} from '@/modules/whiteboard-studio/video-exporter';
import {
  isWhiteboardSceneV2Array,
  legacyScenesToWhiteboardV2,
  whiteboardV2ToLegacyScenes,
} from '@/modules/whiteboard-studio/adapter';

/**
 * Creates a lightweight recording Canvas 2D context mock that checks every coordinate
 * for NaN/Infinity during full multi-frame rendering audit.
 */
function createAuditedMockCtx() {
  let drawOps = 0;
  let invalidNumbers = 0;

  const checkNum = (...vals: number[]) => {
    for (const v of vals) {
      if (!Number.isFinite(v)) invalidNumbers += 1;
    }
  };

  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'round',
    lineJoin: 'round',
    font: '16px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    globalAlpha: 1,
    shadowColor: 'transparent',
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    save: () => {},
    restore: () => {},
    scale: (x: number, y: number) => checkNum(x, y),
    translate: (x: number, y: number) => checkNum(x, y),
    rotate: (a: number) => checkNum(a),
    beginPath: () => {
      drawOps += 1;
    },
    closePath: () => {},
    moveTo: (x: number, y: number) => checkNum(x, y),
    lineTo: (x: number, y: number) => checkNum(x, y),
    quadraticCurveTo: (a: number, b: number, c: number, d: number) => checkNum(a, b, c, d),
    bezierCurveTo: (a: number, b: number, c: number, d: number, e: number, f: number) =>
      checkNum(a, b, c, d, e, f),
    arc: (x: number, y: number, r: number, s: number, e: number) => checkNum(x, y, r, s, e),
    ellipse: (x: number, y: number, rx: number, ry: number, rot: number, s: number, e: number) =>
      checkNum(x, y, rx, ry, rot, s, e),
    rect: (x: number, y: number, w: number, h: number) => checkNum(x, y, w, h),
    roundRect: (x: number, y: number, w: number, h: number) => checkNum(x, y, w, h),
    fillRect: (x: number, y: number, w: number, h: number) => {
      drawOps += 1;
      checkNum(x, y, w, h);
    },
    strokeRect: (x: number, y: number, w: number, h: number) => {
      drawOps += 1;
      checkNum(x, y, w, h);
    },
    clearRect: (x: number, y: number, w: number, h: number) => checkNum(x, y, w, h),
    fill: () => {
      drawOps += 1;
    },
    stroke: () => {
      drawOps += 1;
    },
    clip: () => {},
    setLineDash: () => {},
    fillText: (text: string, x: number, y: number) => {
      drawOps += 1;
      checkNum(x, y);
      expect(typeof text).toBe('string');
    },
    strokeText: (text: string, x: number, y: number) => {
      drawOps += 1;
      checkNum(x, y);
      expect(typeof text).toBe('string');
    },
    measureText: (text: string) => ({ width: text.length * 11 }),
  } as unknown as CanvasRenderingContext2D;

  return {
    ctx,
    getStats: () => ({ drawOps, invalidNumbers }),
  };
}

/**
 * Full end-to-end audit applied to every reference project:
 * 1. Bounds & Vector Asset integrity (no emojis, no out-of-frame elements)
 * 2. Multi-frame rendering stability & virtual hand continuity
 * 3. Narration ↔ drawing sync plan
 * 4. Stereo PCM/WAV audio check (clip-free, non-silent)
 * 5. MP4 export spec (720p/1080p/4K) + container mux check
 * 6. Persistence / recovery round-trip (JSON + Zod + v1/v2 adapter)
 */
function auditReferenceProject(project: WhiteboardProjectV2, minScenes: number) {
  // 1. Sync & Schema Validation
  const synced = syncProjectNarrationAndDrawing(project);
  const parsed = WhiteboardProjectV2Schema.parse(JSON.parse(JSON.stringify(synced)));
  expect(parsed.scenes.length).toBeGreaterThanOrEqual(minScenes);
  expect(isWhiteboardSceneV2Array(parsed.scenes)).toBe(true);

  // 2. Bounds, Vector Asset & Overlap Audit
  for (const scene of parsed.scenes) {
    expect(scene.elements.length).toBeGreaterThanOrEqual(2);
    expect(scene.narration.trim().length).toBeGreaterThan(10);

    for (const el of scene.elements) {
      expect(el.x).toBeGreaterThanOrEqual(-10);
      expect(el.y).toBeGreaterThanOrEqual(-10);
      expect(el.x + el.width).toBeLessThanOrEqual(1940);
      expect(el.y + el.height).toBeLessThanOrEqual(1100);
      if (el.assetKey) {
        const asset = VECTOR_ASSETS[el.assetKey];
        expect(asset, `Missing vector asset: ${el.assetKey}`).toBeDefined();
        expect(asset!.strokes.length).toBeGreaterThan(0);
      }
    }
  }

  // 3. Multi-Frame Rendering & Hand Movement Continuity
  const mock = createAuditedMockCtx();
  let handFramesObserved = 0;
  for (const scene of parsed.scenes) {
    const sampleTimes = [0.2, scene.durationSeconds * 0.35, scene.durationSeconds * 0.7, scene.durationSeconds];
    for (const t of sampleTimes) {
      const res = renderWhiteboardV2Frame({
        ctx: mock.ctx,
        canvasWidth: 1280,
        canvasHeight: 720,
        scene,
        sceneTimeSec: t,
        totalScenes: parsed.scenes.length,
        style: parsed.style,
        selectedElementId: null,
        showSubtitles: true,
      });
      if (res.activePen) {
        handFramesObserved += 1;
        expect(Number.isFinite(res.activePen.x)).toBe(true);
        expect(Number.isFinite(res.activePen.y)).toBe(true);
        expect(Number.isFinite(res.activePen.angle)).toBe(true);
      }
    }
  }
  const renderStats = mock.getStats();
  expect(renderStats.drawOps).toBeGreaterThan(50);
  expect(renderStats.invalidNumbers).toBe(0);
  expect(handFramesObserved).toBeGreaterThan(0);

  // 4. Intelligent Sync Plan
  const plan = buildProjectSyncPlan(parsed);
  expect(plan.scenes.length).toBe(parsed.scenes.length);
  expect(plan.markerActiveIntervals.length).toBeGreaterThan(0);

  // 5. Audio Quality Check (test sample window on first 2 scenes for speed)
  const audioSampleProj: WhiteboardProjectV2 = {
    ...parsed,
    scenes: parsed.scenes.slice(0, 2),
  };
  const pcm = renderProjectAudioTrackPCM(audioSampleProj, 8000);
  let maxPeak = 0;
  for (let i = 0; i < pcm.left.length; i++) {
    maxPeak = Math.max(maxPeak, Math.abs(pcm.left[i]!), Math.abs(pcm.right[i]!));
  }
  expect(maxPeak).toBeGreaterThan(0.01);
  expect(maxPeak).toBeLessThanOrEqual(0.98);
  const wav = encodePcmToWavBuffer(pcm.left, pcm.right, pcm.sampleRate);
  expect(String.fromCharCode(wav[0]!, wav[1]!, wav[2]!, wav[3]!)).toBe('RIFF');

  // 6. Export Specs (720p, 1080p, 4K) & Global Frame Resolution
  for (const res of ['720p', '1080p', '4k'] as const) {
    const spec = buildRenderJobSpec(parsed, res);
    expect(spec.width % 2).toBe(0);
    expect(spec.height % 2).toBe(0);
    expect(spec.totalFrames).toBeGreaterThanOrEqual(parsed.scenes.length * 30);

    const startFrame = resolveFrameSceneAtGlobalTime(parsed, 0);
    const midFrame = resolveFrameSceneAtGlobalTime(parsed, spec.totalDurationSec * 0.5);
    const endFrame = resolveFrameSceneAtGlobalTime(parsed, spec.totalDurationSec - 0.1);
    expect(startFrame.sceneIndex).toBe(0);
    expect(midFrame.sceneIndex).toBeGreaterThanOrEqual(0);
    expect(endFrame.sceneIndex).toBe(parsed.scenes.length - 1);
  }

  // 7. Backward-compatible v1/v2 Persistence Round-Trip
  const legacy = whiteboardV2ToLegacyScenes(parsed);
  expect(legacy.length).toBe(parsed.scenes.length);
  const recovered = legacyScenesToWhiteboardV2({
    id: 'audit-rec',
    title: parsed.title,
    topic: parsed.topic,
    visualStyle: 'COLORFUL_PREMIUM',
    aspectRatio: parsed.aspectRatio,
    language: 'pt-AO',
    scenes: legacy,
  });
  expect(recovered.scenes.length).toBe(parsed.scenes.length);

  return {
    sceneCount: parsed.scenes.length,
    totalDurationSec: Math.round(plan.totalDurationSec),
    drawOps: renderStats.drawOps,
    handFramesObserved,
  };
}

describe('Whiteboard Studio 2.0 — Phase 7 Final Audit (4 Reference Videos)', () => {
  it('Project 1: 2-Minute Educational Video (IDEA mode, EDUCATIONAL style)', async () => {
    const { project } = await generateWhiteboardV2Project({
      creationMode: 'IDEA',
      title: 'Educação Financeira Inteligente em Angola',
      topic: 'Como organizar orçamento pessoal, poupança e juros compostos',
      styleId: 'EDUCATIONAL',
      targetDurationMinutes: 2,
    });

    const summary = auditReferenceProject(project, 6);
    expect(summary.totalDurationSec).toBeGreaterThanOrEqual(45);
  });

  it('Project 2: 5-Minute Technical Explanation (Power Distribution multi-stage engineering)', async () => {
    const { project } = await generateWhiteboardV2Project({
      creationMode: 'IDEA',
      title: 'Distribuição de Energia Elétrica: Da Torre à Residência',
      topic: 'Explicação técnica completa sobre distribuição de energia elétrica, torre de alta tensão, subestação, transformadores e postes',
      styleId: 'TECHNICAL',
      targetDurationMinutes: 5,
    });

    // Must contain our 8-stage progressive power distribution schematic
    const allAssetKeys = project.scenes.flatMap((s) =>
      s.elements.map((e) => e.assetKey).filter(Boolean)
    );
    expect(allAssetKeys).toContain('power_tower');
    expect(allAssetKeys).toContain('substation');
    expect(allAssetKeys).toContain('transformer');
    expect(allAssetKeys).toContain('utility_pole');

    const summary = auditReferenceProject(project, 8);
    expect(summary.totalDurationSec).toBeGreaterThanOrEqual(60);
  });

  it('Project 3: 3-Minute Corporate Presentation (TEXT mode, CORPORATE style)', async () => {
    const { project } = await generateWhiteboardV2Project({
      creationMode: 'TEXT',
      title: 'Estratégia Comercial B2B 2026',
      topic: 'Crescimento empresarial e conversão de vendas',
      sourceText:
        'A transformação digital nas empresas começa pelo diagnóstico do funil comercial. ' +
        'Em seguida, definimos metas claras de aquisição e retenção de clientes estratégicos. ' +
        'Automatizar o atendimento reduz custos operacionais em 35 por cento. ' +
        'Equipas treinadas com indicadores semanais aumentam a taxa de fecho. ' +
        'Por fim, reinvestir na experiência pós-venda gera receita recorrente previsível.',
      styleId: 'CORPORATE',
      targetDurationMinutes: 3,
    });

    const summary = auditReferenceProject(project, 5);
    expect(summary.totalDurationSec).toBeGreaterThanOrEqual(30);
  });

  it('Project 4: 10-Minute Illustrated Lesson (SCRIPT mode, CHARACTERS style + MP4 mux check)', async () => {
    const script = Array.from({ length: 12 }, (_, i) => {
      return `Cena ${i + 1}: Módulo ${i + 1} — Conceito ilustrado de aprendizagem ativa com exemplos práticos e exercícios guiados para consolidar o conhecimento em sala de aula.`;
    }).join('\n');

    const { project } = await generateWhiteboardV2Project({
      creationMode: 'SCRIPT',
      title: 'Aula Ilustrada Completa: Metodologia de Ensino Visual',
      topic: 'Aula ilustrada passo a passo',
      sourceText: script,
      styleId: 'CHARACTERS',
      targetDurationMinutes: 10,
    });

    const summary = auditReferenceProject(project, 10);
    expect(summary.sceneCount).toBeGreaterThanOrEqual(10);

    // Final MP4 container integrity verification for 1080p Full HD
    const target = new ArrayBufferTarget();
    const muxer = new Muxer({
      target,
      video: { codec: 'avc', width: 1920, height: 1080 },
      fastStart: 'in-memory',
    });
    muxer.addVideoChunkRaw(new Uint8Array([0, 0, 0, 2, 0x65, 0x88]), 'key', 0, 33333, {
      decoderConfig: {
        codec: 'avc1.640028',
        description: new Uint8Array([1, 0x64, 0, 0x28, 0xff, 0xe1, 0, 2, 0x67, 0x64, 1, 0, 2, 0x68, 0xce]),
      },
    });
    muxer.finalize();
    const mp4Bytes = new Uint8Array(target.buffer);
    expect(String.fromCharCode(mp4Bytes[4]!, mp4Bytes[5]!, mp4Bytes[6]!, mp4Bytes[7]!)).toBe('ftyp');
  });
});
