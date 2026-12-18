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

  if (handStyle === 'AI_HOLOGRAM_LASER') {
    // ⚡ Opção Futurista Exclusiva HOT-M: Feixe Holográfico / Laser IA com Faíscas em Tempo Real
    const pulse = 0.85 + 0.15 * Math.sin(Date.now() * 0.02);

    // Halo de energia no ponto exacto do traço (0,0)
    const tipGlow = ctx.createRadialGradient(0, 0, 1, 0, 0, 26 * pulse);
    tipGlow.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
    tipGlow.addColorStop(0.28, 'rgba(56, 189, 248, 0.85)');
    tipGlow.addColorStop(0.65, 'rgba(249, 115, 22, 0.35)');
    tipGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = tipGlow;
    ctx.beginPath();
    ctx.arc(0, 0, 26 * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Faíscas cinéticas a saltar da ponta do traço
    if (pose.isDrawing) {
      const t = Date.now() * 0.015;
      for (let i = 0; i < 6; i += 1) {
        const a = t + (i * Math.PI * 2) / 6;
        const dist = 7 + ((i * 5 + Math.floor(t * 6)) % 15);
        const sx = Math.cos(a) * dist;
        const sy = Math.sin(a) * dist;
        ctx.fillStyle = i % 2 === 0 ? '#38bdf8' : '#fb923c';
        ctx.beginPath();
        ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Feixe de plasma + emissor holográfico flutuante
    ctx.rotate(-0.68);
    const beamGrad = ctx.createLinearGradient(0, 0, 72, 0);
    beamGrad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    beamGrad.addColorStop(0.35, 'rgba(56, 189, 248, 0.8)');
    beamGrad.addColorStop(1, 'rgba(99, 102, 241, 0.15)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(72, -10);
    ctx.lineTo(72, 10);
    ctx.closePath();
    ctx.fill();

    // Corpo do emissor holográfico metálico
    const bodyGrad = ctx.createLinearGradient(68, -14, 154, 14);
    bodyGrad.addColorStop(0, '#0f172a');
    bodyGrad.addColorStop(0.5, '#1e293b');
    bodyGrad.addColorStop(1, '#020617');
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(68, -12, 86, 24, 10);
    ctx.fill();
    ctx.stroke();

    // Anel luminoso IA
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(76, -10, 6, 20);
    ctx.fillStyle = '#f97316';
    ctx.fillRect(132, -8, 10, 16);

    ctx.restore();
    return;
  }

  if (handStyle === 'GOLD_QUILL') {
    // 🖋️ Pena Caligráfica Dourada 24K (Tinta Real)
    ctx.rotate(-0.66);
    // Sombra suave da pena
    ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
    ctx.beginPath();
    ctx.ellipse(76, 18, 62, 10, 0.08, 0, Math.PI * 2);
    ctx.fill();

    // Bico metálico dourado (ponta exacta em 0,0)
    const nibGrad = ctx.createLinearGradient(0, -8, 34, 8);
    nibGrad.addColorStop(0, '#fef08a');
    nibGrad.addColorStop(0.45, '#d97706');
    nibGrad.addColorStop(1, '#78350f');
    ctx.fillStyle = nibGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(26, -7);
    ctx.lineTo(32, 0);
    ctx.lineTo(26, 7);
    ctx.closePath();
    ctx.fill();

    // Fenda do bico + gota de tinta
    ctx.strokeStyle = markerColor;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(2, 0);
    ctx.lineTo(18, 0);
    ctx.stroke();

    // Corpo luxuoso em ébano & ouro
    const barrelGrad = ctx.createLinearGradient(30, -10, 155, 10);
    barrelGrad.addColorStop(0, '#1c1917');
    barrelGrad.addColorStop(0.5, '#44403c');
    barrelGrad.addColorStop(1, '#0c0a09');
    ctx.fillStyle = barrelGrad;
    ctx.beginPath();
    ctx.roundRect(30, -9, 128, 18, 9);
    ctx.fill();

    // Friso dourado
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(36, -9, 8, 18);
    ctx.fillRect(130, -9, 10, 18);

    ctx.restore();
    return;
  }

  if (handStyle === 'REALISTIC_HAND') {
    // ✋ Mão Realista 3D (Sombreado anatómico fotográfico, unhas, sombra de contacto e marcador ergonómico)
    // Sombra realista suave sobre o quadro branco
    const shadowGrad = ctx.createRadialGradient(64, 52, 8, 64, 52, 76);
    shadowGrad.addColorStop(0, 'rgba(15, 23, 42, 0.22)');
    shadowGrad.addColorStop(0.65, 'rgba(15, 23, 42, 0.08)');
    shadowGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = shadowGrad;
    ctx.beginPath();
    ctx.ellipse(66, 54, 72, 28, 0.22, 0, Math.PI * 2);
    ctx.fill();

    // Marcador ergonómico profissional com reflexo especular (ponta exacta em 0,0)
    ctx.save();
    ctx.rotate(-0.56);
    ctx.fillStyle = markerColor;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(15, -5.5);
    ctx.lineTo(15, 5.5);
    ctx.closePath();
    ctx.fill();

    const markerGrad = ctx.createLinearGradient(15, -10, 15, 10);
    markerGrad.addColorStop(0, '#334155');
    markerGrad.addColorStop(0.3, '#0f172a');
    markerGrad.addColorStop(0.7, '#1e293b');
    markerGrad.addColorStop(1, '#020617');
    ctx.fillStyle = markerGrad;
    ctx.beginPath();
    ctx.roundRect(15, -8.5, 132, 17, 5);
    ctx.fill();

    // Reflexo branco no marcador + tampa colorida
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(22, -6, 92, 2.8);
    ctx.fillStyle = markerColor;
    ctx.beginPath();
    ctx.roundRect(118, -8.5, 29, 17, 4);
    ctx.fill();
    ctx.restore();

    // Palma e dorso da mão com gradiente realista de pele natural
    const palmGrad = ctx.createRadialGradient(78, 22, 10, 88, 52, 92);
    palmGrad.addColorStop(0, '#c6865c');
    palmGrad.addColorStop(0.48, '#a66742');
    palmGrad.addColorStop(0.85, '#7c482b');
    palmGrad.addColorStop(1, '#5e341e');
    ctx.fillStyle = palmGrad;
    ctx.beginPath();
    ctx.moveTo(30, 8);
    ctx.bezierCurveTo(68, -16, 118, -2, 140, 26);
    ctx.lineTo(182, 92);
    ctx.lineTo(106, 128);
    ctx.bezierCurveTo(60, 104, 34, 72, 24, 42);
    ctx.closePath();
    ctx.fill();

    // Dedos médio e anelar dobrados sob o marcador (com volume 3D)
    const lowerFingerGrad = ctx.createLinearGradient(36, 30, 84, 58);
    lowerFingerGrad.addColorStop(0, '#9c5f3b');
    lowerFingerGrad.addColorStop(1, '#6b3c22');
    ctx.fillStyle = lowerFingerGrad;
    ctx.beginPath();
    ctx.roundRect(38, 34, 48, 18, 9);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(46, 50, 42, 16, 8);
    ctx.fill();

    // Polegar a segurar o marcador com luz natural
    const thumbGrad = ctx.createLinearGradient(18, 12, 68, 34);
    thumbGrad.addColorStop(0, '#c98b62');
    thumbGrad.addColorStop(0.6, '#9f613d');
    thumbGrad.addColorStop(1, '#734125');
    ctx.fillStyle = thumbGrad;
    ctx.beginPath();
    ctx.roundRect(18, 14, 52, 20, 10);
    ctx.fill();

    // Dedo indicador em primeiro plano com curva anatómica e unha subtil
    const indexGrad = ctx.createLinearGradient(12, -10, 74, 14);
    indexGrad.addColorStop(0, '#d2966e');
    indexGrad.addColorStop(0.55, '#ad6e48');
    indexGrad.addColorStop(1, '#7e492b');
    ctx.fillStyle = indexGrad;
    ctx.beginPath();
    ctx.roundRect(13, -9, 60, 20, 10);
    ctx.fill();

    // Unha realista subtil no indicador
    ctx.fillStyle = 'rgba(245, 224, 210, 0.55)';
    ctx.beginPath();
    ctx.roundRect(15, -6, 12, 11, 4);
    ctx.fill();

    // Punho de camisa branca + blazer escuro executivo
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(116, 76);
    ctx.lineTo(176, 52);
    ctx.lineTo(186, 70);
    ctx.lineTo(124, 96);
    ctx.closePath();
    ctx.fill();

    const sleeveGrad = ctx.createLinearGradient(124, 72, 214, 144);
    sleeveGrad.addColorStop(0, '#1e293b');
    sleeveGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = sleeveGrad;
    ctx.beginPath();
    ctx.moveTo(124, 90);
    ctx.lineTo(184, 64);
    ctx.lineTo(220, 126);
    ctx.lineTo(140, 158);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
    return;
  }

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
  const surface = style.boardSurface || 'WHITEBOARD';
  const preset = getWhiteboardStylePreset(style.styleId);

  if (surface === 'CHALKBOARD') {
    const grad = ctx.createRadialGradient(width * 0.5, height * 0.45, 120, width * 0.5, height * 0.5, width * 0.72);
    grad.addColorStop(0, '#1e3a2f');
    grad.addColorStop(0.65, '#152b23');
    grad.addColorStop(1, '#0d1d17');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Moldura de madeira subtil do quadro negro
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, width - 14, height - 14);
    return;
  }

  if (surface === 'GLASSBOARD') {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, '#020617');
    grad.addColorStop(0.5, '#0f172a');
    grad.addColorStop(1, '#0b1120');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Grelha neon subtil estilo estúdio futurista
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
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
    ctx.restore();
    return;
  }

  if (surface === 'KRAFT_PAPER') {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, '#f5ead6');
    grad.addColorStop(1, '#ead7b7');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    if (style.showGrid) {
      ctx.save();
      ctx.strokeStyle = 'rgba(120, 53, 15, 0.09)';
      ctx.lineWidth = 1;
      for (let y = 72; y < height; y += 54) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }
      ctx.restore();
    }
    return;
  }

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
  const surface = style.boardSurface || 'WHITEBOARD';
  const isDarkSurface = surface === 'CHALKBOARD' || surface === 'GLASSBOARD';

  // Ajusta automaticamente a cor do marcador em superfícies escuras (Giz branco / Neon claro)
  const effectiveStyle: WhiteboardStyleConfig = isDarkSurface
    ? {
        ...style,
        markerColor: surface === 'CHALKBOARD' ? '#f8fafc' : '#e2e8f0',
        accentColor: surface === 'GLASSBOARD' ? '#38bdf8' : '#fbbf24',
      }
    : style;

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

  drawBackground(ctx, virtualW, virtualH, effectiveStyle);

  // Render elements in chronological start order
  const sorted = [...scene.elements].sort((a, b) => a.startTimeSec - b.startTimeSec);

  // 🎥 Câmara Cinemática Automática (Pan & Zoom suave acompanhando o elemento activo)
  const cinematicOn = style.cinematicCamera !== false && !selectedElementId;
  let camZoom = 1;
  let camFocusX = virtualW / 2;
  let camFocusY = virtualH / 2;

  if (cinematicOn && sorted.length > 0) {
    const activeEl = sorted.find((el) => {
      const dur = Math.max(0.2, el.durationSec / speed);
      return sceneTimeSec >= el.startTimeSec && sceneTimeSec <= el.startTimeSec + dur;
    });
    const sceneEndWindow = Math.max(0, scene.durationSeconds - sceneTimeSec);
    if (activeEl && sceneEndWindow > 1.0) {
      const dur = Math.max(0.2, activeEl.durationSec / speed);
      const localP = Math.min(1, Math.max(0, (sceneTimeSec - activeEl.startTimeSec) / dur));
      const zoomEase = Math.sin(localP * Math.PI); // aproxima no meio do desenho e suaviza nas pontas
      camZoom = 1 + 0.14 * zoomEase;
      camFocusX = Math.max(virtualW * 0.25, Math.min(virtualW * 0.75, activeEl.x + activeEl.width / 2));
      camFocusY = Math.max(virtualH * 0.25, Math.min(virtualH * 0.72, activeEl.y + activeEl.height / 2));
    }
  }

  ctx.save();
  if (camZoom > 1.001) {
    ctx.translate(virtualW / 2, virtualH / 2);
    ctx.scale(camZoom, camZoom);
    ctx.translate(-camFocusX, -camFocusY);
  }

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
    const pen = renderElementAtProgress(ctx, el, localP, effectiveStyle);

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

  // Draw Virtual Hand / Laser / Quill on top of active stroke
  if (activePen) {
    drawVirtualHand(ctx, activePen, effectiveStyle.handStyle, effectiveStyle.markerColor);
  }

  ctx.restore(); // End cinematic camera transform

  // Top progress bar (fixo no ecrã fora do zoom)
  const sceneRatio = Math.min(1, Math.max(0, sceneTimeSec / Math.max(1, scene.durationSeconds)));
  ctx.fillStyle = effectiveStyle.accentColor;
  ctx.fillRect(0, 0, virtualW * ((scene.sceneNumber - 1 + sceneRatio) / Math.max(1, totalScenes)), 8);

  // 🖼️ Marca d'Água / Logótipo do Produtor no canto superior direito
  const wm = style.watermarkText?.trim();
  if (wm) {
    ctx.save();
    ctx.font = '800 22px "Segoe UI", system-ui, sans-serif';
    const textW = Math.min(420, ctx.measureText(wm).width + 32);
    ctx.fillStyle = isDarkSurface ? 'rgba(255, 255, 255, 0.14)' : 'rgba(15, 23, 42, 0.08)';
    ctx.beginPath();
    ctx.roundRect(virtualW - textW - 36, 26, textW, 44, 12);
    ctx.fill();
    ctx.fillStyle = isDarkSurface ? 'rgba(248, 250, 252, 0.82)' : 'rgba(15, 23, 42, 0.65)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(wm, virtualW - textW / 2 - 36, 48, textW - 20);
    ctx.restore();
  }

  // 🎬 Legendas Dinâmicas Sincronizadas (VIRAL_REELS / EDUCATIONAL / CLASSIC)
  const subtitleMode = style.subtitleStyle || 'VIRAL_REELS';
  const rawSub = (scene.subtitleText || scene.narration || '').trim();
  if (showSubtitles && subtitleMode !== 'NONE' && rawSub) {
    const words = rawSub.split(/\s+/).filter(Boolean);
    const activeWordIdx = Math.min(words.length - 1, Math.floor(sceneRatio * words.length));

    if (subtitleMode === 'VIRAL_REELS') {
      // Estilo CapCut/Reels: mostra blocos de 5 palavras com a palavra actual destacada a laranja vibrante
      const chunkSize = 5;
      const chunkStart = Math.floor(activeWordIdx / chunkSize) * chunkSize;
      const chunkWords = words.slice(chunkStart, chunkStart + chunkSize);
      const localActive = activeWordIdx - chunkStart;

      ctx.save();
      ctx.font = '900 44px "Segoe UI", system-ui, sans-serif';
      const spacing = 18;
      const widths = chunkWords.map((w) => ctx.measureText(w).width);
      const totalW = widths.reduce((a, b) => a + b, 0) + spacing * Math.max(0, chunkWords.length - 1);
      const boxW = Math.min(virtualW - 160, totalW + 72);

      ctx.fillStyle = 'rgba(2, 6, 23, 0.86)';
      ctx.beginPath();
      ctx.roundRect((virtualW - boxW) / 2, virtualH - 134, boxW, 86, 22);
      ctx.fill();
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.65)';
      ctx.lineWidth = 3;
      ctx.stroke();

      let curX = (virtualW - Math.min(totalW, boxW - 48)) / 2;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      chunkWords.forEach((word, i) => {
        const w = widths[i] || 0;
        if (i === localActive) {
          ctx.fillStyle = '#f97316';
          ctx.beginPath();
          ctx.roundRect(curX - 10, virtualH - 118, w + 20, 54, 12);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
        } else {
          ctx.fillStyle = '#f8fafc';
        }
        ctx.fillText(word, curX, virtualH - 91);
        curX += w + spacing;
      });
      ctx.restore();
    } else if (subtitleMode === 'EDUCATIONAL') {
      // Barra educativa limpa em 2 linhas / frase completa
      const sub = rawSub.slice(0, 145);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.beginPath();
      ctx.roundRect(120, virtualH - 100, virtualW - 240, 68, 16);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 27px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(sub, virtualW / 2, virtualH - 66, virtualW - 300);
    } else {
      // CLASSIC: legenda minimalista com contorno escuro
      const sub = rawSub.slice(0, 125);
      ctx.save();
      ctx.font = '700 30px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.9)';
      ctx.lineWidth = 6;
      ctx.strokeText(sub, virtualW / 2, virtualH - 62, virtualW - 260);
      ctx.fillStyle = '#fef08a';
      ctx.fillText(sub, virtualW / 2, virtualH - 62, virtualW - 260);
      ctx.restore();
    }
  }

  ctx.restore();
  return { activePen, activeElementId };
}
