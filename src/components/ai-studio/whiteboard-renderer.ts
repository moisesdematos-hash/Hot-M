import type {
  AspectRatio,
  CartoonCharacter,
  CharacterExpression,
  VisualStyle,
  WhiteboardIllustration,
  WhiteboardScene,
} from '@/modules/ai-studio/whiteboard-service';

export function getCanvasDimensions(ratio: AspectRatio): { width: number; height: number } {
  if (ratio === '9:16') return { width: 720, height: 1280 };
  if (ratio === '1:1') return { width: 1080, height: 1080 };
  return { width: 1280, height: 720 };
}

const CHARACTER_PALETTES: Record<
  Exclude<CartoonCharacter, 'none'>,
  { outfit: string; accent: string; skin: string; hair: string; label: string }
> = {
  professor: { outfit: '#1e3a8a', accent: '#f59e0b', skin: '#8d5524', hair: '#111827', label: 'Prof. Mateus' },
  empresaria: { outfit: '#9d174d', accent: '#fbbf24', skin: '#7c4722', hair: '#18181b', label: 'Dra. Beatriz' },
  estudante: { outfit: '#047857', accent: '#38bdf8', skin: '#a16236', hair: '#0f172a', label: 'João (Aluno)' },
  tecnico: { outfit: '#334155', accent: '#22c55e', skin: '#6f3e1d', hair: '#09090b', label: 'Eng. Wilson' },
  medica: { outfit: '#f8fafc', accent: '#0284c7', skin: '#8d5524', hair: '#1e1b4b', label: 'Dra. Ana' },
};

