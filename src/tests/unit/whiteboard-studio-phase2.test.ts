import { describe, expect, it } from 'vitest';
import {
  resolveVectorAsset,
  VECTOR_ASSET_LIST,
  VECTOR_ASSETS,
} from '@/modules/whiteboard-studio/vector-library';
import {
  computePolylineLength,
  easeInOutCubic,
  sampleStrokesAtProgress,
} from '@/modules/whiteboard-studio/drawing-engine';

describe('Whiteboard Studio 2.0 — Phase 2 Progressive Vector Drawing & Hand Engine', () => {
  it('provides 20+ multi-stroke normalized vector illustrations including power engineering and characters', () => {
    expect(VECTOR_ASSET_LIST.length).toBeGreaterThanOrEqual(20);
    expect(VECTOR_ASSETS.power_tower).toBeTruthy();
    expect(VECTOR_ASSETS.substation).toBeTruthy();
    expect(VECTOR_ASSETS.transformer).toBeTruthy();
    expect(VECTOR_ASSETS.utility_pole).toBeTruthy();
    expect(VECTOR_ASSETS.house).toBeTruthy();
    expect(VECTOR_ASSETS.professor).toBeTruthy();
    expect(VECTOR_ASSETS.engineer).toBeTruthy();

    const singleStrokeKeys = VECTOR_ASSET_LIST.filter((a) => a.strokes.length < 2).map((a) => a.key);
    expect(singleStrokeKeys).toEqual([]);
    for (const asset of VECTOR_ASSET_LIST) {
      expect(asset.strokes.length, `asset ${asset.key} strokes`).toBeGreaterThanOrEqual(2);
      for (const stroke of asset.strokes) {
        expect(stroke.points.length).toBeGreaterThanOrEqual(2);
        for (const pt of stroke.points) {
          expect(pt.x).toBeGreaterThanOrEqual(0);
          expect(pt.x).toBeLessThanOrEqual(1);
          expect(pt.y).toBeGreaterThanOrEqual(0);
          expect(pt.y).toBeLessThanOrEqual(1);
        }
      }
    }

    expect(resolveVectorAsset('power_tower').key).toBe('power_tower');
    expect(resolveVectorAsset('non_existent').key).toBe('lightbulb_idea');
  });

  it('tracks exact arc-length pen tip coordinates and tangent angle smoothly from p=0 to p=1', () => {
    const stroke1 = {
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
      stroke: { points: [{ x: 0, y: 0 }, { x: 100, y: 0 }] },
    };
    const stroke2 = {
      points: [
        { x: 100, y: 0 },
        { x: 100, y: 100 },
      ],
      stroke: { points: [{ x: 100, y: 0 }, { x: 100, y: 100 }] },
    };

    expect(computePolylineLength(stroke1.points)).toBe(100);

    // At p=0.25 -> halfway through horizontal stroke1: (50, 0), angle 0
    const s25 = sampleStrokesAtProgress([stroke1, stroke2], 0.25);
    expect(s25.visibleStrokes).toHaveLength(1);
    expect(s25.pen?.x).toBeCloseTo(50, 1);
    expect(s25.pen?.y).toBeCloseTo(0, 1);
    expect(s25.pen?.angle).toBeCloseTo(0, 2);
    expect(s25.pen?.isDrawing).toBe(true);

    // At p=0.75 -> halfway through vertical stroke2: (100, 50), angle PI/2
    const s75 = sampleStrokesAtProgress([stroke1, stroke2], 0.75);
    expect(s75.visibleStrokes).toHaveLength(2);
    expect(s75.pen?.x).toBeCloseTo(100, 1);
    expect(s75.pen?.y).toBeCloseTo(50, 1);
    expect(s75.pen?.angle).toBeCloseTo(Math.PI / 2, 2);

    // At p=1.0 -> complete at (100, 100), isDrawing=false
    const s100 = sampleStrokesAtProgress([stroke1, stroke2], 1.0);
    expect(s100.visibleStrokes).toHaveLength(2);
    expect(s100.pen?.x).toBeCloseTo(100, 1);
    expect(s100.pen?.y).toBeCloseTo(100, 1);
    expect(s100.pen?.isDrawing).toBe(false);

    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(0.5)).toBe(0.5);
    expect(easeInOutCubic(1)).toBe(1);
  });
});
