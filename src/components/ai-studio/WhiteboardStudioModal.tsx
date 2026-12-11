'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import type {
  WhiteboardStoryboard,
  WhiteboardScene,
  WhiteboardIllustration,
} from '@/modules/ai-studio/whiteboard-service';

interface WhiteboardStudioModalProps {
  storyboard: WhiteboardStoryboard;
  onClose: () => void;
  onVideoLinked: (videoUrl: string) => void;
}

const WIDTH = 1280;
const HEIGHT = 720;

function drawHandIllustration(
  ctx: CanvasRenderingContext2D,
  type: WhiteboardIllustration,
  cx: number,
  cy: number,
  progress: number
): { penX: number; penY: number } {
  ctx.save();
  ctx.strokeStyle = '#ea580c';
  ctx.fillStyle = 'rgba(234, 88, 12, 0.08)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Outer hand-drawn circle frame
  const arcEnd = -Math.PI / 2 + Math.PI * 2 * Math.min(1, progress * 1.4);
  ctx.beginPath();
  ctx.arc(cx, cy, 115, -Math.PI / 2, arcEnd);
  ctx.stroke();
  if (progress >= 0.7) {
    ctx.beginPath();
    ctx.arc(cx, cy, 115, 0, Math.PI * 2);
    ctx.fill();
  }

  let penX = cx + Math.cos(arcEnd) * 115;
  let penY = cy + Math.sin(arcEnd) * 115;

  if (progress > 0.45) {
    const innerP = Math.min(1, (progress - 0.45) / 0.55);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 6;

    if (type === 'chart') {
      const bars = [45, 78, 115];
      bars.forEach((h, i) => {
        const barP = Math.min(1, Math.max(0, innerP * 3 - i));
        const bx = cx - 60 + i * 45;
        const bh = h * barP;
        ctx.strokeRect(bx, cy + 55 - bh, 30, bh);
        penX = bx + 30;
        penY = cy + 55 - bh;
      });
    } else if (type === 'check') {
      ctx.strokeStyle = '#16a34a';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(cx - 50, cy + 5);
      if (innerP < 0.4) {
        const t = innerP / 0.4;
        penX = cx - 50 + 35 * t;
        penY = cy + 5 + 35 * t;
        ctx.lineTo(penX, penY);
      } else {
        ctx.lineTo(cx - 15, cy + 40);
        const t = (innerP - 0.4) / 0.6;
        penX = cx - 15 + 75 * t;
        penY = cy + 40 - 80 * t;
        ctx.lineTo(penX, penY);
      }
      ctx.stroke();
    } else if (type === 'target') {
      [75, 45, 16].forEach((r, i) => {
        const ringP = Math.min(1, Math.max(0, innerP * 3 - i));
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2 * ringP);
        ctx.stroke();
        penX = cx + Math.cos(Math.PI * 2 * ringP) * r;
        penY = cy + Math.sin(Math.PI * 2 * ringP) * r;
      });
    } else if (type === 'money') {
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 64px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.globalAlpha = innerP;
      ctx.fillText('Kz', cx, cy + 4);
      penX = cx + 45;
      penY = cy + 12;
    } else {
      const iconMap: Record<WhiteboardIllustration, string> = {
        rocket: '🚀',
        money: '💰',
        chart: '📈',
        brain: '🧠',
        target: '🎯',
        shield: '🛡️',
        check: '✅',
        globe: '🌍',
      };
      ctx.font = '86px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.globalAlpha = innerP;
      ctx.fillText(iconMap[type], cx, cy + 6);
      penX = cx + 40 * innerP;
      penY = cy + 25;
    }
  }

  ctx.restore();
  return { penX, penY };
}

function drawMarkerPen(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.65);

  // Pen tip
  ctx.fillStyle = '#ea580c';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(14, -7);
  ctx.lineTo(14, 7);
  ctx.closePath();
  ctx.fill();

  // Pen body
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(14, -9, 95, 18);
  ctx.fillStyle = '#f97316';
  ctx.fillRect(92, -9, 18, 18);
  ctx.restore();
}

