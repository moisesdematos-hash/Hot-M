import { getWhiteboardStylePreset } from './styles';
import {
  resolveVectorAsset,
  type StrokePoint,
  type VectorStroke,
} from './vector-library';
import type {
  HandStyle,
  WhiteboardElement,
  WhiteboardSceneV2,
  WhiteboardStyleConfig,
} from './types';

export interface ActivePenPose {
  x: number;
  y: number;
  angle: number;
  isDrawing: boolean;
}

export function easeInOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

export function computePolylineLength(points: StrokePoint[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    const dx = points[i]!.x - points[i - 1]!.x;
    const dy = points[i]!.y - points[i - 1]!.y;
    len += Math.hypot(dx, dy);
  }
  return len;
}

/**
 * Samples a sequence of vector strokes at normalized progress p ∈ [0, 1] using
 * exact Euclidean arc-length parameterization, returning the partial strokes
 * to draw plus the exact pen tip position (x, y) and tangent angle.
 */
export function sampleStrokesAtProgress(
  strokes: Array<{ points: StrokePoint[]; stroke: VectorStroke }>,
  progress: number
): {
  visibleStrokes: Array<{ points: StrokePoint[]; stroke: VectorStroke; completed: boolean }>;
  pen: ActivePenPose | null;
} {
  const p = Math.max(0, Math.min(1, progress));
  if (strokes.length === 0 || p <= 0) {
    return { visibleStrokes: [], pen: null };
  }

  const lengths = strokes.map((s) => Math.max(0.001, computePolylineLength(s.points)));
  const totalLen = lengths.reduce((a, b) => a + b, 0);
  const targetDist = totalLen * p;

  const visibleStrokes: Array<{ points: StrokePoint[]; stroke: VectorStroke; completed: boolean }> = [];
  let accum = 0;
  let pen: ActivePenPose | null = null;

  for (let i = 0; i < strokes.length; i++) {
    const item = strokes[i]!;
    const segLen = lengths[i]!;

    if (accum + segLen <= targetDist) {
      visibleStrokes.push({ points: item.points, stroke: item.stroke, completed: true });
      accum += segLen;
      const last = item.points[item.points.length - 1]!;
      const prev = item.points[Math.max(0, item.points.length - 2)]!;
      pen = {
        x: last.x,
        y: last.y,
        angle: Math.atan2(last.y - prev.y, last.x - prev.x),
        isDrawing: p < 0.999,
      };
      continue;
    }

    // Partially draw this stroke
    const remain = Math.max(0, targetDist - accum);
    const partial: StrokePoint[] = [item.points[0]!];
    let walked = 0;

    for (let j = 1; j < item.points.length; j++) {
      const a = item.points[j - 1]!;
      const b = item.points[j]!;
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      if (walked + d <= remain) {
        partial.push(b);
        walked += d;
      } else {
        const ratio = d > 0 ? (remain - walked) / d : 0;
        const tip = {
          x: a.x + (b.x - a.x) * ratio,
          y: a.y + (b.y - a.y) * ratio,
        };
        partial.push(tip);
        pen = {
          x: tip.x,
          y: tip.y,
          angle: Math.atan2(b.y - a.y, b.x - a.x),
          isDrawing: true,
        };
        break;
      }
    }

    if (partial.length >= 2) {
      visibleStrokes.push({ points: partial, stroke: item.stroke, completed: false });
    }
    break;
  }

  return { visibleStrokes, pen };
}

/**
 * Draws a realistic virtual hand holding a marker pen (or technical stylus)
 * anchored so the exact marker tip touches (x, y) with natural tangent tilt.
 */
