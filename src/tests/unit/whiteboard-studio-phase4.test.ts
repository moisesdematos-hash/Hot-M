import { describe, expect, it } from 'vitest';
import { createBlankWhiteboardProjectV2 } from '@/modules/whiteboard-studio/adapter';
import {
  addBlankSceneV2,
  addElementToScene,
  applyVisualStyleToProject,
  autoSyncSceneElementsTiming,
  deleteElementFromScene,
  deleteSceneV2,
  duplicateSceneV2,
  hitTestElementAtVirtualPoint,
  reorderScenesV2,
  updateElementInScene,
} from '@/modules/whiteboard-studio/editor-operations';

describe('Whiteboard Studio 2.0 — Phase 4 Interactive Editor & Multi-Track Timeline', () => {
  it('supports adding, moving, resizing, hit-testing and deleting elements on canvas', () => {
    let proj = createBlankWhiteboardProjectV2({ title: 'Aula Interativa' });
    const sceneId = proj.scenes[0]!.id;
    const initialCount = proj.scenes[0]!.elements.length;

    proj = addElementToScene(proj, sceneId, {
      id: 'el_tower',
      type: 'technical_schematic',
      label: 'Torre Elétrica',
      x: 400,
      y: 300,
      width: 240,
      height: 360,
      rotation: 0,
      startTimeSec: 1.5,
      durationSec: 2.0,
      animationType: 'draw_stroke',
      assetKey: 'power_tower',
    });

    expect(proj.scenes[0]!.elements.length).toBe(initialCount + 1);

    // Hit test inside element bounding box
    const hit = hitTestElementAtVirtualPoint(proj.scenes[0]!, 500, 450);
    expect(hit?.id).toBe('el_tower');

    // Drag/move & resize
    proj = updateElementInScene(proj, sceneId, 'el_tower', { x: 600, width: 300 });
    const moved = proj.scenes[0]!.elements.find((e) => e.id === 'el_tower')!;
    expect(moved.x).toBe(600);
    expect(moved.width).toBe(300);

    // Delete element
    proj = deleteElementFromScene(proj, sceneId, 'el_tower');
    expect(proj.scenes[0]!.elements.length).toBe(initialCount);
  });

  it('supports scene duplication, drag-reorder, deletion, 8-style switching and auto-sync timing', () => {
    let proj = createBlankWhiteboardProjectV2({ title: 'Apresentação 2.0' });
    proj = addBlankSceneV2(proj);
    expect(proj.scenes).toHaveLength(2);

    proj = duplicateSceneV2(proj, proj.scenes[0]!.id);
    expect(proj.scenes).toHaveLength(3);

    const lastTitle = proj.scenes[2]!.title;
    proj = reorderScenesV2(proj, 2, 0);
    expect(proj.scenes[0]!.title).toBe(lastTitle);

    proj = deleteSceneV2(proj, proj.scenes[0]!.id);
    expect(proj.scenes).toHaveLength(2);

    proj = applyVisualStyleToProject(proj, 'TECHNICAL');
    expect(proj.style.styleId).toBe('TECHNICAL');
    expect(proj.style.handStyle).toBe('TECH_PEN');

    // Auto-sync elements with a longer narration
    proj.scenes[0]!.narration = Array(45).fill('explicacao').join(' ');
    proj = autoSyncSceneElementsTiming(proj, proj.scenes[0]!.id);
    expect(proj.scenes[0]!.durationSeconds).toBeGreaterThanOrEqual(18);
  });
});
