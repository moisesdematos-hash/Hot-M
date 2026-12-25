'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, Film, Volume2, Sparkles, Download } from 'lucide-react';
import { getEditorialTheme } from '@/modules/ebook-studio/themes';
import type { EditorialDocumentV2 } from '@/modules/ebook-studio/types';
import {
  loadPreferredHotmVoiceId,
  NEURAL_VOICE_PRESETS,
} from '@/modules/whiteboard-studio/audio-engine';

type TrailerAspect = '9:16' | '16:9' | '1:1';

interface TrailerScene {
  id: string;
  kind: 'COVER_INTRO' | 'CHAPTER' | 'MULTI_DEVICE' | 'CTA_OUTRO';
  durationSec: number;
  badge: string;
  headline: string;
  subline: string;
  bullets: string[];
  imageUrl?: string;
  narration: string;
}

interface EbookTrailerStudioProps {
  doc: EditorialDocumentV2;
  productId?: string;
  studioDark?: boolean;
  onSuccess?: (msg: string) => void;
  onError?: (msg: string) => void;
}

const ASPECT_DIMS: Record<TrailerAspect, { w: number; h: number; label: string }> = {
  '9:16': { w: 720, h: 1280, label: '📱 9:16 Reels / TikTok / Status' },
  '16:9': { w: 1280, h: 720, label: '🖥️ 16:9 YouTube / Página de Vendas' },
  '1:1': { w: 960, h: 960, label: '🟦 1:1 Feed Instagram / Facebook' },
};

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 4
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0]!;
  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i]!;
      if (lines.length >= maxLines - 1) break;
    }
  }
  lines.push(current);
  return lines.slice(0, maxLines);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  zoom = 1
) {
  const imgRatio = (img.naturalWidth || 1) / (img.naturalHeight || 1);
  const boxRatio = w / h;
  let drawW = w * zoom;
  let drawH = h * zoom;
  if (imgRatio > boxRatio) {
    drawH = h * zoom;
    drawW = drawH * imgRatio;
  } else {
    drawW = w * zoom;
    drawH = drawW / imgRatio;
  }
  const dx = x + (w - drawW) / 2;
  const dy = y + (h - drawH) / 2;
  ctx.drawImage(img, dx, dy, drawW, drawH);
}

async function loadImageSafe(url?: string): Promise<HTMLImageElement | null> {
  if (!url) return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => resolve(null), 5000);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}

function buildTrailerScenes(doc: EditorialDocumentV2, ctaText: string): TrailerScene[] {
  const chapters = doc.sections
    .filter((s) => s.enabled && s.type === 'CHAPTER')
    .slice(0, 4);

  const scenes: TrailerScene[] = [
    {
      id: 'cover_intro',
      kind: 'COVER_INTRO',
      durationSec: 5,
      badge: doc.cover.badgeText || 'EDIÇÃO DIGITAL OFICIAL',
      headline: doc.cover.title || doc.title,
      subline: doc.cover.subtitle || doc.subtitle || `Por ${doc.authorName || 'HOT-M Academy'}`,
      bullets: [],
      imageUrl: doc.cover.imageUrl,
      narration: `Apresentamos ${doc.title}. ${doc.subtitle || 'Um guia prático e completo para transformar conhecimento em resultados reais.'}`,
    },
  ];

  chapters.forEach((ch, idx) => {
    const imgBlock = ch.blocks.find((b) => b.type === 'image');
    const paraBlock = ch.blocks.find((b) => b.type === 'paragraph');
    const paraSnippet =
      paraBlock && paraBlock.type === 'paragraph'
        ? paraBlock.text.replace(/\s+/g, ' ').slice(0, 130)
        : '';
    const bullets =
      ch.keyTakeaways && ch.keyTakeaways.length > 0
        ? ch.keyTakeaways.slice(0, 3)
        : paraSnippet
        ? [paraSnippet]
        : ['Estratégias práticas passo a passo', 'Aplicação imediata no seu projeto'];

    scenes.push({
      id: `ch_${ch.id}`,
      kind: 'CHAPTER',
      durationSec: 5.5,
      badge: `CAPÍTULO ${String(ch.number || idx + 1).padStart(2, '0')}`,
      headline: ch.title,
      subline: paraSnippet,
      bullets,
      imageUrl: imgBlock && imgBlock.type === 'image' ? imgBlock.url : doc.cover.imageUrl,
      narration: `No capítulo ${ch.number || idx + 1}, ${ch.title}. ${bullets[0] || ''}`,
    });
  });

  scenes.push({
    id: 'multi_device',
    kind: 'MULTI_DEVICE',
    durationSec: 5,
    badge: 'LEITURA EM QUALQUER DISPOSITIVO',
    headline: 'PDF + EPUB + Leitor Interativo',
    subline: 'Aceda imediatamente no telemóvel, tablet ou computador — sempre consigo.',
    bullets: ['PDF Editorial de Alta Definição', 'EPUB 3 Responsivo', 'Acesso Vitalício na Área de Membros'],
    imageUrl: doc.cover.imageUrl,
    narration: 'Leia onde e quando quiser: no telemóvel, tablet ou computador, em PDF editorial, EPUB e leitor interativo.',
  });

  scenes.push({
    id: 'cta_outro',
    kind: 'CTA_OUTRO',
    durationSec: 5,
    badge: 'ACESSO IMEDIATO • HOT-M',
    headline: doc.cover.title || doc.title,
    subline: ctaText.trim() || 'Disponível agora na HOT-M • Acesso Imediato',
    bullets: [`Autor: ${doc.cover.authorName || doc.authorName || 'HOT-M Academy'}`],
    imageUrl: doc.cover.imageUrl,
    narration: `Garanta agora o seu exemplar de ${doc.title}. ${ctaText}.`,
  });

  return scenes;
}