export function drawVirtualHand(
  ctx: CanvasRenderingContext2D,
  pose: ActivePenPose,
  handStyle: HandStyle,
  markerColor: string
) {
  if (handStyle === 'NONE') return;

  ctx.save();
  ctx.translate(pose.x, pose.y);
  // Subtle natural tilt coupled with stroke tangent
  const clampedTilt = Math.max(-0.28, Math.min(0.28, pose.angle * 0.16));
  ctx.rotate(clampedTilt);

  if (handStyle === 'TECH_PEN') {
    // Sleek drafting technical pen
    ctx.rotate(-0.62);
    ctx.fillStyle = markerColor;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(18, -5);
    ctx.lineTo(18, 5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(18, -7, 130, 14, 4);
    ctx.fill();

    ctx.fillStyle = markerColor;
    ctx.fillRect(118, -7, 18, 14);
    ctx.restore();
    return;
  }

  // Realistic / Illustrated Hand + Marker (exact tip at 0,0)
  const skinBase = handStyle === 'ILLUSTRATED_HAND' ? '#e6a87c' : '#f1c29b';
  const skinShadow = handStyle === 'ILLUSTRATED_HAND' ? '#c98658' : '#d9a177';

  // Soft drop shadow on whiteboard surface
  ctx.fillStyle = 'rgba(15, 23, 42, 0.12)';
  ctx.beginPath();
  ctx.ellipse(54, 48, 58, 22, 0.25, 0, Math.PI * 2);
  ctx.fill();

  // Felt-tip marker angled naturally in fingers
  ctx.save();
  ctx.rotate(-0.58);
  ctx.fillStyle = markerColor;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(16, -6);
  ctx.lineTo(16, 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(16, -9, 126, 18, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = markerColor;
  ctx.fillRect(112, -9, 24, 18);
  ctx.restore();

  // Palm & Wrist
  ctx.fillStyle = skinBase;
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(32, 8);
  ctx.quadraticCurveTo(78, -14, 128, 18);
  ctx.lineTo(168, 86);
  ctx.lineTo(96, 118);
  ctx.quadraticCurveTo(44, 86, 26, 46);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Index finger gripping marker
  ctx.fillStyle = skinBase;
  ctx.beginPath();
  ctx.roundRect(14, -8, 56, 20, 10);
  ctx.fill();
  ctx.stroke();

  // Thumb supporting marker side
  ctx.fillStyle = skinShadow;
  ctx.beginPath();
  ctx.roundRect(20, 16, 48, 19, 9);
  ctx.fill();
  ctx.stroke();

  // Curled middle/ring fingers
  ctx.fillStyle = skinShadow;
  ctx.beginPath();
  ctx.roundRect(40, 34, 44, 17, 8);
  ctx.fill();
  ctx.stroke();

  // Cuff / Sleeve
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.moveTo(116, 74);
  ctx.lineTo(176, 54);
  ctx.lineTo(205, 118);
  ctx.lineTo(126, 146);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function resolveColorRole(
  role: VectorStroke['colorRole'],
  el: WhiteboardElement,
  style: WhiteboardStyleConfig
): string {
  if (role === 'accent') return el.fillColor || el.color || style.accentColor;
  if (role === 'secondary') return '#64748b';
  return el.color || style.markerColor;
}

function resolveFillRole(
  role: VectorStroke['fillRole'],
  el: WhiteboardElement,
  style: WhiteboardStyleConfig
): string | null {
  if (!role || role === 'none') return null;
  if (style.styleId === 'CLASSIC_BW') return role === 'white' ? '#ffffff' : 'rgba(15,23,42,0.06)';
  const accent = el.fillColor || style.accentColor;
  if (role === 'accent_soft') return `${accent}26`;
  if (role === 'white') return '#ffffff';
  if (role === 'skin') return '#c68642';
  if (role === 'outfit') return `${accent}cc`;
  return null;
}

function drawBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  style: WhiteboardStyleConfig
) {
  const preset = getWhiteboardStylePreset(style.styleId);
  ctx.fillStyle = style.backgroundColor;
  ctx.fillRect(0, 0, width, height);

  if (!style.showGrid && preset.paperPattern === 'clean') return;

  ctx.save();
  if (preset.paperPattern === 'blueprint') {
    ctx.strokeStyle = 'rgba(2, 132, 199, 0.14)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= width; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 0; y <= height; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
  } else if (preset.paperPattern === 'grid') {
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= width; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 0; y <= height; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
  } else if (style.showGrid) {
    ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
    for (let x = 48; x < width; x += 48) {
      for (let y = 48; y < height; y += 48) {
        ctx.fillRect(x, y, 2.5, 2.5);
      }
    }
  }
  ctx.restore();
}

function renderElementAtProgress(
  ctx: CanvasRenderingContext2D,
  el: WhiteboardElement,
  progress: number,
  style: WhiteboardStyleConfig
): ActivePenPose | null {
  const p = Math.max(0, Math.min(1, progress));
  if (p <= 0) return null;

  const strokeColor = el.color || style.markerColor;
  const accentColor = el.fillColor || style.accentColor;
  const baseLineW = el.strokeWidth || style.strokeWidth;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1. TITLE & TEXT (Progressive handwriting with pen tracking exact tip)
  if (el.type === 'title' || el.type === 'text') {
    const fullText = el.text || el.label || '';
    const fontSize = el.fontSize || (el.type === 'title' ? 54 : 32);
    const weight = el.type === 'title' ? '800' : '600';
    ctx.font = `${weight} ${fontSize}px ${style.handwrittenFont}`;
    ctx.fillStyle = strokeColor;
    ctx.textBaseline = 'top';

    // Word wrap inside element width
    const words = fullText.split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width <= el.width || !current) {
        current = test;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);

    const totalChars = Math.max(1, lines.join('').length);
    const visibleChars = Math.ceil(totalChars * p);
    let remaining = visibleChars;
    let penX = el.x;
    let penY = el.y + fontSize * 0.6;
    const lineH = fontSize * 1.28;

    lines.forEach((line, idx) => {
      if (remaining <= 0) return;
      const slice = line.slice(0, remaining);
      const ly = el.y + idx * lineH;
      ctx.fillText(slice, el.x, ly);
      penX = el.x + ctx.measureText(slice).width;
      penY = ly + fontSize * 0.55 + Math.sin(p * 40) * 3;
      remaining -= line.length;
    });

    // Hand-drawn accent underline on titles
    if (el.type === 'title' && p > 0.25) {
      const ulP = Math.min(1, (p - 0.25) / 0.75);
      const ulW = Math.min(el.width, ctx.measureText(lines[0] || '').width + 20);
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = Math.max(4, baseLineW * 1.3);
      ctx.beginPath();
      ctx.moveTo(el.x, el.y + lineH * lines.length + 4);
      ctx.lineTo(el.x + ulW * ulP, el.y + lineH * lines.length + 4);
      ctx.stroke();
    }

    ctx.restore();
    return { x: penX, y: penY, angle: 0, isDrawing: p < 0.99 };
  }

  // 2. ARROW / LINE / POWER CABLES (with animated energy flow)
  if (el.type === 'arrow' || el.type === 'line') {
    const pts: StrokePoint[] =
      el.points && el.points.length >= 2
        ? el.points
        : [
            { x: el.x, y: el.y + el.height / 2 },
            { x: el.x + el.width, y: el.y + el.height / 2 },
          ];

    const sampled = sampleStrokesAtProgress(
      [{ points: pts, stroke: { points: pts, colorRole: 'accent' } }],
      p
    );

    ctx.strokeStyle = el.color || accentColor;
    ctx.lineWidth = baseLineW * 1.25;
    for (const vs of sampled.visibleStrokes) {
      ctx.beginPath();
      vs.points.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
      ctx.stroke();
    }

    // Arrowhead when complete
    if (el.type === 'arrow' && p > 0.85 && pts.length >= 2) {
      const end = pts[pts.length - 1]!;
      const prev = pts[pts.length - 2]!;
      const ang = Math.atan2(end.y - prev.y, end.x - prev.x);
      const headLen = 22;
      ctx.fillStyle = el.color || accentColor;
      ctx.beginPath();
      ctx.moveTo(end.x, end.y);
      ctx.lineTo(end.x - headLen * Math.cos(ang - 0.45), end.y - headLen * Math.sin(ang - 0.45));
      ctx.lineTo(end.x - headLen * Math.cos(ang + 0.45), end.y - headLen * Math.sin(ang + 0.45));
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
    return sampled.pen;
  }

  // 3. CIRCLE / SHAPE
  if (el.type === 'circle' || el.type === 'shape') {
    const cx = el.x + el.width / 2;
    const cy = el.y + el.height / 2;
    const rx = el.width / 2;
    const ry = el.height / 2;
    const pts: StrokePoint[] =
      el.type === 'circle'
        ? Array.from({ length: 29 }, (_, i) => {
            const a = -Math.PI / 2 + (i / 28) * Math.PI * 2;
            return { x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry };
          })
        : [
            { x: el.x, y: el.y },
            { x: el.x + el.width, y: el.y },
            { x: el.x + el.width, y: el.y + el.height },
            { x: el.x, y: el.y + el.height },
            { x: el.x, y: el.y },
          ];
    const sampled = sampleStrokesAtProgress([{ points: pts, stroke: { points: pts } }], p);
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = baseLineW;
    for (const vs of sampled.visibleStrokes) {
      ctx.beginPath();
      vs.points.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
      ctx.stroke();
    }
    ctx.restore();
    return sampled.pen;
  }

  // 4. CHART (Hand-drawn bar chart with progressive bars)
  if (el.type === 'chart') {
    const items = el.items && el.items.length > 0
      ? el.items
      : [
          { label: 'Etapa 1', value: 35 },
          { label: 'Etapa 2', value: 68 },
          { label: 'Etapa 3', value: 94 },
        ];
    const maxV = Math.max(1, ...items.map((it) => it.value || 10));
    const pad = 34;
    const chartW = el.width - pad * 2;
    const chartH = el.height - pad * 2;

    // Axes
    const axisPts: StrokePoint[] = [
      { x: el.x + pad, y: el.y + pad },
      { x: el.x + pad, y: el.y + el.height - pad },
      { x: el.x + el.width - pad, y: el.y + el.height - pad },
    ];
    const axisSample = sampleStrokesAtProgress(
      [{ points: axisPts, stroke: { points: axisPts } }],
      Math.min(1, p * 3)
    );
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = baseLineW;
    for (const vs of axisSample.visibleStrokes) {
      ctx.beginPath();
      vs.points.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
      ctx.stroke();
    }

    let pen = axisSample.pen;
    const barGap = 24;
    const barW = Math.max(24, (chartW - barGap * (items.length + 1)) / items.length);

    if (p > 0.3) {
      const barsP = (p - 0.3) / 0.7;
      items.forEach((it, idx) => {
        const localP = Math.max(0, Math.min(1, barsP * items.length - idx));
        if (localP <= 0) return;
        const bh = ((it.value || 10) / maxV) * (chartH - 24) * localP;
        const bx = el.x + pad + barGap + idx * (barW + barGap);
        const by = el.y + el.height - pad - bh;

        ctx.fillStyle = `${accentColor}30`;
        ctx.fillRect(bx, by, barW, bh);
        ctx.strokeStyle = idx % 2 === 0 ? accentColor : strokeColor;
        ctx.strokeRect(bx, by, barW, bh);

        ctx.fillStyle = strokeColor;
        ctx.font = `700 20px ${style.handwrittenFont}`;
        ctx.textAlign = 'center';
        ctx.fillText(it.label.slice(0, 14), bx + barW / 2, el.y + el.height - 6);
        pen = { x: bx + barW, y: by, angle: -Math.PI / 2, isDrawing: p < 0.98 };
      });
    }

    ctx.restore();
    return pen;
  }

  // 5. FLOWCHART / DIAGRAM / MINDMAP
  if (el.type === 'flowchart' || el.type === 'diagram' || el.type === 'mindmap') {
    const items = el.items && el.items.length > 0
      ? el.items
      : [
          { label: '1. Início' },
          { label: '2. Processo' },
          { label: '3. Resultado' },
        ];
    const count = items.length;
    const gap = 36;
    const boxW = Math.max(90, (el.width - gap * (count - 1)) / count);
    const boxH = Math.min(120, el.height * 0.65);
    const topY = el.y + (el.height - boxH) / 2;

    let pen: ActivePenPose | null = null;
    items.forEach((item, idx) => {
      const localP = Math.max(0, Math.min(1, p * count - idx));
      if (localP <= 0) return;
      const bx = el.x + idx * (boxW + gap);
      const rectPts: StrokePoint[] = [
        { x: bx, y: topY },
        { x: bx + boxW, y: topY },
        { x: bx + boxW, y: topY + boxH },
        { x: bx, y: topY + boxH },
        { x: bx, y: topY },
      ];
      const s = sampleStrokesAtProgress([{ points: rectPts, stroke: { points: rectPts } }], localP);
      ctx.fillStyle = idx % 2 === 0 ? '#ffffff' : `${accentColor}1c`;
      if (localP > 0.8) ctx.fillRect(bx, topY, boxW, boxH);
      ctx.strokeStyle = idx % 2 === 0 ? strokeColor : accentColor;
      ctx.lineWidth = baseLineW;
      for (const vs of s.visibleStrokes) {
        ctx.beginPath();
        vs.points.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
        ctx.stroke();
      }
      if (localP > 0.5) {
        ctx.fillStyle = strokeColor;
        ctx.font = `700 22px ${style.handwrittenFont}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(item.label.slice(0, 18), bx + boxW / 2, topY + boxH / 2);
      }
      if (idx < count - 1 && localP > 0.85) {
        ctx.strokeStyle = accentColor;
        ctx.beginPath();
        ctx.moveTo(bx + boxW + 4, topY + boxH / 2);
        ctx.lineTo(bx + boxW + gap - 4, topY + boxH / 2);
        ctx.stroke();
      }
      pen = s.pen;
    });
    ctx.restore();
    return pen;
  }

  // 6. VECTOR ILLUSTRATIONS, DRAWINGS, TECHNICAL SCHEMATICS, CHARACTERS & ICONS
  const asset = resolveVectorAsset(el.assetKey || el.label);
  const scaledStrokes = asset.strokes.map((st) => ({
    stroke: st,
    points: st.points.map((pt) => ({
      x: el.x + pt.x * el.width,
      y: el.y + pt.y * el.height,
    })),
  }));

  const sampled = sampleStrokesAtProgress(scaledStrokes, p);

  // Subtle wash fill after outline completes
  if (p > 0.78) {
    const fillAlpha = Math.min(1, (p - 0.78) / 0.22);
    ctx.save();
    ctx.globalAlpha = fillAlpha;
    for (const s of scaledStrokes) {
      const fill = resolveFillRole(s.stroke.fillRole, el, style);
      if (!fill || s.points.length < 3) continue;
      ctx.fillStyle = fill;
      ctx.beginPath();
      s.points.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  for (const vs of sampled.visibleStrokes) {
    ctx.strokeStyle = resolveColorRole(vs.stroke.colorRole, el, style);
    ctx.lineWidth = baseLineW * (vs.stroke.lineWidthScale || 1);
    ctx.beginPath();
    vs.points.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.stroke();
  }

  // Optional caption under technical/illustration element
  if (el.text && p > 0.85) {
    ctx.fillStyle = strokeColor;
    ctx.font = `700 22px ${style.handwrittenFont}`;
    ctx.textAlign = 'center';
    ctx.fillText(el.text, el.x + el.width / 2, el.y + el.height + 26);
  }

  ctx.restore();
  return sampled.pen;
}

/**
 * Renders a complete Whiteboard Studio 2.0 frame at exact sceneTimeSec (seconds)
 * into any target canvas resolution (720p, 1080p, 4K, 9:16, 1:1).
 */
export function renderWhiteboardV2Frame(params: {
  ctx: CanvasRenderingContext2D;
  canvasWidth: number;
  canvasHeight: number;
  scene: WhiteboardSceneV2;
  sceneTimeSec: number;
  totalScenes: number;
  style: WhiteboardStyleConfig;
  selectedElementId?: string | null;
  showSubtitles?: boolean;
}): { activePen: ActivePenPose | null; activeElementId: string | null } {
  const {
    ctx,
    canvasWidth,
    canvasHeight,
    scene,
    sceneTimeSec,
    totalScenes,
    style,
    selectedElementId,
    showSubtitles = true,
  } = params;

  const virtualW = 1920;
  const virtualH = 1080;
  const scaleX = canvasWidth / virtualW;
  const scaleY = canvasHeight / virtualH;
  const speed = style.drawSpeed || 1.0;

  ctx.save();
  ctx.scale(scaleX, scaleY);

  // Scene entry transition (first 0.45s)
  const transT = Math.min(1, Math.max(0, sceneTimeSec / 0.45));
  if (transT < 1 && scene.transition !== 'none') {
    const e = easeInOutCubic(transT);
    if (scene.transition === 'fade') ctx.globalAlpha = e;
    if (scene.transition === 'slide') ctx.translate((1 - e) * 120, 0);
    if (scene.transition === 'zoom') {
      const s = 0.94 + 0.06 * e;
      ctx.translate((virtualW * (1 - s)) / 2, (virtualH * (1 - s)) / 2);
      ctx.scale(s, s);
    }
  }

  drawBackground(ctx, virtualW, virtualH, style);

  // Top progress bar
  const sceneRatio = Math.min(1, Math.max(0, sceneTimeSec / Math.max(1, scene.durationSeconds)));
  ctx.fillStyle = style.accentColor;
  ctx.fillRect(0, 0, virtualW * ((scene.sceneNumber - 1 + sceneRatio) / Math.max(1, totalScenes)), 8);

  // Render elements in chronological start order
  const sorted = [...scene.elements].sort((a, b) => a.startTimeSec - b.startTimeSec);
  let activePen: ActivePenPose | null = null;
  let activeElementId: string | null = null;
  let lastFinishedPen: ActivePenPose | null = null;

  for (const el of sorted) {
    const effectiveDur = Math.max(0.2, el.durationSec / speed);
    if (sceneTimeSec < el.startTimeSec) {
      // Smooth inter-element travel if hand is gliding toward this upcoming element
      if (lastFinishedPen && el.startTimeSec - sceneTimeSec <= 0.45) {
        const travelT = easeInOutCubic(1 - (el.startTimeSec - sceneTimeSec) / 0.45);
        activePen = {
          x: lastFinishedPen.x + (el.x - lastFinishedPen.x) * travelT,
          y: lastFinishedPen.y + (el.y - lastFinishedPen.y) * travelT,
          angle: 0,
          isDrawing: false,
        };
      }
      continue;
    }

    const localP = Math.min(1, (sceneTimeSec - el.startTimeSec) / effectiveDur);
    const pen = renderElementAtProgress(ctx, el, localP, style);

    if (localP < 1 && pen) {
      activePen = pen;
      activeElementId = el.id;
    } else if (pen) {
      lastFinishedPen = pen;
    }

    // Interactive selection highlight (Editor Mode only)
    if (selectedElementId && selectedElementId === el.id) {
      ctx.save();
      ctx.strokeStyle = '#ea580c';
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 6]);
      ctx.strokeRect(el.x - 8, el.y - 8, el.width + 16, el.height + 16);
      ctx.restore();
    }
  }

  // Draw Virtual Hand on top of active stroke
  if (activePen) {
    drawVirtualHand(ctx, activePen, style.handStyle, style.markerColor);
  }

  // Clean bottom subtitle bar
  if (showSubtitles && (scene.subtitleText || scene.narration)) {
    const sub = (scene.subtitleText || scene.narration).slice(0, 130);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
    ctx.beginPath();
    ctx.roundRect(140, virtualH - 96, virtualW - 280, 64, 16);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 26px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sub, virtualW / 2, virtualH - 64, virtualW - 340);
  }

  ctx.restore();
  return { activePen, activeElementId };
}