function renderSceneFrame(
  ctx: CanvasRenderingContext2D,
  scene: WhiteboardScene,
  sceneProgress: number,
  totalScenes: number,
  presenterName: string
) {
  // 1. Whiteboard paper background + subtle dot grid
  ctx.fillStyle = '#fdfdfb';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.fillStyle = '#e2e8f0';
  for (let gx = 40; gx < WIDTH; gx += 40) {
    for (let gy = 40; gy < HEIGHT; gy += 40) {
      ctx.fillRect(gx, gy, 2, 2);
    }
  }

  // Top accent bar
  ctx.fillStyle = '#ea580c';
  ctx.fillRect(0, 0, WIDTH * ((scene.sceneNumber - 1 + sceneProgress) / totalScenes), 10);

  // Scene Badge
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 20px "Segoe UI", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`CENA ${scene.sceneNumber} / ${totalScenes}  •  HOT-M WHITEBOARD STUDIO`, 64, 62);

  // 2. Animated Title (0% -> 25%)
  const titleP = Math.min(1, sceneProgress / 0.25);
  const visibleTitle = scene.title.slice(0, Math.ceil(scene.title.length * titleP));
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 44px "Segoe UI", sans-serif';
  ctx.fillText(visibleTitle, 64, 132);

  // Hand-drawn orange underline
  const underlineWidth = Math.min(760, ctx.measureText(visibleTitle).width + 20);
  ctx.strokeStyle = '#ea580c';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(64, 150);
  ctx.lineTo(64 + underlineWidth * titleP, 150);
  ctx.stroke();

  let penX = 64 + underlineWidth * titleP;
  let penY = 150;

  // 3. Animated Illustration on the Right (15% -> 55%)
  if (sceneProgress > 0.15) {
    const illP = Math.min(1, (sceneProgress - 0.15) / 0.4);
    const penPos = drawHandIllustration(ctx, scene.illustration, 1020, 360, illP);
    if (sceneProgress <= 0.55) {
      penX = penPos.penX;
      penY = penPos.penY;
    }
  }

  // 4. Bullet Points drawn progressively (30% -> 88%)
  const bullets = scene.bullets.slice(0, 4);
  bullets.forEach((bullet, idx) => {
    const startP = 0.3 + idx * 0.14;
    if (sceneProgress < startP) return;
    const itemP = Math.min(1, (sceneProgress - startP) / 0.14);
    const by = 240 + idx * 96;

    // Checkmark circle
    ctx.strokeStyle = '#16a34a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(84, by - 8, 16, 0, Math.PI * 2 * Math.min(1, itemP * 2));
    ctx.stroke();

    ctx.fillStyle = '#16a34a';
    ctx.font = 'bold 20px "Segoe UI", sans-serif';
    ctx.fillText('✓', 77, by - 1);

    // Progressive text
    const visibleText = bullet.slice(0, Math.ceil(bullet.length * itemP));
    ctx.fillStyle = '#1e293b';
    ctx.font = '600 28px "Segoe UI", sans-serif';
    ctx.fillText(visibleText, 120, by);

    if (itemP < 1) {
      penX = 120 + ctx.measureText(visibleText).width + 6;
      penY = by - 6;
    }
  });

  // 5. Subtitle / Narration Caption Bar at bottom
  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.fillRect(0, HEIGHT - 92, WIDTH, 92);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '500 21px "Segoe UI", sans-serif';
  const caption =
    scene.narration.length > 105 ? `${scene.narration.slice(0, 102)}...` : scene.narration;
  ctx.fillText(`🎙️ ${presenterName}: "${caption}"`, 48, HEIGHT - 38);

  // 6. Draw animated marker pen while drawing
  if (sceneProgress < 0.92) {
    drawMarkerPen(ctx, penX, penY);
  }
}