export default function EbookTrailerStudio({
  doc,
  productId,
  studioDark = false,
  onSuccess,
  onError,
}: EbookTrailerStudioProps) {
  const [aspect, setAspect] = useState<TrailerAspect>('9:16');
  const [ctaText, setCtaText] = useState('Disponível agora na HOT-M • Acesso Imediato');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [musicEnabled, setMusicEnabled] = useState(true);
  const [subtitlesEnabled, setSubtitlesEnabled] = useState(true);
  const [neuralVoiceId, setNeuralVoiceId] = useState<string>(() => loadPreferredHotmVoiceId());

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [exportPercent, setExportPercent] = useState(0);
  const [isExporting, setIsExporting] = useState(false);
  const [lastVideoBlobUrl, setLastVideoBlobUrl] = useState<string | null>(null);
  const [lastVideoBlob, setLastVideoBlob] = useState<Blob | null>(null);
  const [isPublishingCover, setIsPublishingCover] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageMapRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const rafRef = useRef<number | null>(null);

  const theme = useMemo(() => getEditorialTheme(doc.themeId), [doc.themeId]);
  const scenes = useMemo(() => buildTrailerScenes(doc, ctaText), [doc, ctaText]);
  const totalDurationSec = useMemo(
    () => scenes.reduce((acc, s) => acc + s.durationSec, 0),
    [scenes]
  );

  // Preload cover + chapter images for crisp canvas drawing
  useEffect(() => {
    let active = true;
    const urls = Array.from(
      new Set(
        [doc.cover.imageUrl, ...scenes.map((s) => s.imageUrl)].filter(
          (u): u is string => Boolean(u)
        )
      )
    );
    void Promise.all(
      urls.map(async (u) => {
        if (imageMapRef.current.has(u)) return;
        const img = await loadImageSafe(u);
        if (active && img) {
          imageMapRef.current.set(u, img);
        }
      })
    );
    return () => {
      active = false;
    };
  }, [doc.cover.imageUrl, scenes]);

  const drawFrameAt = useCallback(
    (ctx: CanvasRenderingContext2D, width: number, height: number, globalTimeSec: number) => {
      // Find active scene
      let elapsed = 0;
      let activeScene = scenes[0]!;
      let localTime = 0;
      for (const sc of scenes) {
        if (globalTimeSec <= elapsed + sc.durationSec || sc === scenes[scenes.length - 1]) {
          activeScene = sc;
          localTime = Math.max(0, Math.min(sc.durationSec, globalTimeSec - elapsed));
          break;
        }
        elapsed += sc.durationSec;
      }

      const progress = Math.min(1, localTime / Math.max(0.1, activeScene.durationSec));
      const easeOut = 1 - Math.pow(1 - Math.min(1, localTime / 0.8), 3);
      const fadeOut =
        localTime > activeScene.durationSec - 0.35
          ? Math.max(0, (activeScene.durationSec - localTime) / 0.35)
          : 1;
      const sceneAlpha = Math.min(easeOut, fadeOut);

      const coverBg = doc.cover.backgroundColor || theme.palette.coverBg || '#0f172a';
      const accent = doc.cover.accentColor || theme.palette.accent || '#ea580c';
      const coverText = doc.cover.textColor || theme.palette.coverText || '#ffffff';
      const isPortrait = height > width;
      const minSide = Math.min(width, height);

      // 1. Studio Background Gradient
      const bgGrad = ctx.createLinearGradient(0, 0, width, height);
      bgGrad.addColorStop(0, '#090d16');
      bgGrad.addColorStop(0.5, coverBg);
      bgGrad.addColorStop(1, '#050811');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Ambient glowing radial orb
      const orbX = width * (0.25 + 0.5 * Math.sin(globalTimeSec * 0.4));
      const orbY = height * 0.25;
      const radGrad = ctx.createRadialGradient(orbX, orbY, 10, orbX, orbY, minSide * 0.85);
      radGrad.addColorStop(0, `${accent}44`);
      radGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = radGrad;
      ctx.fillRect(0, 0, width, height);

      // Subtle floating studio particles
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      for (let i = 0; i < 14; i++) {
        const px = ((i * 197 + globalTimeSec * (12 + (i % 4) * 6)) % (width + 60)) - 30;
        const py = ((i * 131 + Math.sin(globalTimeSec + i) * 30) % height + height) % height;
        ctx.beginPath();
        ctx.arc(px, py, 2 + (i % 4), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Helper to render 3D hardcover e-book mockup
      const draw3DBook = (cx: number, cy: number, bookW: number, bookH: number, tilt: number) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(tilt);

        // Soft studio drop shadow
        ctx.shadowColor = 'rgba(0,0,0,0.58)';
        ctx.shadowBlur = 42;
        ctx.shadowOffsetX = 18;
        ctx.shadowOffsetY = 26;

        // White pages block on the right edge (3D thickness)
        const thickness = Math.max(12, bookW * 0.055);
        ctx.fillStyle = '#f1f5f9';
        drawRoundedRect(ctx, -bookW / 2 + thickness, -bookH / 2 + 4, bookW, bookH - 8, 12);
        ctx.fill();

        // Main Cover Surface
        ctx.shadowBlur = 14;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 6;
        ctx.save();
        drawRoundedRect(ctx, -bookW / 2, -bookH / 2, bookW, bookH, 14);
        ctx.clip();

        ctx.fillStyle = coverBg;
        ctx.fillRect(-bookW / 2, -bookH / 2, bookW, bookH);

        const coverImg = doc.cover.imageUrl ? imageMapRef.current.get(doc.cover.imageUrl) : null;
        if (coverImg) {
          drawImageCover(ctx, coverImg, -bookW / 2, -bookH / 2, bookW, bookH, 1 + progress * 0.06);
          const scrim = ctx.createLinearGradient(0, -bookH / 2, 0, bookH / 2);
          scrim.addColorStop(0, 'rgba(0,0,0,0.28)');
          scrim.addColorStop(0.55, 'rgba(0,0,0,0.45)');
          scrim.addColorStop(1, 'rgba(0,0,0,0.82)');
          ctx.fillStyle = scrim;
          ctx.fillRect(-bookW / 2, -bookH / 2, bookW, bookH);
        }

        // Book Spine Highlight
        const spineGrad = ctx.createLinearGradient(-bookW / 2, 0, -bookW / 2 + 24, 0);
        spineGrad.addColorStop(0, 'rgba(0,0,0,0.45)');
        spineGrad.addColorStop(0.45, 'rgba(255,255,255,0.22)');
        spineGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = spineGrad;
        ctx.fillRect(-bookW / 2, -bookH / 2, 24, bookH);

        // Accent bar + Badge + Title inside Cover
        const pad = bookW * 0.1;
        ctx.fillStyle = accent;
        ctx.fillRect(-bookW / 2 + pad, -bookH / 2 + pad, bookW * 0.24, 5);

        ctx.fillStyle = coverText;
        ctx.font = `900 ${Math.round(bookW * 0.092)}px system-ui, -apple-system, sans-serif`;
        ctx.textAlign = 'left';
        const titleLines = wrapCanvasText(ctx, doc.cover.title || doc.title, bookW - pad * 2, 4);
        let ty = -bookH / 2 + bookH * 0.56;
        for (const line of titleLines) {
          ctx.fillText(line, -bookW / 2 + pad, ty);
          ty += bookW * 0.11;
        }

        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.font = `700 ${Math.round(bookW * 0.045)}px system-ui, -apple-system, sans-serif`;
        ctx.fillText(
          (doc.cover.authorName || doc.authorName || 'HOT-M Academy').slice(0, 32),
          -bookW / 2 + pad,
          bookH / 2 - pad
        );

        // Sweeping Metallic Sheen
        const sheenX = -bookW + (progress * 2.4 * bookW);
        const sheenGrad = ctx.createLinearGradient(sheenX, -bookH / 2, sheenX + bookW * 0.45, bookH / 2);
        sheenGrad.addColorStop(0, 'rgba(255,255,255,0)');
        sheenGrad.addColorStop(0.5, 'rgba(255,255,255,0.18)');
        sheenGrad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = sheenGrad;
        ctx.fillRect(-bookW / 2, -bookH / 2, bookW, bookH);

        ctx.restore();
        ctx.restore();
      };

      ctx.save();
      ctx.globalAlpha = Math.max(0.05, sceneAlpha);

      if (activeScene.kind === 'COVER_INTRO' || activeScene.kind === 'CTA_OUTRO') {
        const bookH = isPortrait ? height * 0.44 : height * 0.62;
        const bookW = bookH * 0.68;
        const bookX = isPortrait ? width * 0.5 : width * 0.3;
        const bookY = isPortrait ? height * 0.36 : height * 0.5;
        const tilt = Math.sin(progress * Math.PI * 2) * 0.035 - 0.03;
        draw3DBook(bookX, bookY + (1 - easeOut) * 35, bookW, bookH, tilt);

        // Right or Bottom Copy Block
        const textX = isPortrait ? width * 0.5 : width * 0.54;
        const textMaxW = isPortrait ? width * 0.84 : width * 0.4;
        let textY = isPortrait ? height * 0.65 : height * 0.32;
        ctx.textAlign = isPortrait ? 'center' : 'left';

        // Pill Badge
        ctx.font = `900 ${Math.round(minSide * 0.024)}px system-ui, sans-serif`;
        const badgeText = activeScene.badge.toUpperCase();
        const badgeW = ctx.measureText(badgeText).width + 32;
        const bx = isPortrait ? textX - badgeW / 2 : textX;
        ctx.fillStyle = accent;
        drawRoundedRect(ctx, bx, textY - 22, badgeW, 32, 16);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillText(badgeText, isPortrait ? textX : textX + 16, textY);
        textY += 46;

        // Headline
        const headSize = Math.round(minSide * 0.058);
        ctx.font = `900 ${headSize}px system-ui, -apple-system, sans-serif`;
        ctx.fillStyle = '#ffffff';
        const headLines = wrapCanvasText(ctx, activeScene.headline, textMaxW, 3);
        for (const l of headLines) {
          ctx.fillText(l, textX, textY);
          textY += headSize * 1.15;
        }
        textY += 10;

        // Subline / CTA Button
        if (activeScene.kind === 'CTA_OUTRO') {
          const ctaFont = Math.round(minSide * 0.032);
          ctx.font = `800 ${ctaFont}px system-ui, sans-serif`;
          const ctaLines = wrapCanvasText(ctx, activeScene.subline, textMaxW - 36, 2);
          const boxH = ctaLines.length * (ctaFont * 1.35) + 28;
          const boxX = isPortrait ? textX - textMaxW / 2 : textX;
          ctx.fillStyle = '#ffffff';
          drawRoundedRect(ctx, boxX, textY, textMaxW, boxH, 16);
          ctx.fill();
          ctx.fillStyle = '#0f172a';
          let cy = textY + ctaFont + 14;
          for (const cl of ctaLines) {
            ctx.fillText(cl, isPortrait ? textX : boxX + 20, cy);
            cy += ctaFont * 1.35;
          }
        } else {
          const subSize = Math.round(minSide * 0.03);
          ctx.font = `500 ${subSize}px system-ui, sans-serif`;
          ctx.fillStyle = 'rgba(241,245,249,0.88)';
          const subLines = wrapCanvasText(ctx, activeScene.subline, textMaxW, 3);
          for (const sl of subLines) {
            ctx.fillText(sl, textX, textY);
            textY += subSize * 1.35;
          }
        }
      } else if (activeScene.kind === 'CHAPTER') {
        // Editorial Chapter Showcase Card
        const cardW = width * 0.86;
        const cardH = isPortrait ? height * 0.68 : height * 0.72;
        const cardX = (width - cardW) / 2;
        const cardY = (height - cardH) / 2 - (subtitlesEnabled ? 22 : 0);

        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.45)';
        ctx.shadowBlur = 35;
        ctx.fillStyle = 'rgba(255,255,255,0.97)';
        drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 24);
        ctx.fill();
        ctx.restore();

        // Top or Left Image Area with Ken Burns Zoom
        const imgBoxX = cardX + 20;
        const imgBoxY = cardY + 20;
        const imgBoxW = isPortrait ? cardW - 40 : cardW * 0.44;
        const imgBoxH = isPortrait ? cardH * 0.38 : cardH - 40;

        ctx.save();
        drawRoundedRect(ctx, imgBoxX, imgBoxY, imgBoxW, imgBoxH, 16);
        ctx.clip();
        ctx.fillStyle = coverBg;
        ctx.fillRect(imgBoxX, imgBoxY, imgBoxW, imgBoxH);
        const chImg = activeScene.imageUrl ? imageMapRef.current.get(activeScene.imageUrl) : null;
        if (chImg) {
          drawImageCover(ctx, chImg, imgBoxX, imgBoxY, imgBoxW, imgBoxH, 1 + progress * 0.1);
        }
        ctx.restore();

        // Text Content inside Open Book Page
        const contentX = isPortrait ? cardX + 30 : imgBoxX + imgBoxW + 34;
        const contentW = isPortrait ? cardW - 60 : cardW - imgBoxW - 76;
        let cy = isPortrait ? imgBoxY + imgBoxH + 42 : cardY + 56;
        ctx.textAlign = 'left';

        ctx.fillStyle = accent;
        ctx.font = `900 ${Math.round(minSide * 0.025)}px system-ui, sans-serif`;
        ctx.fillText(activeScene.badge, contentX, cy);
        cy += 36;

        const chHeadSize = Math.round(minSide * 0.044);
        ctx.fillStyle = '#0f172a';
        ctx.font = `900 ${chHeadSize}px system-ui, sans-serif`;
        const chLines = wrapCanvasText(ctx, activeScene.headline, contentW, 3);
        for (const line of chLines) {
          ctx.fillText(line, contentX, cy);
          cy += chHeadSize * 1.18;
        }
        cy += 14;

        // Animated Bullets
        const bulletFont = Math.round(minSide * 0.027);
        ctx.font = `600 ${bulletFont}px system-ui, sans-serif`;
        activeScene.bullets.forEach((b, bIdx) => {
          const reveal = Math.min(1, Math.max(0, (localTime - 0.5 - bIdx * 0.6) / 0.5));
          if (reveal <= 0) return;
          ctx.save();
          ctx.globalAlpha = sceneAlpha * reveal;
          ctx.fillStyle = accent;
          ctx.beginPath();
          ctx.arc(contentX + 7, cy - bulletFont * 0.35, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#334155';
          const bLines = wrapCanvasText(ctx, b, contentW - 26, 2);
          for (const bl of bLines) {
            ctx.fillText(bl, contentX + 22, cy);
            cy += bulletFont * 1.38;
          }
          cy += 8;
          ctx.restore();
        });
      } else if (activeScene.kind === 'MULTI_DEVICE') {
        ctx.textAlign = 'center';
        ctx.fillStyle = accent;
        ctx.font = `900 ${Math.round(minSide * 0.025)}px system-ui, sans-serif`;
        ctx.fillText(activeScene.badge, width / 2, height * 0.14);

        const hSize = Math.round(minSide * 0.052);
        ctx.fillStyle = '#ffffff';
        ctx.font = `900 ${hSize}px system-ui, sans-serif`;
        ctx.fillText(activeScene.headline, width / 2, height * 0.14 + hSize * 1.25);

        // Draw Laptop + Tablet + Smartphone Frames with E-book Cover inside
        const centerY = height * 0.53;
        const lapW = isPortrait ? width * 0.62 : width * 0.42;
        const lapH = lapW * 0.64;
        const coverImg = doc.cover.imageUrl ? imageMapRef.current.get(doc.cover.imageUrl) : null;

        // Laptop
        ctx.save();
        ctx.fillStyle = '#1e293b';
        drawRoundedRect(ctx, width / 2 - lapW / 2, centerY - lapH / 2, lapW, lapH, 16);
        ctx.fill();
        ctx.save();
        drawRoundedRect(ctx, width / 2 - lapW / 2 + 12, centerY - lapH / 2 + 12, lapW - 24, lapH - 24, 8);
        ctx.clip();
        ctx.fillStyle = coverBg;
        ctx.fillRect(width / 2 - lapW / 2 + 12, centerY - lapH / 2 + 12, lapW - 24, lapH - 24);
        if (coverImg) {
          drawImageCover(ctx, coverImg, width / 2 - lapW / 2 + 12, centerY - lapH / 2 + 12, lapW - 24, lapH - 24, 1.04);
        }
        ctx.restore();
        // Laptop base
        ctx.fillStyle = '#475569';
        drawRoundedRect(ctx, width / 2 - lapW * 0.58, centerY + lapH / 2 + 2, lapW * 1.16, 12, 6);
        ctx.fill();
        ctx.restore();

        // Smartphone on the right
        const phoneW = lapW * 0.28;
        const phoneH = phoneW * 1.95;
        const phoneX = width / 2 + lapW * 0.36;
        const phoneY = centerY + lapH * 0.08 - phoneH / 2;
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.5)';
        ctx.shadowBlur = 24;
        ctx.fillStyle = '#0f172a';
        drawRoundedRect(ctx, phoneX, phoneY, phoneW, phoneH, 18);
        ctx.fill();
        ctx.save();
        drawRoundedRect(ctx, phoneX + 7, phoneY + 10, phoneW - 14, phoneH - 20, 12);
        ctx.clip();
        ctx.fillStyle = coverBg;
        ctx.fillRect(phoneX + 7, phoneY + 10, phoneW - 14, phoneH - 20);
        if (coverImg) {
          drawImageCover(ctx, coverImg, phoneX + 7, phoneY + 10, phoneW - 14, phoneH - 20, 1.05);
        }
        ctx.restore();
        ctx.restore();

        // Bottom caption
        ctx.fillStyle = 'rgba(241,245,249,0.9)';
        ctx.font = `600 ${Math.round(minSide * 0.028)}px system-ui, sans-serif`;
        const subLines = wrapCanvasText(ctx, activeScene.subline, width * 0.82, 2);
        let sy = centerY + lapH * 0.5 + 64;
        for (const sl of subLines) {
          ctx.fillText(sl, width / 2, sy);
          sy += minSide * 0.038;
        }
      }

      ctx.restore();

      // Dynamic Reels-style Subtitles at bottom
      if (subtitlesEnabled && activeScene.narration) {
        const subFont = Math.round(minSide * 0.028);
        ctx.save();
        ctx.font = `800 ${subFont}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        const subLines = wrapCanvasText(ctx, activeScene.narration, width * 0.84, 2);
        const padX = 22;
        const padY = 12;
        const maxLineW = Math.max(...subLines.map((l) => ctx.measureText(l).width), 120);
        const boxW = maxLineW + padX * 2;
        const boxH = subLines.length * (subFont * 1.32) + padY * 2;
        const boxX = (width - boxW) / 2;
        const boxY = height - boxH - Math.round(height * 0.045);

        ctx.fillStyle = 'rgba(0,0,0,0.72)';
        drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 14);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        let ty = boxY + padY + subFont;
        for (const line of subLines) {
          ctx.fillText(line, width / 2, ty);
          ty += subFont * 1.32;
        }
        ctx.restore();
      }

      // Top Progress Bar
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(0, 0, width, 6);
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, width * Math.min(1, globalTimeSec / Math.max(0.1, totalDurationSec)), 6);
    },
    [doc, scenes, subtitlesEnabled, theme.palette.accent, theme.palette.coverBg, theme.palette.coverText, totalDurationSec]
  );

  // Render preview frame whenever time or settings change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dims = ASPECT_DIMS[aspect];
    if (canvas.width !== dims.w || canvas.height !== dims.h) {
      canvas.width = dims.w;
      canvas.height = dims.h;
    }
    const ctx = canvas.getContext('2d');
    if (ctx) {
      drawFrameAt(ctx, dims.w, dims.h, currentTimeSec);
    }
  }, [aspect, currentTimeSec, drawFrameAt]);

  // Live playback loop
  useEffect(() => {
    if (!isPlaying || isExporting) return;
    let lastPerf = performance.now();
    const tick = (now: number) => {
      const dt = (now - lastPerf) / 1000;
      lastPerf = now;
      setCurrentTimeSec((prev) => {
        const next = prev + dt;
        if (next >= totalDurationSec) {
          setIsPlaying(false);
          return 0;
        }
        return next;
      });
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, isExporting, totalDurationSec]);

  async function handleExportAutoVideo() {
    if (isExporting) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    setIsPlaying(false);
    setIsExporting(true);
    setExportPercent(5);
    setExportStatus('🎙️ A preparar narração Neural HD e edição automática...');

    try {
      const dims = ASPECT_DIMS[aspect];
      canvas.width = dims.w;
      canvas.height = dims.h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D indisponível neste navegador.');

      // 1. Optional Neural HD Voice synthesis per scene
      const sceneAudioBuffers: Array<ArrayBuffer | null> = [];
      if (voiceEnabled) {
        const preset = NEURAL_VOICE_PRESETS.find((v) => v.id === neuralVoiceId);
        for (let i = 0; i < scenes.length; i++) {
          const sc = scenes[i]!;
          setExportStatus(`🎙️ A gerar voz neural (${i + 1}/${scenes.length})...`);
          setExportPercent(5 + Math.round(((i + 1) / scenes.length) * 25));
          try {
            const res = await fetch('/api/v1/ai-studio/whiteboard/tts', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                text: sc.narration,
                locale: preset?.locale || 'pt-AO',
                neuralVoiceId,
                rate: 1.0,
                pitch: 1.0,
              }),
            });
            const data = await res.json();
            if (res.ok && typeof data.audioDataUrl === 'string' && data.audioDataUrl.includes(',')) {
              const base64 = data.audioDataUrl.split(',')[1] || '';
              const bin = atob(base64);
              const arr = new Uint8Array(bin.length);
              for (let b = 0; b < bin.length; b++) arr[b] = bin.charCodeAt(b);
              sceneAudioBuffers.push(arr.buffer);
            } else {
              sceneAudioBuffers.push(null);
            }
          } catch {
            sceneAudioBuffers.push(null);
          }
        }
      }

      // 2. Setup AudioContext & MediaRecorder
      setExportStatus('🎬 A gravar vídeo editado automaticamente...');
      const videoStream = canvas.captureStream(30);
      let audioCtx: AudioContext | null = null;
      let combinedStream: MediaStream = videoStream;

      if (typeof window !== 'undefined' && (voiceEnabled || musicEnabled)) {
        const AudioCtxCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtxCtor) {
          audioCtx = new AudioCtxCtor();
          const dest = audioCtx.createMediaStreamDestination();

          // Schedule gentle ambient chord pad if music enabled
          if (musicEnabled) {
            const masterGain = audioCtx.createGain();
            masterGain.gain.setValueAtTime(0.06, audioCtx.currentTime);
            masterGain.connect(dest);
            const freqs = [220, 277.18, 329.63, 440];
            freqs.forEach((f) => {
              if (!audioCtx) return;
              const osc = audioCtx.createOscillator();
              osc.type = 'sine';
              osc.frequency.setValueAtTime(f, audioCtx.currentTime);
              osc.connect(masterGain);
              osc.start(audioCtx.currentTime);
              osc.stop(audioCtx.currentTime + totalDurationSec + 0.3);
            });
          }

          // Schedule decoded Neural Voice clips aligned with each scene start
          if (voiceEnabled) {
            let offset = 0.2;
            for (let i = 0; i < scenes.length; i++) {
              const buf = sceneAudioBuffers[i];
              if (buf) {
                try {
                  const decoded = await audioCtx.decodeAudioData(buf.slice(0));
                  const src = audioCtx.createBufferSource();
                  src.buffer = decoded;
                  const g = audioCtx.createGain();
                  g.gain.setValueAtTime(1.0, audioCtx.currentTime + offset);
                  src.connect(g);
                  g.connect(dest);
                  src.start(audioCtx.currentTime + offset);
                } catch {
                  // skip undecodable audio clip
                }
              }
              offset += scenes[i]!.durationSec;
            }
          }

          combinedStream = new MediaStream([
            ...videoStream.getVideoTracks(),
            ...dest.stream.getAudioTracks(),
          ]);
        }
      }

      const preferredTypes = [
        'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
        'video/mp4',
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
      ];
      const mimeType =
        preferredTypes.find((t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t)) ||
        'video/webm';

      const recorder = new MediaRecorder(combinedStream, {
        mimeType,
        videoBitsPerSecond: 4_500_000,
      });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const donePromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          resolve(new Blob(chunks, { type: mimeType }));
        };
      });

      recorder.start(200);

      // Real-time 30fps render loop for crisp smooth video capture
      const startPerf = performance.now();
      await new Promise<void>((resolve) => {
        const step = () => {
          const elapsedSec = (performance.now() - startPerf) / 1000;
          drawFrameAt(ctx, dims.w, dims.h, Math.min(elapsedSec, totalDurationSec));
          setCurrentTimeSec(Math.min(elapsedSec, totalDurationSec));
          setExportPercent(30 + Math.min(68, Math.round((elapsedSec / totalDurationSec) * 68)));
          if (elapsedSec < totalDurationSec) {
            requestAnimationFrame(step);
          } else {
            resolve();
          }
        };
        requestAnimationFrame(step);
      });

      recorder.stop();
      const blob = await donePromise;
      if (audioCtx) {
        await audioCtx.close().catch(() => {});
      }

      const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
      const safeSlug = (doc.title || 'ebook')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '_')
        .slice(0, 42);
      const url = URL.createObjectURL(blob);
      setLastVideoBlobUrl(url);
      setLastVideoBlob(blob);

      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeSlug}_trailer_${aspect.replace(':', 'x')}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();

      setExportPercent(100);
      setExportStatus(`✅ Vídeo Trailer (${aspect}) gerado e descarregado com sucesso!`);
      onSuccess?.(`🎬 Vídeo Trailer Automático do eBook (${aspect}) gerado e descarregado!`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao gerar vídeo trailer automático.';
      setExportStatus(`⚠️ ${msg}`);
      onError?.(msg);
    } finally {
      setIsExporting(false);
    }
  }

  async function handlePublishAsHotplaceCover() {
    if (!productId || !lastVideoBlob || isPublishingCover) return;
    setIsPublishingCover(true);
    try {
      const ext = lastVideoBlob.type.includes('mp4') ? 'mp4' : 'webm';
      const fd = new FormData();
      fd.append('file', new File([lastVideoBlob], `ebook-trailer-${Date.now()}.${ext}`, { type: lastVideoBlob.type }));
      fd.append('bucket', 'public_media');
      const uploadRes = await fetch('/api/v1/storage/upload', { method: 'POST', body: fd });
      const uploadData = await uploadRes.json();
      const publicUrl = String(uploadData.publicUrl || uploadData.url || '');
      if (!uploadRes.ok || !publicUrl) {
        throw new Error(uploadData.error || 'Falha ao enviar vídeo trailer para o Storage.');
      }
      const patchRes = await fetch(`/api/v1/products/${productId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ coverImageUrl: publicUrl }),
      });
      if (!patchRes.ok) throw new Error('Vídeo enviado, mas falhou ao atualizar a capa do produto.');
      onSuccess?.('🔥 Vídeo Trailer publicado como Vídeo Capa oficial no Hotplace!');
    } catch (err: unknown) {
      onError?.(err instanceof Error ? err.message : 'Erro ao definir vídeo como capa.');
    } finally {
      setIsPublishingCover(false);
    }
  }

  const cardClass = studioDark
    ? 'bg-slate-900 border-slate-800 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900';

  return (
    <div className={`p-5 rounded-2xl border-2 border-orange-500/40 space-y-4 ${cardClass}`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h4 className="text-base font-black flex items-center gap-2 text-orange-700 dark:text-orange-400">
            <Film className="w-5 h-5" />
            🎬 Book Trailer Automático — Vídeo Só do E-book (Edição 100% Automática)
          </h4>
          <p className="text-xs text-slate-500 mt-0.5">
            Apresenta exclusivamente o seu e-book: Capa 3D animada, folheamento dos capítulos, mockup multi-tela e chamada para ação com Voz Neural HD e legendas.
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-black self-start">
          ⚡ {scenes.length} cenas • {Math.round(totalDurationSec)}s • Custo 0 cr.
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Live Canvas Preview */}
        <div className="lg:col-span-5 flex flex-col items-center gap-3">
          <div className="w-full rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 shadow-xl flex items-center justify-center p-2">
            <canvas
              ref={canvasRef}
              className={`rounded-xl shadow-lg ${
                aspect === '9:16'
                  ? 'max-h-[420px] w-auto'
                  : aspect === '1:1'
                  ? 'max-h-[340px] w-auto'
                  : 'w-full h-auto max-h-[300px]'
              }`}
            />
          </div>

          <div className="w-full flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={isExporting}
                onClick={() => setIsPlaying((p) => !p)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-50"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {isPlaying ? 'Pausar' : 'Pré-visualizar'}
              </button>
              <button
                type="button"
                disabled={isExporting}
                onClick={() => {
                  setIsPlaying(false);
                  setCurrentTimeSec(0);
                }}
                className="p-1.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-orange-500 text-xs"
                title="Reiniciar pré-visualização"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
            <span className="text-[11px] font-mono text-slate-500">
              {currentTimeSec.toFixed(1)}s / {totalDurationSec.toFixed(0)}s
            </span>
          </div>
        </div>

        {/* Settings & Export Controls */}
        <div className="lg:col-span-7 space-y-4 text-xs">
          <div>
            <label className="block font-bold text-slate-500 mb-1.5">Formato do Vídeo</label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(['9:16', '16:9', '1:1'] as TrailerAspect[]).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  disabled={isExporting}
                  onClick={() => setAspect(fmt)}
                  className={`px-3 py-2 rounded-xl border text-[11px] font-bold text-left transition ${
                    aspect === fmt
                      ? 'border-orange-600 bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300'
                      : 'border-slate-200 dark:border-slate-700 hover:border-orange-400'
                  }`}
                >
                  {ASPECT_DIMS[fmt].label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-500 mb-1">Voz Neural HD (Narração)</label>
              <select
                value={neuralVoiceId}
                onChange={(e) => setNeuralVoiceId(e.target.value)}
                disabled={isExporting || !voiceEnabled}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-bold disabled:opacity-50"
              >
                {NEURAL_VOICE_PRESETS.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-500 mb-1">Chamada para Ação (CTA Final)</label>
              <input
                type="text"
                value={ctaText}
                onChange={(e) => setCtaText(e.target.value)}
                disabled={isExporting}
                placeholder="Ex: Disponível agora na HOT-M • Acesso Imediato"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={voiceEnabled}
                onChange={(e) => setVoiceEnabled(e.target.checked)}
                disabled={isExporting}
              />
              <Volume2 className="w-3.5 h-3.5 text-orange-600" /> Narração Neural Automática
            </label>
            <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={musicEnabled}
                onChange={(e) => setMusicEnabled(e.target.checked)}
                disabled={isExporting}
              />
              🎵 Trilha Sonora Suave
            </label>
            <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={subtitlesEnabled}
                onChange={(e) => setSubtitlesEnabled(e.target.checked)}
                disabled={isExporting}
              />
              💬 Legendas Automáticas
            </label>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              disabled={isExporting}
              onClick={() => void handleExportAutoVideo()}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-orange-600 to-rose-600 hover:from-orange-500 hover:to-rose-500 text-white text-xs font-black shadow-md transition disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              {isExporting
                ? `A gerar vídeo (${exportPercent}%)...`
                : `🎬 Gerar & Baixar Vídeo Automático (${aspect})`}
            </button>

            {lastVideoBlobUrl && (
              <a
                href={lastVideoBlobUrl}
                download={`ebook_trailer_${aspect.replace(':', 'x')}.webm`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 font-bold hover:border-orange-500 transition"
              >
                <Download className="w-3.5 h-3.5" /> Baixar Novamente
              </a>
            )}

            {productId && lastVideoBlob && (
              <button
                type="button"
                disabled={isPublishingCover}
                onClick={() => void handlePublishAsHotplaceCover()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black transition disabled:opacity-50"
              >
                {isPublishingCover ? '⏳ A publicar...' : '🔥 Usar como Vídeo Capa no Hotplace'}
              </button>
            )}
          </div>

          {exportStatus && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold text-slate-700 dark:text-slate-300">{exportStatus}</p>
              {isExporting && (
                <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-orange-500 to-rose-500 transition-all duration-300"
                    style={{ width: `${exportPercent}%` }}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
