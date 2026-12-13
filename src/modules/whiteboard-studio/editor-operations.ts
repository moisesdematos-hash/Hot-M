import { getWhiteboardStylePreset } from './styles';
import { nextWhiteboardId, syncProjectTimeline } from './adapter';
import { estimateNarrationDurationSec } from './scene-composer';
import type {
  WhiteboardElement,
  WhiteboardProjectV2,
  WhiteboardSceneV2,
  WhiteboardStyleId,
} from './types';

export function addElementToScene(
  project: WhiteboardProjectV2,
  sceneId: string,
  element: WhiteboardElement
): WhiteboardProjectV2 {
  return syncProjectTimeline({
    ...project,
    scenes: project.scenes.map((s) =>
      s.id === sceneId ? { ...s, elements: [...s.elements, element] } : s
    ),
  });
}

export function updateElementInScene(
  project: WhiteboardProjectV2,
  sceneId: string,
  elementId: string,
  patch: Partial<WhiteboardElement>
): WhiteboardProjectV2 {
  return syncProjectTimeline({
    ...project,
    scenes: project.scenes.map((s) =>
      s.id === sceneId
        ? {
            ...s,
            elements: s.elements.map((el) =>
              el.id === elementId ? { ...el, ...patch } : el
            ),
          }
        : s
    ),
  });
}

export function deleteElementFromScene(
  project: WhiteboardProjectV2,
  sceneId: string,
  elementId: string
): WhiteboardProjectV2 {
  return syncProjectTimeline({
    ...project,
    scenes: project.scenes.map((s) =>
      s.id === sceneId
        ? { ...s, elements: s.elements.filter((el) => el.id !== elementId) }
        : s
    ),
  });
}

export function duplicateSceneV2(
  project: WhiteboardProjectV2,
  sceneId: string
): WhiteboardProjectV2 {
  const idx = project.scenes.findIndex((s) => s.id === sceneId);
  if (idx === -1) return project;
  const orig = project.scenes[idx]!;
  const clone: WhiteboardSceneV2 = {
    ...orig,
    id: nextWhiteboardId('sc'),
    title: `${orig.title} (Cópia)`,
    elements: orig.elements.map((el) => ({ ...el, id: nextWhiteboardId('el') })),
  };
  const next = [...project.scenes];
  next.splice(idx + 1, 0, clone);
  return syncProjectTimeline({ ...project, scenes: next });
}

export function reorderScenesV2(
  project: WhiteboardProjectV2,
  fromIdx: number,
  toIdx: number
): WhiteboardProjectV2 {
  if (
    fromIdx < 0 ||
    toIdx < 0 ||
    fromIdx >= project.scenes.length ||
    toIdx >= project.scenes.length ||
    fromIdx === toIdx
  ) {
    return project;
  }
  const next = [...project.scenes];
  const [moved] = next.splice(fromIdx, 1);
  if (!moved) return project;
  next.splice(toIdx, 0, moved);
  return syncProjectTimeline({ ...project, scenes: next });
}

export function deleteSceneV2(
  project: WhiteboardProjectV2,
  sceneId: string
): WhiteboardProjectV2 {
  if (project.scenes.length <= 1) return project;
  return syncProjectTimeline({
    ...project,
    scenes: project.scenes.filter((s) => s.id !== sceneId),
  });
}

export function addBlankSceneV2(project: WhiteboardProjectV2): WhiteboardProjectV2 {
  const num = project.scenes.length + 1;
  const newScene: WhiteboardSceneV2 = {
    id: nextWhiteboardId('sc'),
    sceneNumber: num,
    title: `Cena ${num} — Novo Conceito`,
    pedagogicalGoal: 'Explicar o próximo passo de forma clara e progressiva',
    narration: 'Nesta cena, apresentamos o próximo passo prático com ilustrações desenhadas ao vivo.',
    subtitleText: 'Apresentamos o próximo passo prático com ilustrações desenhadas ao vivo.',
    startTimeSec: 0,
    durationSeconds: 8,
    transition: 'slide',
    elements: [
      {
        id: nextWhiteboardId('title'),
        type: 'title',
        label: 'Título da Cena',
        x: 110,
        y: 75,
        width: 1700,
        height: 92,
        rotation: 0,
        startTimeSec: 0.1,
        durationSec: 1.5,
        animationType: 'write_text',
        color: project.style.markerColor,
        text: `Cena ${num} — Novo Conceito`,
        fontSize: 52,
      },
      {
        id: nextWhiteboardId('ill'),
        type: 'illustration',
        label: 'Ilustração',
        x: 200,
        y: 260,
        width: 460,
        height: 420,
        rotation: 0,
        startTimeSec: 1.6,
        durationSec: 2.5,
        animationType: 'draw_stroke',
        color: project.style.markerColor,
        fillColor: project.style.accentColor,
        assetKey: 'lightbulb_idea',
      },
    ],
  };
  return syncProjectTimeline({
    ...project,
    scenes: [...project.scenes, newScene],
  });
}

export function applyVisualStyleToProject(
  project: WhiteboardProjectV2,
  styleId: WhiteboardStyleId
): WhiteboardProjectV2 {
  const preset = getWhiteboardStylePreset(styleId);
  return {
    ...project,
    style: { ...preset.config },
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Automatically recalculates scene duration from narration and evenly staggers
 * all drawing/text elements across the scene duration for clean sync.
 */
export function autoSyncSceneElementsTiming(
  project: WhiteboardProjectV2,
  sceneId: string
): WhiteboardProjectV2 {
  return syncProjectTimeline({
    ...project,
    scenes: project.scenes.map((scene) => {
      if (scene.id !== sceneId) return scene;
      const targetDur = estimateNarrationDurationSec(
        scene.narration,
        project.audio.voiceRate || 1.0
      );
      const count = Math.max(1, scene.elements.length);
      const usableWindow = Math.max(2, targetDur - 0.8);
      const slice = usableWindow / count;

      const syncedEls = scene.elements.map((el, idx) => ({
        ...el,
        startTimeSec: Number((0.15 + idx * slice * 0.88).toFixed(2)),
        durationSec: Number(Math.max(0.6, Math.min(3.0, slice * 0.95)).toFixed(2)),
      }));

      return {
        ...scene,
        durationSeconds: targetDur,
        elements: syncedEls,
      };
    }),
  });
}

/**
 * Returns the topmost element covering virtual canvas coordinate (vx, vy) in 1920x1080 space.
 */
export function hitTestElementAtVirtualPoint(
  scene: WhiteboardSceneV2,
  vx: number,
  vy: number
): WhiteboardElement | null {
  for (let i = scene.elements.length - 1; i >= 0; i--) {
    const el = scene.elements[i]!;
    if (
      vx >= el.x - 10 &&
      vx <= el.x + el.width + 10 &&
      vy >= el.y - 10 &&
      vy <= el.y + el.height + 10
    ) {
      return el;
    }
  }
  return null;
}