export default function WhiteboardStudioModal({
  storyboard,
  onClose,
  onVideoLinked,
}: WhiteboardStudioModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animFrameRef = useRef<number | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [enableVoice, setEnableVoice] = useState(true);
  const [currentSceneIdx, setCurrentSceneIdx] = useState(0);
  const [recordedBlobUrl, setRecordedBlobUrl] = useState<string | null>(null);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const stopPlayback = useCallback(() => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsPlaying(false);
  }, []);

  // Draw initial static preview of scene 1
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const firstScene = storyboard.scenes[0];
    if (ctx && firstScene) {
      renderSceneFrame(ctx, firstScene, 0.95, storyboard.scenes.length, storyboard.presenterName);
    }
    return () => {
      stopPlayback();
    };
  }, [storyboard, stopPlayback]);

  const speakText = useCallback(
    (text: string) => {
      if (!enableVoice || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'pt-PT';
      utterance.rate = 1.02;
      window.speechSynthesis.speak(utterance);
    },
    [enableVoice]
  );

  const runAnimation = useCallback(
    (recordMode: boolean) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx || storyboard.scenes.length === 0) return;

      stopPlayback();
      setStatusMessage(
        recordMode
          ? '🎥 Gravando vídeo Whiteboard HD (1280×720)... Aguarde concluir todas as cenas.'
          : '▶️ Reproduzindo animação Whiteboard ao vivo...'
      );
      setIsPlaying(true);
      setIsRecording(recordMode);

      let mediaRecorder: MediaRecorder | null = null;
      const chunks: BlobPart[] = [];

      if (recordMode && typeof MediaRecorder !== 'undefined') {
        const stream = canvas.captureStream(30);
        const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
          ? 'video/webm;codecs=vp9'
          : 'video/webm';
        mediaRecorder = new MediaRecorder(stream, { mimeType });
        mediaRecorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) chunks.push(e.data);
        };
        mediaRecorder.onstop = () => {
          const blob = new Blob(chunks, { type: 'video/webm' });
          const url = URL.createObjectURL(blob);
          setRecordedBlob(blob);
          setRecordedBlobUrl(url);
          setIsRecording(false);
          setStatusMessage(
            '✅ Vídeo Whiteboard HD gravado com sucesso! Baixe no computador ou envie direto para a aula.'
          );
        };
        mediaRecorder.start(250);
      }

      let sceneIndex = 0;
      let sceneStart = performance.now();
      setCurrentSceneIdx(0);
      speakText(storyboard.scenes[0]!.narration);

      const tick = (now: number) => {
        const scene = storyboard.scenes[sceneIndex];
        if (!scene) {
          setIsPlaying(false);
          if (mediaRecorder && mediaRecorder.state !== 'inactive') {
            mediaRecorder.stop();
          }
          return;
        }

        const durationMs = scene.durationSeconds * 1000;
        const progress = Math.min(1, (now - sceneStart) / durationMs);

        renderSceneFrame(ctx, scene, progress, storyboard.scenes.length, storyboard.presenterName);

        if (progress >= 1) {
          sceneIndex++;
          if (sceneIndex < storyboard.scenes.length) {
            sceneStart = now;
            setCurrentSceneIdx(sceneIndex);
            speakText(storyboard.scenes[sceneIndex]!.narration);
            animFrameRef.current = requestAnimationFrame(tick);
          } else {
            setIsPlaying(false);
            if (mediaRecorder && mediaRecorder.state !== 'inactive') {
              mediaRecorder.stop();
            } else {
              setStatusMessage('✅ Pré-visualização concluída!');
            }
          }
        } else {
          animFrameRef.current = requestAnimationFrame(tick);
        }
      };

      animFrameRef.current = requestAnimationFrame(tick);
    },
    [storyboard, speakText, stopPlayback]
  );

  async function handleUploadAndLink() {
    if (!recordedBlob) return;
    setIsUploading(true);
    setStatusMessage('☁️ Enviando vídeo Whiteboard para o servidor HOT-M...');

    try {
      const safeName = storyboard.lessonTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 40);
      const file = new File([recordedBlob], `whiteboard-${safeName || 'aula'}.webm`, {
        type: 'video/webm',
      });

      const formData = new FormData();
      formData.append('file', file);
      formData.append('bucket', 'course_videos');

      const res = await fetch('/api/v1/storage/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();

      if (!res.ok || !data.publicUrl) {
        throw new Error(data.error || 'Falha ao enviar vídeo para o Storage.');
      }

      onVideoLinked(data.publicUrl);
      setStatusMessage('✅ Vídeo enviado e vinculado automaticamente à aula!');
    } catch (err: unknown) {
      setStatusMessage(
        `⚠️ ${err instanceof Error ? err.message : 'Erro no upload.'} Você ainda pode clicar em "Baixar Vídeo (.webm)".`
      );
    } finally {
      setIsUploading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 max-w-5xl w-full p-5 sm:p-6 space-y-5 shadow-2xl my-auto">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <span className="text-[11px] font-black uppercase tracking-wider text-orange-600">
              ✏️ Gerador Automático de Whiteboard Animation (Grátis • HD 720p)
            </span>
            <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
              {storyboard.lessonTitle}
            </h2>
            <p className="text-xs text-slate-500">
              {storyboard.scenes.length} cenas desenhadas ({storyboard.totalDurationSeconds}s) &bull; Motor:{' '}
              {storyboard.generatedBy === 'GROQ_AI' ? 'Groq IA' : 'HOT-M Studio'}
            </p>
          </div>
          <button
            onClick={() => {
              stopPlayback();
              onClose();
            }}
            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            ✕ Fechar
          </button>
        </div>

        {/* Canvas HD 16:9 */}
        <div className="rounded-xl overflow-hidden border-2 border-slate-300 dark:border-slate-700 bg-white shadow-inner aspect-video">
          <canvas
            ref={canvasRef}
            width={WIDTH}
            height={HEIGHT}
            className="w-full h-full block"
          />
        </div>

        {/* Barra de Controles */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isRecording}
              onClick={() => (isPlaying ? stopPlayback() : runAnimation(false))}
              className="px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white text-xs font-bold transition disabled:opacity-50"
            >
              {isPlaying && !isRecording ? '⏹️ Parar Prévia' : '▶️ Pré-visualizar Animação'}
            </button>

            <button
              type="button"
              disabled={isRecording}
              onClick={() => runAnimation(true)}
              className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold shadow-md transition disabled:opacity-50"
            >
              {isRecording ? `🔴 Gravando Cena ${currentSceneIdx + 1}/${storyboard.scenes.length}...` : '🎥 Gravar Vídeo HD (.webm)'}
            </button>

            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 ml-2 cursor-pointer">
              <input
                type="checkbox"
                checked={enableVoice}
                onChange={(e) => setEnableVoice(e.target.checked)}
              />
              <span>🔊 Narração PT</span>
            </label>
          </div>

          {recordedBlobUrl && (
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={recordedBlobUrl}
                download={`whiteboard-${storyboard.lessonTitle.slice(0, 25).replace(/\s+/g, '-')}.webm`}
                className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                📥 Baixar (.webm)
              </a>
              <button
                type="button"
                disabled={isUploading}
                onClick={handleUploadAndLink}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md transition disabled:opacity-50"
              >
                {isUploading ? 'Enviando...' : '☁️ Enviar e Vincular na Aula'}
              </button>
            </div>
          )}
        </div>

        {statusMessage && (
          <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200">
            {statusMessage}
          </div>
        )}
      </div>
    </div>
  );
}
