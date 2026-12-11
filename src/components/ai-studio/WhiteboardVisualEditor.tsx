'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  AspectRatio,
  CartoonCharacter,
  CharacterExpression,
  SceneTransition,
  VisualStyle,
  WhiteboardIllustration,
  WhiteboardScene,
  WhiteboardService,
} from '@/modules/ai-studio/whiteboard-service';
import { getCanvasDimensions, renderWhiteboardProFrame } from './whiteboard-renderer';

export interface EditorProjectState {
  id?: string;
  title: string;
  visualStyle: VisualStyle;
  aspectRatio: AspectRatio;
  language: string;
  presenterName: string;
  scenes: WhiteboardScene[];
}

interface WhiteboardVisualEditorProps {
  initialProject: EditorProjectState;
  onClose?: () => void;
  onVideoLinked?: (videoUrl: string) => void;
  onSavedProject?: (projectId: string, updated: EditorProjectState) => void;
}

export default function WhiteboardVisualEditor({
  initialProject,
  onClose,
  onVideoLinked,
  onSavedProject,
}: WhiteboardVisualEditorProps) {
  const [project, setProject] = useState<EditorProjectState>(initialProject);
  const [historyPast, setHistoryPast] = useState<WhiteboardScene[][]>([]);
  const [historyFuture, setHistoryFuture] = useState<WhiteboardScene[][]>([]);
  const [selectedIdx, setSelectedIdx] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animFrameRef = useRef<number | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [enableVoice, setEnableVoice] = useState(true);
  const [saveState, setSaveState] = useState<'SAVED' | 'SAVING' | 'UNSAVED'>('SAVED');
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const currentScene = project.scenes[selectedIdx] || project.scenes[0];
  const dims = getCanvasDimensions(project.aspectRatio);
  const totalSeconds = project.scenes.reduce((acc, s) => acc + Math.max(2, s.durationSeconds), 0);

  // Push scenes change with Undo/Redo history
  const commitScenes = useCallback((nextScenes: WhiteboardScene[]) => {
    setProject((prev) => {
      setHistoryPast((past) => [...past.slice(-20), prev.scenes]);
      setHistoryFuture([]);
      setSaveState('UNSAVED');
      return {
        ...prev,
        scenes: nextScenes.map((s, idx) => ({ ...s, sceneNumber: idx + 1 })),
      };
    });
  }, []);

  const handleUndo = () => {
    if (historyPast.length === 0) return;
    const previous = historyPast[historyPast.length - 1]!;
    setHistoryPast((p) => p.slice(0, -1));
    setHistoryFuture((f) => [project.scenes, ...f]);
    setProject((prev) => ({ ...prev, scenes: previous }));
    setSaveState('UNSAVED');
  };

  const handleRedo = () => {
    if (historyFuture.length === 0) return;
    const next = historyFuture[0]!;
    setHistoryFuture((f) => f.slice(1));
    setHistoryPast((p) => [...p, project.scenes]);
    setProject((prev) => ({ ...prev, scenes: next }));
    setSaveState('UNSAVED');
  };

  // Debounced Autosave to Supabase if project.id exists
  useEffect(() => {
    if (!project.id || saveState !== 'UNSAVED') return;
    const timer = setTimeout(async () => {
      setSaveState('SAVING');
      try {
        const res = await fetch(`/api/v1/ai-studio/projects/${project.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: project.title,
            visualStyle: project.visualStyle,
            aspectRatio: project.aspectRatio,
            scenes: project.scenes,
          }),
        });
        if (res.ok) {
          setSaveState('SAVED');
          onSavedProject?.(project.id!, project);
        } else {
          setSaveState('UNSAVED');
        }
      } catch {
        setSaveState('UNSAVED');
      }
    }, 1200);

    return () => clearTimeout(timer);
  }, [project, saveState, onSavedProject]);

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

  // Re-render live preview whenever selected scene or style changes
  useEffect(() => {
    if (isPlaying || isRecording) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (ctx && currentScene) {
      renderWhiteboardProFrame({
        ctx,
        scene: currentScene,
        sceneProgress: 0.95,
        totalScenes: project.scenes.length,
        globalStyle: project.visualStyle,
        aspectRatio: project.aspectRatio,
        presenterName: project.presenterName,
      });
    }
  }, [currentScene, project.scenes.length, project.visualStyle, project.aspectRatio, project.presenterName, isPlaying, isRecording]);

  useEffect(() => {
    return () => stopPlayback();
  }, [stopPlayback]);

  const updateCurrentScene = (patch: Partial<WhiteboardScene>) => {
    const updated = project.scenes.map((s, idx) => (idx === selectedIdx ? { ...s, ...patch } : s));
    commitScenes(updated);
  };

  const handleAddScene = () => {
    const newScene: WhiteboardScene = {
      id: `scene_${Date.now()}`,
      sceneNumber: project.scenes.length + 1,
      title: `Nova Cena ${project.scenes.length + 1}`,
      narration: 'Explique aqui o próximo passo prático desta aula.',
      subtitleText: 'Explique aqui o próximo passo prático desta aula.',
      bullets: ['Primeiro ponto-chave', 'Segundo ponto-chave', 'Ação prática imediata'],
      illustration: 'rocket',
      character: currentScene?.character || 'professor',
      expression: 'explaining',
      accentColor: currentScene?.accentColor || '#ea580c',
      transition: 'fade',
      durationSeconds: 7,
    };
    commitScenes([...project.scenes, newScene]);
    setSelectedIdx(project.scenes.length);
  };

  const handleDuplicateScene = (idx: number) => {
    const target = project.scenes[idx];
    if (!target) return;
    const clone: WhiteboardScene = {
      ...target,
      id: `scene_${Date.now()}`,
      title: `${target.title} (Cópia)`,
    };
    const next = [...project.scenes];
    next.splice(idx + 1, 0, clone);
    commitScenes(next);
    setSelectedIdx(idx + 1);
  };

  const handleDeleteScene = (idx: number) => {
    if (project.scenes.length <= 1) return;
    const next = project.scenes.filter((_, i) => i !== idx);
    commitScenes(next);
    setSelectedIdx(Math.max(0, idx - 1));
  };

  const handleMoveScene = (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= project.scenes.length) return;
    const next = [...project.scenes];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved!);
    commitScenes(next);
    setSelectedIdx(targetIdx);
  };

  const speakNarration = useCallback(
    (text: string) => {
      if (!enableVoice || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = project.language === 'en' ? 'en-US' : project.language === 'fr' ? 'fr-FR' : project.language === 'es' ? 'es-ES' : 'pt-PT';
      window.speechSynthesis.speak(u);
    },
    [enableVoice, project.language]
  );

  const playSequence = useCallback(
    (startIndex: number, singleOnly: boolean, recordMode: boolean) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx || project.scenes.length === 0) return;

      stopPlayback();
      setIsPlaying(true);
      setIsRecording(recordMode);
      setStatusMsg(
        recordMode
          ? `🎥 Gravando vídeo ${project.aspectRatio} (${dims.width}×${dims.height})... Aguarde concluir todas as cenas.`
          : '▶️ Reproduzindo animação ao vivo...'
      );

      let recorder: MediaRecorder | null = null;
      const chunks: BlobPart[] = [];

      if (recordMode && typeof MediaRecorder !== 'undefined') {
        const stream = canvas.captureStream(30);
        const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
          ? 'video/webm;codecs=vp9'
          : 'video/webm';
        recorder = new MediaRecorder(stream, { mimeType });
        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) chunks.push(e.data);
        };
        recorder.onstop = () => {
          const blob = new Blob(chunks, { type: 'video/webm' });
          setRecordedBlob(blob);
          setRecordedUrl(URL.createObjectURL(blob));
          setIsRecording(false);
          setStatusMsg('✅ Vídeo gravado com sucesso! Pode baixar ou enviar diretamente para a aula.');
        };
        recorder.start(250);
      }

      let idx = startIndex;
      const endIndex = singleOnly ? startIndex : project.scenes.length - 1;
      let startTime = performance.now();
      setSelectedIdx(idx);
      speakNarration(project.scenes[idx]!.narration);

      const tick = (now: number) => {
        const sc = project.scenes[idx];
        if (!sc) {
          setIsPlaying(false);
          if (recorder && recorder.state !== 'inactive') recorder.stop();
          return;
        }
        const durMs = Math.max(2, sc.durationSeconds) * 1000;
        const p = Math.min(1, (now - startTime) / durMs);

        renderWhiteboardProFrame({
          ctx,
          scene: sc,
          sceneProgress: p,
          totalScenes: project.scenes.length,
          globalStyle: project.visualStyle,
          aspectRatio: project.aspectRatio,
          presenterName: project.presenterName,
        });

        if (p >= 1) {
          if (idx < endIndex) {
            idx++;
            startTime = now;
            setSelectedIdx(idx);
            speakNarration(project.scenes[idx]!.narration);
            animFrameRef.current = requestAnimationFrame(tick);
          } else {
            setIsPlaying(false);
            if (recorder && recorder.state !== 'inactive') {
              recorder.stop();
            } else {
              setStatusMsg('✅ Pré-visualização concluída!');
            }
          }
        } else {
          animFrameRef.current = requestAnimationFrame(tick);
        }
      };

      animFrameRef.current = requestAnimationFrame(tick);
    },
    [project, dims.width, dims.height, speakNarration, stopPlayback]
  );

  const handleExportSrt = () => {
    const srt = WhiteboardService.generateSrtSubtitles(project.scenes);
    const blob = new Blob([srt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.title.slice(0, 30).replace(/\s+/g, '-').toLowerCase()}-legendas.srt`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg('✅ Arquivo de legendas .SRT exportado com sucesso!');
  };

  const handleUploadVideo = async () => {
    if (!recordedBlob) return;
    setIsUploading(true);
    setStatusMsg('☁️ Enviando vídeo para o armazenamento HOT-M...');
    try {
      const safe = project.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 36);
      const file = new File([recordedBlob], `hotm-whiteboard-${safe || 'video'}.webm`, {
        type: 'video/webm',
      });
      const formData = new FormData();
      formData.append('file', file);
      formData.append('bucket', 'course_videos');

      const res = await fetch('/api/v1/storage/upload', { method: 'POST', body: formData });
      const data = await res.json();
      if (!res.ok || !data.publicUrl) throw new Error(data.error || 'Falha no upload');

      if (project.id) {
        await fetch(`/api/v1/ai-studio/projects/${project.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lastVideoUrl: data.publicUrl }),
        }).catch(() => {});
      }

      onVideoLinked?.(data.publicUrl);
      setStatusMsg('✅ Vídeo enviado e vinculado com sucesso!');
    } catch (err: unknown) {
      setStatusMsg(`⚠️ ${err instanceof Error ? err.message : 'Erro no upload.'}`);
    } finally {
      setIsUploading(false);
    }
  };

  if (!currentScene) return null;

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 shadow-2xl overflow-hidden flex flex-col">
      {/* TOP BAR */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <input
            type="text"
            value={project.title}
            onChange={(e) => {
              setProject((p) => ({ ...p, title: e.target.value }));
              setSaveState('UNSAVED');
            }}
            className="font-black text-sm sm:text-base bg-transparent border-b border-transparent focus:border-orange-500 focus:outline-none text-slate-900 dark:text-white"
          />
          {project.id && (
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                saveState === 'SAVED'
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400'
                  : saveState === 'SAVING'
                  ? 'bg-amber-100 text-amber-700'
                  : 'bg-slate-200 text-slate-600'
              }`}
            >
              {saveState === 'SAVED' ? '✓ Guardado' : saveState === 'SAVING' ? '⏳ Guardando...' : '• Alterado'}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={historyPast.length === 0}
            onClick={handleUndo}
            title="Desfazer"
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold disabled:opacity-35"
          >
            ↩ Undo
          </button>
          <button
            type="button"
            disabled={historyFuture.length === 0}
            onClick={handleRedo}
            title="Refazer"
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold disabled:opacity-35"
          >
            ↪ Redo
          </button>

          <select
            value={project.visualStyle}
            onChange={(e) => {
              setProject((p) => ({ ...p, visualStyle: e.target.value as VisualStyle }));
              setSaveState('UNSAVED');
            }}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-bold"
          >
            <option value="COLORFUL_PREMIUM">🎨 Colorful Premium</option>
            <option value="CLASSIC_WHITEBOARD">✏️ Classic Whiteboard</option>
            <option value="CARTOON_ANIMATION">🎭 Cartoon Animation</option>
            <option value="HYBRID_WHITEBOARD">⚡ Hybrid Whiteboard</option>
          </select>

          <select
            value={project.aspectRatio}
            onChange={(e) => {
              setProject((p) => ({ ...p, aspectRatio: e.target.value as AspectRatio }));
              setSaveState('UNSAVED');
            }}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-bold"
          >
            <option value="16:9">16:9 (YouTube/LMS)</option>
            <option value="9:16">9:16 (Reels/TikTok)</option>
            <option value="1:1">1:1 (Instagram)</option>
          </select>

          <button
            type="button"
            onClick={handleExportSrt}
            className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-xs font-bold hover:bg-slate-300 dark:hover:bg-slate-700"
          >
            💬 .SRT
          </button>

          {onClose && (
            <button
              type="button"
              onClick={() => {
                stopPlayback();
                onClose();
              }}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold"
            >
              ✕ Fechar
            </button>
          )}
        </div>
      </div>

      {/* MAIN 3-COLUMN WORKSPACE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[520px]">
        {/* LEFT PANEL: SCENES */}
        <div className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 p-3 space-y-3 bg-slate-50/50 dark:bg-slate-900/40 overflow-y-auto max-h-[580px]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black uppercase text-slate-500">
              Cenas ({project.scenes.length})
            </span>
            <button
              type="button"
              onClick={handleAddScene}
              className="px-2.5 py-1 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-bold"
            >
              + Nova Cena
            </button>
          </div>

          <div className="space-y-2">
            {project.scenes.map((sc, idx) => (
              <div
                key={sc.id}
                onClick={() => setSelectedIdx(idx)}
                className={`cursor-pointer p-3 rounded-xl border transition space-y-1.5 ${
                  idx === selectedIdx
                    ? 'border-orange-500 bg-orange-50/50 dark:bg-orange-950/30 ring-1 ring-orange-500/40'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-black text-orange-600">Cena {idx + 1}</span>
                  <span className="text-slate-400 font-mono">{sc.durationSeconds}s</span>
                </div>
                <p className="text-xs font-bold line-clamp-1 text-slate-900 dark:text-white">{sc.title}</p>
                <div className="flex items-center gap-1 pt-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleMoveScene(idx, -1);
                    }}
                    className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px]"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleMoveScene(idx, 1);
                    }}
                    className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px]"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDuplicateScene(idx);
                    }}
                    className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px]"
                  >
                    📋
                  </button>
                  {project.scenes.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteScene(idx);
                      }}
                      className="px-1.5 py-0.5 rounded text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 text-[10px] ml-auto"
                    >
                      🗑️
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* CENTER PANEL: LIVE CANVAS + PLAYBACK / RECORDING */}
        <div className="lg:col-span-6 p-4 flex flex-col items-center justify-between gap-4 bg-slate-100/70 dark:bg-slate-950">
          <div className="w-full flex items-center justify-center flex-1">
            <canvas
              ref={canvasRef}
              width={dims.width}
              height={dims.height}
              className="rounded-xl border-2 border-slate-300 dark:border-slate-700 shadow-lg bg-white max-h-[390px] w-auto max-w-full"
            />
          </div>

          <div className="w-full flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isRecording}
                onClick={() => (isPlaying ? stopPlayback() : playSequence(selectedIdx, true, false))}
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold"
              >
                {isPlaying && !isRecording ? '⏹️ Parar' : '▶️ Cena Atual'}
              </button>
              <button
                type="button"
                disabled={isRecording}
                onClick={() => playSequence(0, false, false)}
                className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold"
              >
                ⏩ Reproduzir Tudo
              </button>
              <button
                type="button"
                disabled={isRecording}
                onClick={() => playSequence(0, false, true)}
                className="px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold shadow"
              >
                {isRecording ? '🔴 Gravando...' : '🎥 Gravar Vídeo HD'}
              </button>
              <label className="flex items-center gap-1 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableVoice}
                  onChange={(e) => setEnableVoice(e.target.checked)}
                />
                <span>🔊 Voz</span>
              </label>
            </div>

            {recordedUrl && (
              <div className="flex items-center gap-2">
                <a
                  href={recordedUrl}
                  download={`whiteboard-${project.title.slice(0, 20).replace(/\s+/g, '-')}.webm`}
                  className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold"
                >
                  📥 Baixar (.webm)
                </a>
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={handleUploadVideo}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                >
                  {isUploading ? 'Enviando...' : '☁️ Vincular à Aula'}
                </button>
              </div>
            )}
          </div>

          {statusMsg && (
            <div className="w-full p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200">
              {statusMsg}
            </div>
          )}
        </div>

        {/* RIGHT PANEL: SCENE PROPERTIES */}
        <div className="lg:col-span-3 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 p-4 space-y-3 overflow-y-auto max-h-[580px] text-xs">
          <span className="font-black uppercase text-slate-500 block">
            Propriedades • Cena {selectedIdx + 1}
          </span>

          <div>
            <label className="block font-bold text-slate-500 mb-1">Título da Cena</label>
            <input
              type="text"
              value={currentScene.title}
              onChange={(e) => updateCurrentScene({ title: e.target.value })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-1.5"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-500 mb-1">Narração / Legenda</label>
            <textarea
              rows={3}
              value={currentScene.narration}
              onChange={(e) =>
                updateCurrentScene({ narration: e.target.value, subtitleText: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-1.5"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-500 mb-1">Tópicos no Quadro (1 por linha)</label>
            <textarea
              rows={3}
              value={currentScene.bullets.join('\n')}
              onChange={(e) =>
                updateCurrentScene({
                  bullets: e.target.value.split('\n').filter((l) => l.trim().length > 0),
                })
              }
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-1.5"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-bold text-slate-500 mb-1">Personagem</label>
              <select
                value={currentScene.character}
                onChange={(e) => updateCurrentScene({ character: e.target.value as CartoonCharacter })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
              >
                <option value="professor">👔 Prof. Mateus</option>
                <option value="empresaria">💼 Dra. Beatriz</option>
                <option value="estudante">🎓 João (Aluno)</option>
                <option value="tecnico">💻 Eng. Wilson</option>
                <option value="medica">🩺 Dra. Ana</option>
                <option value="none">Sem personagem</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-500 mb-1">Expressão</label>
              <select
                value={currentScene.expression}
                onChange={(e) => updateCurrentScene({ expression: e.target.value as CharacterExpression })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
              >
                <option value="explaining">Falando</option>
                <option value="happy">Sorrindo</option>
                <option value="excited">Entusiasmado</option>
                <option value="thinking">Pensando</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-bold text-slate-500 mb-1">Ilustração</label>
              <select
                value={currentScene.illustration}
                onChange={(e) => updateCurrentScene({ illustration: e.target.value as WhiteboardIllustration })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
              >
                <option value="rocket">🚀 Foguete</option>
                <option value="money">💰 Kwanzas (Kz)</option>
                <option value="chart">📈 Gráfico</option>
                <option value="brain">🧠 Cérebro / IA</option>
                <option value="target">🎯 Alvo</option>
                <option value="shield">🛡️ Escudo</option>
                <option value="check">✅ Check</option>
                <option value="globe">🌍 Globo</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-500 mb-1">Transição</label>
              <select
                value={currentScene.transition}
                onChange={(e) => updateCurrentScene({ transition: e.target.value as SceneTransition })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
              >
                <option value="fade">Fade Suave</option>
                <option value="slide">Deslizar</option>
                <option value="zoom">Zoom</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-bold text-slate-500 mb-1">Duração (seg)</label>
              <input
                type="number"
                min={3}
                max={20}
                value={currentScene.durationSeconds}
                onChange={(e) => updateCurrentScene({ durationSeconds: Number(e.target.value) || 7 })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-500 mb-1">Cor Destaque</label>
              <input
                type="color"
                value={currentScene.accentColor || '#ea580c'}
                onChange={(e) => updateCurrentScene({ accentColor: e.target.value })}
                className="w-full h-8 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent p-0.5"
              />
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM TIMELINE */}
      <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 space-y-2">
        <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
          <span>🎞️ TIMELINE DAS CENAS</span>
          <span>Duração Total: {totalSeconds}s ({project.scenes.length} cenas)</span>
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {project.scenes.map((sc, idx) => (
            <button
              key={sc.id}
              type="button"
              onClick={() => setSelectedIdx(idx)}
              style={{ flexGrow: Math.max(2, sc.durationSeconds) }}
              className={`min-w-[110px] px-3 py-2 rounded-lg text-left border transition ${
                idx === selectedIdx
                  ? 'bg-orange-600 text-white border-orange-500 shadow'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              <span className="text-[10px] font-black block">
                Cena {idx + 1} ({sc.durationSeconds}s)
              </span>
              <span className="text-[11px] line-clamp-1 opacity-90">{sc.title}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