function drawCartoonCharacter(
  ctx: CanvasRenderingContext2D,
  character: CartoonCharacter,
  expression: CharacterExpression,
  cx: number,
  cy: number,
  progress: number,
  isClassic: boolean
) {
  if (character === 'none') return;
  const pal = CHARACTER_PALETTES[character];
  const bob = Math.sin(progress * Math.PI * 6) * 5;
  const wave = Math.sin(progress * Math.PI * 8) * 14;

  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#0f172a';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Torso / Blazer
  ctx.fillStyle = isClassic ? '#ffffff' : pal.outfit;
  ctx.beginPath();
  ctx.roundRect(-54, 42, 108, 118, 28);
  ctx.fill();
  ctx.stroke();

  // Tie / Collar accent
  ctx.fillStyle = isClassic ? '#334155' : pal.accent;
  ctx.beginPath();
  ctx.moveTo(-12, 46);
  ctx.lineTo(12, 46);
  ctx.lineTo(0, 92);
  ctx.closePath();
  ctx.fill();

  // Animated gesturing arm
  ctx.strokeStyle = isClassic ? '#0f172a' : pal.outfit;
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(-48, 72);
  ctx.quadraticCurveTo(-86, 65 - wave * 0.6, -98, 28 - wave);
  ctx.stroke();

  // Hand
  ctx.fillStyle = isClassic ? '#ffffff' : pal.skin;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(-98, 24 - wave, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Head
  ctx.fillStyle = isClassic ? '#ffffff' : pal.skin;
  ctx.beginPath();
  ctx.arc(0, -10, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Hair cap
  ctx.fillStyle = isClassic ? '#1e293b' : pal.hair;
  ctx.beginPath();
  ctx.arc(0, -18, 43, Math.PI * 1.05, Math.PI * 1.95);
  ctx.fill();

  // Eyes (blink periodically)
  const isBlinking = Math.abs(Math.sin(progress * Math.PI * 5)) > 0.96;
  ctx.fillStyle = '#0f172a';
  if (isBlinking) {
    ctx.beginPath();
    ctx.moveTo(-20, -12);
    ctx.lineTo(-10, -12);
    ctx.moveTo(10, -12);
    ctx.lineTo(20, -12);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(-15, -12, 4.5, 0, Math.PI * 2);
    ctx.arc(15, -12, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Mouth / Expression
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  if (expression === 'excited') {
    ctx.fillStyle = '#ffffff';
    ctx.arc(0, 6, 13, 0, Math.PI);
    ctx.fill();
    ctx.stroke();
  } else if (expression === 'thinking') {
    ctx.moveTo(-10, 12);
    ctx.lineTo(10, 8);
    ctx.stroke();
  } else if (expression === 'explaining') {
    const talkOpen = 4 + Math.abs(Math.sin(progress * Math.PI * 14)) * 7;
    ctx.fillStyle = '#7f1d1d';
    ctx.ellipse(0, 10, 10, talkOpen, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.arc(0, 4, 13, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }

  // Name pill under character
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 16px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(pal.label, 0, 182);

  ctx.restore();
}

function drawIllustration(
  ctx: CanvasRenderingContext2D,
  type: WhiteboardIllustration,
  cx: number,
  cy: number,
  progress: number,
  accentColor: string,
  isClassic: boolean
): { penX: number; penY: number } {
  ctx.save();
  ctx.strokeStyle = isClassic ? '#0f172a' : accentColor;
  ctx.fillStyle = isClassic ? 'rgba(15,23,42,0.04)' : `${accentColor}18`;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const r = 82;
  const arcEnd = -Math.PI / 2 + Math.PI * 2 * Math.min(1, progress * 1.4);
  ctx.beginPath();
  ctx.arc(cx, cy, r, -Math.PI / 2, arcEnd);
  ctx.stroke();
  if (progress >= 0.7) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  let penX = cx + Math.cos(arcEnd) * r;
  let penY = cy + Math.sin(arcEnd) * r;

  if (progress > 0.4) {
    const innerP = Math.min(1, (progress - 0.4) / 0.6);
    if (type === 'chart') {
      ctx.strokeStyle = isClassic ? '#0f172a' : accentColor;
      const bars = [35, 62, 90];
      bars.forEach((h, i) => {
        const bp = Math.min(1, Math.max(0, innerP * 3 - i));
        const bx = cx - 48 + i * 36;
        const bh = h * bp;
        ctx.strokeRect(bx, cy + 42 - bh, 24, bh);
        penX = bx + 24;
        penY = cy + 42 - bh;
      });
    } else if (type === 'check') {
      ctx.strokeStyle = isClassic ? '#0f172a' : '#16a34a';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(cx - 36, cy + 4);
      ctx.lineTo(cx - 10, cy + 30);
      ctx.lineTo(cx + 42, cy - 30);
      ctx.stroke();
      penX = cx + 42;
      penY = cy - 30;
    } else if (type === 'money') {
      ctx.fillStyle = isClassic ? '#0f172a' : accentColor;
      ctx.font = '900 54px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.globalAlpha = innerP;
      ctx.fillText('Kz', cx, cy + 4);
      penX = cx + 34;
      penY = cy + 10;
    } else {
      const icons: Record<WhiteboardIllustration, string> = {
        rocket: '🚀',
        money: '💰',
        chart: '📈',
        brain: '🧠',
        target: '🎯',
        shield: '🛡️',
        check: '✅',
        globe: '🌍',
      };
      ctx.font = '68px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.globalAlpha = innerP;
      ctx.fillText(icons[type], cx, cy + 4);
    }
  }

  ctx.restore();
  return { penX, penY };
}

function drawMarkerPen(ctx: CanvasRenderingContext2D, x: number, y: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.65);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(14, -6);
  ctx.lineTo(14, 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(14, -8, 86, 16);
  ctx.fillStyle = color;
  ctx.fillRect(84, -8, 16, 16);
  ctx.restore();
}

export function renderWhiteboardProFrame(params: {
  ctx: CanvasRenderingContext2D;
  scene: WhiteboardScene;
  sceneProgress: number;
  totalScenes: number;
  globalStyle: VisualStyle;
  aspectRatio: AspectRatio;
  presenterName: string;
}) {
  const { ctx, scene, sceneProgress, totalScenes, globalStyle, aspectRatio, presenterName } = params;
  const { width, height } = getCanvasDimensions(aspectRatio);
  const activeStyle = scene.visualStyle || globalStyle;
  const isClassic = activeStyle === 'CLASSIC_WHITEBOARD';
  const accent = isClassic ? '#0f172a' : scene.accentColor || '#ea580c';
  const isVertical = aspectRatio === '9:16';

  // Entry transition transform
  ctx.save();
  if (sceneProgress < 0.12) {
    const t = sceneProgress / 0.12;
    if (scene.transition === 'fade') ctx.globalAlpha = t;
    if (scene.transition === 'slide') ctx.translate((1 - t) * 45, 0);
    if (scene.transition === 'zoom') {
      const s = 0.94 + 0.06 * t;
      ctx.translate((width * (1 - s)) / 2, (height * (1 - s)) / 2);
      ctx.scale(s, s);
    }
  }

  // 1. Background according to Visual Style
  if (activeStyle === 'CLASSIC_WHITEBOARD') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#e5e7eb';
    for (let gx = 40; gx < width; gx += 40) {
      for (let gy = 40; gy < height; gy += 40) {
        ctx.fillRect(gx, gy, 2, 2);
      }
    }
  } else if (activeStyle === 'CARTOON_ANIMATION') {
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, '#eff6ff');
    grad.addColorStop(1, '#fff7ed');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    // Decorative cartoon studio circles
    ctx.fillStyle = `${accent}14`;
    ctx.beginPath();
    ctx.arc(width - 90, 110, 160, 0, Math.PI * 2);
    ctx.fill();
  } else if (activeStyle === 'HYBRID_WHITEBOARD') {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, '#f8fafc');
    grad.addColorStop(1, '#eef2ff');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else {
    // COLORFUL_PREMIUM
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, '#fffdfb');
    grad.addColorStop(1, '#fff7ed');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  // Top progress strip
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, width * ((scene.sceneNumber - 1 + sceneProgress) / Math.max(1, totalScenes)), 10);

  // Header metadata
  ctx.fillStyle = '#64748b';
  ctx.font = 'bold 18px "Segoe UI", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(
    `CENA ${scene.sceneNumber}/${totalScenes}  •  ${activeStyle.replace('_', ' ')}`,
    56,
    56
  );

  // Title (0% -> 24%)
  const titleP = Math.min(1, sceneProgress / 0.24);
  const visibleTitle = scene.title.slice(0, Math.ceil(scene.title.length * titleP));
  ctx.fillStyle = '#0f172a';
  ctx.font = `900 ${isVertical ? 38 : 42}px "Segoe UI", sans-serif`;
  ctx.fillText(visibleTitle, 56, 118, width - 112);

  // Hand-drawn underline
  const underlineW = Math.min(width - 140, ctx.measureText(visibleTitle).width + 20);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(56, 134);
  ctx.lineTo(56 + underlineW * titleP, 134);
  ctx.stroke();

  let penX = 56 + underlineW * titleP;
  let penY = 134;

  // Illustration + Character coordinates adapted to aspect ratio
  const illX = isVertical ? width * 0.28 : width - 210;
  const illY = isVertical ? 320 : 250;
  const charX = isVertical ? width * 0.72 : width - 210;
  const charY = isVertical ? 320 : 455;

  if (sceneProgress > 0.14) {
    const illP = Math.min(1, (sceneProgress - 0.14) / 0.36);
    const p = drawIllustration(ctx, scene.illustration, illX, illY, illP, accent, isClassic);
    if (sceneProgress <= 0.5) {
      penX = p.penX;
      penY = p.penY;
    }
  }

  // Cartoon character rendered in CARTOON_ANIMATION, HYBRID_WHITEBOARD, COLORFUL_PREMIUM (or when selected)
  if (scene.character !== 'none' && sceneProgress > 0.1) {
    drawCartoonCharacter(ctx, scene.character, scene.expression, charX, charY, sceneProgress, isClassic);
  }

  // Bullets (30% -> 88%)
  const bulletStartY = isVertical ? 560 : 225;
  const bulletMaxW = isVertical ? width - 140 : width - 460;

  scene.bullets.slice(0, 4).forEach((bullet, idx) => {
    const startP = 0.28 + idx * 0.15;
    if (sceneProgress < startP) return;
    const itemP = Math.min(1, (sceneProgress - startP) / 0.15);
    const by = bulletStartY + idx * (isVertical ? 110 : 88);

    // Card pill in Colorful Premium & Hybrid
    if (activeStyle === 'COLORFUL_PREMIUM' || activeStyle === 'HYBRID_WHITEBOARD') {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(52, by - 36, bulletMaxW + 46, 62, 14);
      ctx.fill();
      ctx.stroke();
    }

    ctx.strokeStyle = isClassic ? '#0f172a' : '#16a34a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(82, by - 5, 15, 0, Math.PI * 2 * Math.min(1, itemP * 2));
    ctx.stroke();

    ctx.fillStyle = isClassic ? '#0f172a' : '#16a34a';
    ctx.font = 'bold 18px "Segoe UI", sans-serif';
    ctx.fillText('✓', 75, by + 1);

    const visibleText = bullet.slice(0, Math.ceil(bullet.length * itemP));
    ctx.fillStyle = '#1e293b';
    ctx.font = `600 ${isVertical ? 24 : 26}px "Segoe UI", sans-serif`;
    ctx.fillText(visibleText, 112, by + 3, bulletMaxW - 24);

    if (itemP < 1) {
      penX = Math.min(width - 80, 112 + ctx.measureText(visibleText).width + 6);
      penY = by - 4;
    }
  });

  // Subtitle / Narration Bar
  const captionBarH = isVertical ? 140 : 88;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.93)';
  ctx.fillRect(0, height - captionBarH, width, captionBarH);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `500 ${isVertical ? 20 : 21}px "Segoe UI", sans-serif`;
  const subRaw = scene.subtitleText || scene.narration;
  const maxChars = isVertical ? 56 : 96;
  const subText = subRaw.length > maxChars ? `${subRaw.slice(0, maxChars - 3)}...` : subRaw;
  ctx.fillText(`🎙️ ${presenterName}: "${subText}"`, 40, height - captionBarH / 2 + 7, width - 80);

  // Animated marker pen in Classic & Hybrid & Colorful while drawing
  if (sceneProgress < 0.92 && activeStyle !== 'CARTOON_ANIMATION') {
    drawMarkerPen(ctx, penX, penY, accent);
  }

  ctx.restore();
}
