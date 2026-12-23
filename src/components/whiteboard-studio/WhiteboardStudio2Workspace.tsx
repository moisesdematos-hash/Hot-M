'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  FileText,
  FileUp,
  Clapperboard,
  Play,
  Pause,
  SkipBack,
  Plus,
  Copy,
  Trash2,
  GripVertical,
  Undo2,
  Redo2,
  Save,
  Sun,
  Moon,
  Layers,
  Shapes,
  Palette,
  Volume2,
  Camera,
  RefreshCw,
  Wand2,
  CheckCircle2,
  AlertCircle,
  Zap,
  ArrowLeft,
  Mic,
  Square,
  Upload,
  Download,
  Film,
  X,
} from 'lucide-react';
import type { WhiteboardProjectRecord } from '@/modules/ai-studio/whiteboard-project-service';
import {
  getExportPixelDimensions,
  WHITEBOARD_ASPECT_RATIO_OPTIONS,
  type BackgroundMusicTrack,
  type BoardSurface,
  type ExportResolution,
  type HandStyle,
  type SubtitleStyle,
  type VoiceLocale,
  type WhiteboardAspectRatio,
  type WhiteboardCreationMode,
  type WhiteboardElement,
  type WhiteboardProjectV2,
  type WhiteboardStyleId,
} from '@/modules/whiteboard-studio/types';
import { WHITEBOARD_STYLE_LIST } from '@/modules/whiteboard-studio/styles';
import {
  VECTOR_ASSET_LIST,
  VECTOR_NICHE_META,
  type VectorNiche,
} from '@/modules/whiteboard-studio/vector-library';
import { renderWhiteboardV2Frame } from '@/modules/whiteboard-studio/drawing-engine';
import {
  getAvailableBrowserVoices,
  getDefaultNeuralVoiceId,
  loadPreferredHotmVoiceId,
  MUSIC_TRACK_CATALOG,
  NEURAL_VOICE_PRESETS,
  savePreferredHotmVoiceId,
  syncProjectNarrationAndDrawing,
  VOICE_LOCALE_LABELS,
  WhiteboardLiveAudioEngine,
  type VoiceOption,
} from '@/modules/whiteboard-studio/audio-engine';
import {
  exportAllScenesAsPngZip,
  exportWhiteboardToMp4,
  type ExportProgress,
} from '@/modules/whiteboard-studio/video-exporter';
import {
  createBlankWhiteboardProjectV2,
  createHotplace8sCoverProject,
  isWhiteboardSceneV2Array,
  legacyScenesToWhiteboardV2,
  nextWhiteboardId,
  syncProjectTimeline,
} from '@/modules/whiteboard-studio/adapter';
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

interface WhiteboardStudio2WorkspaceProps {
  productId: string;
  productTitle: string;
  initialProject?: WhiteboardProjectV2 | null;
  initialPreset?: 'hotplace8s' | null;
  onClose?: () => void;
  onVideoLinked?: (videoUrl: string) => void;
}

export default function WhiteboardStudio2Workspace({
  productId,
  productTitle,
  initialProject = null,
  initialPreset = null,
  onClose,
  onVideoLinked,
}: WhiteboardStudio2WorkspaceProps) {
  const [studioDark, setStudioDark] = useState(false);
  const [savedProjects, setSavedProjects] = useState<WhiteboardProjectRecord[]>([]);
  const [savedProjectId, setSavedProjectId] = useState<string | null>(null);
  const [isLoadingProjects, setIsLoadingProjects] = useState(true);

  // Project + Undo/Redo stack
  const [project, setProject] = useState<WhiteboardProjectV2 | null>(() =>
    initialProject || (initialPreset === 'hotplace8s' ? createHotplace8sCoverProject(productTitle) : null)
  );
  const [past, setPast] = useState<WhiteboardProjectV2[]>([]);
  const [future, setFuture] = useState<WhiteboardProjectV2[]>([]);
  const [saveStatus, setSaveStatus] = useState<'SAVED' | 'SAVING' | 'UNSAVED'>('SAVED');

  // Creation Hub state (4 Modes)
  const [creationMode, setCreationMode] = useState<WhiteboardCreationMode>('IDEA');
  const [promptTitle, setPromptTitle] = useState(productTitle || '');
  const [promptTopic, setPromptTopic] = useState(productTitle || '');
  const [sourceText, setSourceText] = useState('');
  const [selectedStyleId, setSelectedStyleId] = useState<WhiteboardStyleId>('COLOR_ACCENTS');
  const [selectedAspectRatio, setSelectedAspectRatio] = useState<WhiteboardAspectRatio>('16:9');
  const [targetMinutes, setTargetMinutes] = useState(2);
  const [isGenerating, setIsGenerating] = useState(false);

  // Editor state
  const [leftTab, setLeftTab] = useState<'scenes' | 'elements' | 'styles' | 'audio'>('scenes');
  const [activeSceneIdx, setActiveSceneIdx] = useState(0);
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [dragSceneIdx, setDragSceneIdx] = useState<number | null>(null);

  // Playback & Live Audio Engine state (FASE 5)
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioEngineRef = useRef<WhiteboardLiveAudioEngine | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const dragElementRef = useRef<{ id: string; offsetX: number; offsetY: number } | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [sceneTimeSec, setSceneTimeSec] = useState(
    initialProject?.scenes[0]?.durationSeconds || 0
  );
  const [availableVoices, setAvailableVoices] = useState<VoiceOption[]>([]);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [neuralVoiceId, setNeuralVoiceId] = useState<string>(() => loadPreferredHotmVoiceId());
  const [ttsProgress, setTtsProgress] = useState<string | null>(null);
  const [isTestingVoice, setIsTestingVoice] = useState(false);

  async function handleTestNeuralVoice() {
    if (isTestingVoice) return;
    setIsTestingVoice(true);
    try {
      const preset = NEURAL_VOICE_PRESETS.find((v) => v.id === neuralVoiceId);
      const sampleText =
        preset?.group === 'ANGOLA'
          ? 'Olá! Bem-vindo à HOT-M, a plataforma líder de infoprodutos de Angola. Esta é a sua voz neural em alta qualidade.'
          : preset?.group === 'PORTUGAL'
          ? 'Olá! Bem-vindo à HOT-M. Esta é a sua narração em Português de Portugal com qualidade de estúdio.'
          : preset?.group === 'BRASIL'
          ? 'Olá! Bem-vindo à HOT-M. Esta é a sua narração em Português do Brasil com qualidade de estúdio.'
          : 'Welcome to HOT-M Studio HD Neural Voice.';

      const res = await fetch('/api/v1/ai-studio/whiteboard/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: sampleText,
          locale: preset?.locale || project?.audio.voiceLocale || 'pt-AO',
          neuralVoiceId,
          rate: project?.audio.voiceRate || 1.0,
          pitch: project?.audio.voicePitch || 1.0,
        }),
      });
      const data = await res.json();
      if (res.ok && data.audioDataUrl) {
        const audio = new Audio(data.audioDataUrl);
        await audio.play();
      }
    } catch {
      // Silencioso se o navegador bloquear autoplay
    } finally {
      setIsTestingVoice(false);
    }
  }

  // Export state (FASE 6)
  const exportAbortRef = useRef<AbortController | null>(null);
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(null);
  const [isExportingZip, setIsExportingZip] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [assetNicheFilter, setAssetNicheFilter] = useState<'ALL' | VectorNiche>('ALL');
  const [assetSearch, setAssetSearch] = useState('');

  const filteredVectorAssets = useMemo(() => {
    const q = assetSearch
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    return VECTOR_ASSET_LIST.filter((asset) => {
      if (assetNicheFilter !== 'ALL' && asset.niche !== assetNicheFilter) return false;
      if (!q) return true;
      const hay = `${asset.label} ${asset.key} ${(asset.keywords || []).join(' ')}`
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      return hay.includes(q);
    });
  }, [assetNicheFilter, assetSearch]);

  const activeScene = useMemo(() => {
    if (!project || project.scenes.length === 0) return null;
    return project.scenes[activeSceneIdx] || project.scenes[0] || null;
  }, [project, activeSceneIdx]);

  const selectedElement = useMemo(() => {
    if (!activeScene || !selectedElementId) return null;
    return activeScene.elements.find((e) => e.id === selectedElementId) || null;
  }, [activeScene, selectedElementId]);

  const mutateProject = useCallback(
    (updater: (prev: WhiteboardProjectV2) => WhiteboardProjectV2) => {
      setProject((prev) => {
        if (!prev) return prev;
        const next = updater(prev);
        if (next === prev) return prev;
        setPast((p) => [...p.slice(-30), prev]);
        setFuture([]);
        setSaveStatus('UNSAVED');
        return next;
      });
    },
    []
  );

  const undo = () => {
    if (past.length === 0 || !project) return;
    const prev = past[past.length - 1]!;
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [project, ...f.slice(0, 30)]);
    setProject(prev);
    setSaveStatus('UNSAVED');
  };

  const redo = () => {
    if (future.length === 0 || !project) return;
    const next = future[0]!;
    setFuture((f) => f.slice(1));
    setPast((p) => [...p.slice(-30), project]);
    setProject(next);
    setSaveStatus('UNSAVED');
  };

  const loadProjects = useCallback(async () => {
    setIsLoadingProjects(true);
    try {
      const res = await fetch(`/api/v1/ai-studio/projects?productId=${encodeURIComponent(productId)}`);
      const data = await res.json();
      if (res.ok) {
        const list = (data.projects || []) as WhiteboardProjectRecord[];
        setSavedProjects(list.filter((p) => p.mode !== 'EBOOK'));
      }
    } catch {
      // ignore
    } finally {
      setIsLoadingProjects(false);
    }
  }, [productId]);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  const saveProjectToSupabase = useCallback(
    async (proj: WhiteboardProjectV2, existingId: string | null) => {
      setSaveStatus('SAVING');
      try {
        const dbAspectRatio: '16:9' | '9:16' | '1:1' =
          proj.aspectRatio === '9:16' || proj.aspectRatio === '4:5'
            ? '9:16'
            : proj.aspectRatio === '1:1'
            ? '1:1'
            : '16:9';
        const payload = {
          productId,
          title: proj.title.slice(0, 175),
          mode: 'WHITEBOARD',
          visualStyle: 'COLORFUL_PREMIUM',
          aspectRatio: dbAspectRatio,
          language: proj.audio.voiceLocale === 'en-US' ? 'en' : proj.audio.voiceLocale === 'es-ES' ? 'es' : proj.audio.voiceLocale === 'fr-FR' ? 'fr' : 'pt-AO',
          topic: (proj.topic || proj.title).slice(0, 235),
          scenes: proj.scenes as unknown as Record<string, unknown>[],
        };

        if (existingId) {
          const res = await fetch(`/api/v1/ai-studio/projects/${existingId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: payload.title,
              aspectRatio: payload.aspectRatio,
              scenes: payload.scenes,
            }),
          });
          if (!res.ok) throw new Error('Falha ao atualizar projeto');
          setSaveStatus('SAVED');
          return existingId;
        }

        const res = await fetch('/api/v1/ai-studio/projects', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Falha ao criar projeto');
        const newId = data.project?.id ? String(data.project.id) : null;
        if (newId) setSavedProjectId(newId);
        setSaveStatus('SAVED');
        await loadProjects();
        return newId;
      } catch (err: unknown) {
        setSaveStatus('UNSAVED');
        setError(err instanceof Error ? err.message : 'Erro ao guardar projeto.');
        return existingId;
      }
    },
    [productId, loadProjects]
  );

  // Debounced autosave
  useEffect(() => {
    if (!project || !savedProjectId || saveStatus !== 'UNSAVED') return;
    const timer = setTimeout(() => {
      void saveProjectToSupabase(project, savedProjectId);
    }, 2200);
    return () => clearTimeout(timer);
  }, [project, savedProjectId, saveStatus, saveProjectToSupabase]);

  // Initialize Web Audio Engine & discover browser TTS voices
  useEffect(() => {
    if (!audioEngineRef.current) {
      audioEngineRef.current = new WhiteboardLiveAudioEngine();
    }
    const locale = project?.audio.voiceLocale || 'pt-PT';
    const refreshVoices = () => setAvailableVoices(getAvailableBrowserVoices(locale));
    refreshVoices();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = refreshVoices;
    }
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.onvoiceschanged = null;
      }
    };
  }, [project?.audio.voiceLocale]);

  // Render live canvas frame whenever scene/time/style/selection updates
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !project || !activeScene) return;

    const frameResult = renderWhiteboardV2Frame({
      ctx,
      canvasWidth: canvas.width,
      canvasHeight: canvas.height,
      scene: activeScene,
      sceneTimeSec,
      totalScenes: project.scenes.length,
      style: project.style,
      selectedElementId: isPlaying ? null : selectedElementId,
      showSubtitles: true,
    });

    audioEngineRef.current?.setMarkerDrawingActive(
      isPlaying && Boolean(frameResult.activePen?.isDrawing),
      project.audio
    );
  }, [project, activeScene, sceneTimeSec, selectedElementId, isPlaying]);

  const stopPlayback = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    audioEngineRef.current?.stopAll();
    setIsPlaying(false);
  }, []);

  useEffect(() => () => stopPlayback(), [stopPlayback]);

  const playFromScene = useCallback(
    (startIndex: number, playAll: boolean) => {
      if (!project || project.scenes.length === 0) return;
      stopPlayback();
      setIsPlaying(true);
      setSelectedElementId(null);

      const engine = audioEngineRef.current || new WhiteboardLiveAudioEngine();
      audioEngineRef.current = engine;
      engine.startBackgroundMusic(project.audio);

      let idx = startIndex;
      const endIdx = playAll ? project.scenes.length - 1 : startIndex;
      const pauseSec = Math.max(0, (project.audio.pauseBetweenScenesMs || 0) / 1000);
      let startPerf = performance.now();
      setActiveSceneIdx(idx);
      engine.playSceneNarration(project.scenes[idx]!, project.audio, playbackSpeed);

      const tick = (now: number) => {
        const sc = project.scenes[idx];
        if (!sc) {
          engine.stopAll();
          setIsPlaying(false);
          return;
        }
        const elapsedSec = ((now - startPerf) / 1000) * playbackSpeed;
        setSceneTimeSec(Math.min(sc.durationSeconds, elapsedSec));

        const totalWithPause = idx < endIdx ? sc.durationSeconds + pauseSec : sc.durationSeconds;
        if (elapsedSec >= totalWithPause) {
          if (idx < endIdx) {
            idx += 1;
            startPerf = now;
            setActiveSceneIdx(idx);
            setSceneTimeSec(0);
            engine.playTransitionWhoosh(project.audio);
            engine.playSceneNarration(project.scenes[idx]!, project.audio, playbackSpeed);
            rafRef.current = requestAnimationFrame(tick);
          } else {
            engine.stopAll();
            setIsPlaying(false);
          }
        } else {
          rafRef.current = requestAnimationFrame(tick);
        }
      };

      rafRef.current = requestAnimationFrame(tick);
    },
    [project, playbackSpeed, stopPlayback]
  );

  function handleCustomSceneAudioUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !activeScene) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl) return;
      mutateProject((p) => ({
        ...p,
        scenes: p.scenes.map((s) =>
          s.id === activeScene.id ? { ...s, customAudioDataUrl: dataUrl } : s
        ),
      }));
      setSuccess(`🎙️ Narração personalizada "${file.name}" associada à Cena ${activeScene.sceneNumber}.`);
    };
    reader.readAsDataURL(file);
  }

  function handleCustomMusicUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl) return;
      mutateProject((p) => ({
        ...p,
        audio: { ...p.audio, customMusicDataUrl: dataUrl },
      }));
      setSuccess(`🎵 Música de fundo "${file.name}" carregada no estúdio.`);
    };
    reader.readAsDataURL(file);
  }

  async function toggleMicRecording() {
    if (!activeScene) return;
    if (isRecordingVoice && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecordingVoice(false);
      return;
    }
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Gravação de microfone não suportada neste navegador.');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = String(reader.result || '');
          mutateProject((p) => ({
            ...p,
            scenes: p.scenes.map((s) =>
              s.id === activeScene.id ? { ...s, customAudioDataUrl: dataUrl } : s
            ),
          }));
          setSuccess(`🎙️ Gravação de voz guardada na Cena ${activeScene.sceneNumber}!`);
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecordingVoice(true);
    } catch {
      setError('Permissão de microfone negada ou indisponível.');
    }
  }

  function measureAudioDataUrlDuration(dataUrl: string): Promise<number | null> {
    return new Promise((resolve) => {
      if (typeof Audio === 'undefined') {
        resolve(null);
        return;
      }
      const el = new Audio();
      el.preload = 'metadata';
      el.onloadedmetadata = () => {
        const d = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : null;
        resolve(d);
      };
      el.onerror = () => resolve(null);
      el.src = dataUrl;
    });
  }

  async function handleSynthesizeNeuralVoice(scope: 'CURRENT' | 'ALL') {
    if (!project || ttsProgress) return;
    const targets =
      scope === 'CURRENT'
        ? activeScene
          ? [activeScene]
          : []
        : project.scenes;
    if (targets.length === 0) return;

    stopPlayback();
    setError(null);
    setSuccess(null);

    try {
      const updates = new Map<string, { dataUrl: string; durationSec?: number }>();
      for (let i = 0; i < targets.length; i++) {
        const sc = targets[i]!;
        if (!sc.narration.trim()) continue;
        setTtsProgress(`🎙️ A gerar Voz Neural HD (${i + 1}/${targets.length})...`);

        const res = await fetch('/api/v1/ai-studio/whiteboard/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: sc.narration,
            locale: project.audio.voiceLocale,
            neuralVoiceId,
            rate: project.audio.voiceRate,
            pitch: project.audio.voicePitch,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.audioDataUrl) {
          throw new Error(data.error || `Falha ao gerar voz neural para a Cena ${sc.sceneNumber}.`);
        }

        const measured = await measureAudioDataUrlDuration(String(data.audioDataUrl));
        updates.set(sc.id, {
          dataUrl: String(data.audioDataUrl),
          durationSec: measured ? Math.min(120, Math.max(3, Math.ceil(measured + 0.6))) : undefined,
        });
      }

      mutateProject((p) => {
        let next: WhiteboardProjectV2 = {
          ...p,
          scenes: p.scenes.map((s) => {
            const u = updates.get(s.id);
            if (!u) return s;
            return {
              ...s,
              customAudioDataUrl: u.dataUrl,
              durationSeconds: u.durationSec ?? s.durationSeconds,
            };
          }),
        };
        for (const id of updates.keys()) {
          next = autoSyncSceneElementsTiming(next, id);
        }
        return syncProjectTimeline(next);
      });

      setSuccess(
        scope === 'ALL'
          ? `🎙️ Voz Neural HD de estúdio gerada e sincronizada para ${updates.size} cena(s)! Pronta para pré-visualização e MP4.`
          : `🎙️ Voz Neural HD de estúdio gerada e sincronizada para a Cena ${activeScene?.sceneNumber}!`
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar voz neural HD.');
    } finally {
      setTtsProgress(null);
    }
  }

  async function handleExportMp4() {
    if (!project || exportProgress) return;
    stopPlayback();
    setError(null);
    setSuccess(null);

    const controller = new AbortController();
    exportAbortRef.current = controller;

    try {
      const result = await exportWhiteboardToMp4({
        project,
        resolution: project.resolution,
        showSubtitles: true,
        onProgress: (p) => setExportProgress(p),
        signal: controller.signal,
      });

      const url = URL.createObjectURL(result.blob);
      const safeName = project.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/gi, '-')
        .slice(0, 48);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeName || 'whiteboard-video'}-${project.resolution}.${result.fileExtension}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);

      const mb = (result.sizeBytes / (1024 * 1024)).toFixed(2);
      setSuccess(
        `🎬 Vídeo ${result.fileExtension.toUpperCase()} (${result.width}×${result.height}, ${mb} MB) exportado com sucesso via ${
          result.engine === 'WEBCODECS_MP4' ? 'Motor MP4 Nativo (H.264 + AAC)' : 'Compositor Fallback'
        }!`
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao exportar vídeo MP4.');
    } finally {
      exportAbortRef.current = null;
      setExportProgress(null);
    }
  }

  async function handleExportAllPngZip() {
    if (!project || isExportingZip) return;
    setIsExportingZip(true);
    setError(null);
    try {
      const zipBlob = await exportAllScenesAsPngZip(project, project.resolution);
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `cenas-whiteboard-${project.resolution}.zip`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setSuccess(`🖼️ Todas as ${project.scenes.length} cenas exportadas em alta resolução (ZIP PNG)!`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao exportar cenas em ZIP.');
    } finally {
      setIsExportingZip(false);
    }
  }

  async function handleExportAndLinkToLesson() {
    if (!project || !onVideoLinked || exportProgress) return;
    stopPlayback();
    setError(null);
    setSuccess(null);

    const controller = new AbortController();
    exportAbortRef.current = controller;

    try {
      const result = await exportWhiteboardToMp4({
        project,
        resolution: project.resolution,
        showSubtitles: true,
        onProgress: (p) => setExportProgress(p),
        signal: controller.signal,
      });

      setExportProgress({
        phase: 'FINALIZING',
        frame: result.totalFrames,
        totalFrames: result.totalFrames,
        percent: 98,
        message: 'A enviar vídeo MP4 para a aula no LMS HOT-M...',
      });

      const fd = new FormData();
      const safeName = project.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/gi, '-')
        .slice(0, 42);
      fd.append(
        'file',
        new File([result.blob], `${safeName || 'whiteboard-aula'}.${result.fileExtension}`, {
          type: result.mimeType,
        })
      );
      fd.append('bucket', 'course_videos');

      const uploadRes = await fetch('/api/v1/storage/upload', {
        method: 'POST',
        body: fd,
      });
      const uploadData = await uploadRes.json();
      if (!uploadRes.ok || !uploadData.url) {
        throw new Error(uploadData.error || 'Falha ao guardar vídeo no servidor.');
      }

      onVideoLinked(String(uploadData.url));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao renderizar e vincular vídeo à aula.');
    } finally {
      exportAbortRef.current = null;
      setExportProgress(null);
    }
  }

  async function handleExportAsHotplaceCover() {
    if (!project || !productId || exportProgress) return;
    stopPlayback();
    setError(null);
    setSuccess(null);
    const controller = new AbortController();
    exportAbortRef.current = controller;

    try {
      const result = await exportWhiteboardToMp4({
        project,
        resolution: '720p',
        showSubtitles: false,
        onProgress: (p) => setExportProgress(p),
        signal: controller.signal,
      });

      setExportProgress({
        phase: 'FINALIZING',
        frame: result.totalFrames,
        totalFrames: result.totalFrames,
        percent: 96,
        message: 'A enviar Vídeo Capa 8s para o Hotplace HOT-M...',
      });

      const fd = new FormData();
      const safeName = project.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/gi, '-')
        .slice(0, 40);
      fd.append(
        'file',
        new File([result.blob], `${safeName || 'hotplace-cover-8s'}.${result.fileExtension}`, {
          type: result.mimeType,
        })
      );
      fd.append('bucket', 'product_covers');

      const uploadRes = await fetch('/api/v1/storage/upload', {
        method: 'POST',
        body: fd,
      });
      const uploadData = await uploadRes.json();
      const publicUrl = String(uploadData.publicUrl || uploadData.url || '');
      if (!uploadRes.ok || !publicUrl) {
        throw new Error(uploadData.error || 'Falha ao enviar vídeo capa para o Storage.');
      }

      const patchRes = await fetch(`/api/v1/products/${productId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ coverImageUrl: publicUrl }),
      });
      const patchData = await patchRes.json();
      if (!patchRes.ok) {
        throw new Error(patchData.error || 'Vídeo enviado, mas falhou ao atualizar a capa do produto.');
      }

      setSuccess(
        '🔥 Vídeo Capa 8s publicado com sucesso! O seu produto já roda em autoplay automático no Hotplace.'
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao publicar Vídeo Capa 8s no Hotplace.');
    } finally {
      exportAbortRef.current = null;
      setExportProgress(null);
    }
  }

  async function handleGenerateProject(override?: {
    title: string;
    topic: string;
    styleId: WhiteboardStyleId;
    mode: WhiteboardCreationMode;
    aspectRatio?: WhiteboardAspectRatio;
  }) {
    setIsGenerating(true);
    setError(null);
    setSuccess(null);
    try {
      const effectiveAspect: WhiteboardAspectRatio = override?.aspectRatio || selectedAspectRatio;
      const res = await fetch('/api/v1/ai-studio/whiteboard/v2/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          creationMode: override?.mode || creationMode,
          title: override?.title || promptTitle.trim() || productTitle || 'Vídeo Educativo Whiteboard',
          topic: override?.topic || promptTopic.trim() || promptTitle.trim() || productTitle,
          sourceText: sourceText.trim() || undefined,
          styleId: override?.styleId || selectedStyleId,
          targetDurationMinutes: targetMinutes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao gerar vídeo Whiteboard 2.0');

      const generated: WhiteboardProjectV2 = {
        ...(data.project as WhiteboardProjectV2),
        aspectRatio: effectiveAspect,
      };
      setProject(generated);
      setPast([]);
      setFuture([]);
      setActiveSceneIdx(0);
      setSceneTimeSec(generated.scenes[0]?.durationSeconds || 8);
      setSavedProjectId(null);
      setSaveStatus('UNSAVED');
      setSuccess(
        `🎬 Projeto "${generated.title}" criado (${effectiveAspect}) com ${generated.scenes.length} cenas animadas!`
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar Whiteboard 2.0.');
    } finally {
      setIsGenerating(false);
    }
  }

  async function handleDocumentUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsGenerating(true);
    setError(null);
    setSuccess(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('styleId', selectedStyleId);
      fd.append('targetDurationMinutes', String(targetMinutes));
      const res = await fetch('/api/v1/ai-studio/whiteboard/v2/generate', {
        method: 'POST',
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao importar documento');

      const generated: WhiteboardProjectV2 = {
        ...(data.project as WhiteboardProjectV2),
        aspectRatio: selectedAspectRatio,
      };
      setProject(generated);
      setActiveSceneIdx(0);
      setSceneTimeSec(generated.scenes[0]?.durationSeconds || 8);
      setSavedProjectId(null);
      setSaveStatus('UNSAVED');
      setSuccess(
        `📄 Documento "${file.name}" convertido em ${generated.scenes.length} cenas Whiteboard!`
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao processar documento.');
    } finally {
      setIsGenerating(false);
    }
  }

  function handleOpenSavedProject(rec: WhiteboardProjectRecord) {
    if (isWhiteboardSceneV2Array(rec.scenes)) {
      const base = createBlankWhiteboardProjectV2({ title: rec.title, topic: rec.topic });
      const loaded = syncProjectTimeline({
        ...base,
        id: rec.id,
        aspectRatio: rec.aspectRatio,
        scenes: rec.scenes,
      });
      setProject(loaded);
      setSceneTimeSec(loaded.scenes[0]?.durationSeconds || 8);
    } else {
      const migrated = legacyScenesToWhiteboardV2({
        id: rec.id,
        title: rec.title,
        topic: rec.topic,
        visualStyle: rec.visualStyle,
        aspectRatio: rec.aspectRatio,
        language: rec.language,
        scenes: rec.scenes,
      });
      setProject(migrated);
      setSceneTimeSec(migrated.scenes[0]?.durationSeconds || 8);
    }
    setSavedProjectId(rec.id);
    setActiveSceneIdx(0);
    setSaveStatus('SAVED');
    setSuccess(`🎬 Projeto "${rec.title}" aberto no Whiteboard Studio 2.0.`);
  }

  // Interactive Canvas Pointer Handlers (Select + Drag Element in 1920x1080 space)
  function getVirtualPoint(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return { vx: 0, vy: 0 };
    const rect = canvas.getBoundingClientRect();
    const vx = ((e.clientX - rect.left) / rect.width) * 1920;
    const vy = ((e.clientY - rect.top) / rect.height) * 1080;
    return { vx, vy };
  }

  function handleCanvasPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!activeScene || isPlaying) return;
    const { vx, vy } = getVirtualPoint(e);
    const hit = hitTestElementAtVirtualPoint(activeScene, vx, vy);
    if (hit) {
      setSelectedElementId(hit.id);
      dragElementRef.current = {
        id: hit.id,
        offsetX: vx - hit.x,
        offsetY: vy - hit.y,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
    } else {
      setSelectedElementId(null);
    }
  }

  function handleCanvasPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!dragElementRef.current || !activeScene || !project) return;
    const { vx, vy } = getVirtualPoint(e);
    const { id, offsetX, offsetY } = dragElementRef.current;
    const nextX = Math.max(0, Math.min(1860, Math.round(vx - offsetX)));
    const nextY = Math.max(0, Math.min(1000, Math.round(vy - offsetY)));
    setProject((prev) =>
      prev ? updateElementInScene(prev, activeScene.id, id, { x: nextX, y: nextY }) : prev
    );
  }

  function handleCanvasPointerUp() {
    if (dragElementRef.current) {
      dragElementRef.current = null;
      setSaveStatus('UNSAVED');
    }
  }

  function handleAddVectorAsset(assetKey: string, label: string, isChar: boolean) {
    if (!activeScene || !project) return;
    const el: WhiteboardElement = {
      id: nextWhiteboardId('el'),
      type: isChar ? 'character' : 'illustration',
      label,
      x: 680 + Math.round(Math.random() * 140),
      y: 260 + Math.round(Math.random() * 120),
      width: isChar ? 280 : 380,
      height: isChar ? 420 : 340,
      rotation: 0,
      startTimeSec: Number(Math.min(activeScene.durationSeconds - 1.5, sceneTimeSec).toFixed(1)),
      durationSec: 2.0,
      animationType: 'draw_stroke',
      color: project.style.markerColor,
      fillColor: project.style.accentColor,
      assetKey,
    };
    mutateProject((prev) => addElementToScene(prev, activeScene.id, el));
    setSelectedElementId(el.id);
    setSceneTimeSec(activeScene.durationSeconds);
  }

  function handleAddPrimitive(kind: 'text' | 'arrow' | 'chart' | 'flowchart' | 'circle') {
    if (!activeScene || !project) return;
    const el: WhiteboardElement =
      kind === 'text'
        ? {
            id: nextWhiteboardId('txt'),
            type: 'text',
            label: 'Novo Texto',
            x: 520,
            y: 440,
            width: 720,
            height: 110,
            rotation: 0,
            startTimeSec: 1.0,
            durationSec: 1.5,
            animationType: 'write_text',
            color: project.style.markerColor,
            text: 'Clique para editar esta legenda no quadro',
            fontSize: 36,
          }
        : kind === 'arrow'
        ? {
            id: nextWhiteboardId('arr'),
            type: 'arrow',
            label: 'Seta de Fluxo',
            x: 680,
            y: 480,
            width: 320,
            height: 40,
            rotation: 0,
            startTimeSec: 1.5,
            durationSec: 1.0,
            animationType: 'flow_arrow',
            color: project.style.accentColor,
            points: [
              { x: 680, y: 500 },
              { x: 1000, y: 500 },
            ],
          }
        : kind === 'chart'
        ? {
            id: nextWhiteboardId('cht'),
            type: 'chart',
            label: 'Gráfico Animado',
            x: 520,
            y: 260,
            width: 760,
            height: 440,
            rotation: 0,
            startTimeSec: 1.5,
            durationSec: 2.5,
            animationType: 'draw_stroke',
            color: project.style.markerColor,
            fillColor: project.style.accentColor,
            items: [
              { label: 'Mês 1', value: 30 },
              { label: 'Mês 2', value: 62 },
              { label: 'Mês 3', value: 94 },
            ],
          }
        : kind === 'flowchart'
        ? {
            id: nextWhiteboardId('flw'),
            type: 'flowchart',
            label: 'Fluxograma',
            x: 240,
            y: 360,
            width: 1420,
            height: 220,
            rotation: 0,
            startTimeSec: 1.5,
            durationSec: 2.8,
            animationType: 'draw_stroke',
            color: project.style.markerColor,
            fillColor: project.style.accentColor,
            items: [
              { label: '1. Ideia' },
              { label: '2. Processo' },
              { label: '3. Entrega' },
            ],
          }
        : {
            id: nextWhiteboardId('cir'),
            type: 'circle',
            label: 'Círculo Destaque',
            x: 780,
            y: 340,
            width: 260,
            height: 260,
            rotation: 0,
            startTimeSec: 1.2,
            durationSec: 1.2,
            animationType: 'draw_stroke',
            color: project.style.accentColor,
          };

    mutateProject((prev) => addElementToScene(prev, activeScene.id, el));
    setSelectedElementId(el.id);
    setSceneTimeSec(activeScene.durationSeconds);
  }

  function handleExportScenePng() {
    const canvas = canvasRef.current;
    if (!canvas || !activeScene) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `cena-${activeScene.sceneNumber}-${activeScene.title.slice(0, 24).replace(/\W+/g, '_')}.png`;
    a.click();
    setSuccess(`📸 Imagem PNG da Cena ${activeScene.sceneNumber} exportada!`);
  }

  const shellClass = studioDark
    ? 'bg-slate-950 text-slate-100 border-slate-800'
    : 'bg-slate-50/70 text-slate-900 border-slate-200';
  const panelClass = studioDark
    ? 'bg-slate-900 border-slate-800 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900';

  // =========================================================================
  // LANDING: 4 MODES OF CREATION + SAVED PROJECTS
  // =========================================================================
  if (!project) {
    return (
      <div className={`rounded-3xl border shadow-sm p-6 space-y-6 ${shellClass}`}>
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-100 text-orange-700 text-[11px] font-black uppercase tracking-wider">
              Whiteboard Studio 2.0 • Animação Vetorial com Mão Virtual
            </span>
            <h2 className="text-2xl font-black mt-2">
              Crie Vídeos Educativos Animados Quadro-a-Quadro
            </h2>
            <p className="text-xs text-slate-500">
              Escolha um dos 4 modos de criação, personalize entre 8 estilos visuais e edite tudo numa timeline profissional.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => {
                const coverProj = createHotplace8sCoverProject(productTitle);
                setProject(coverProj);
                setPast([]);
                setFuture([]);
                setActiveSceneIdx(0);
                setSceneTimeSec(coverProj.scenes[0]?.durationSeconds || 4);
                setSavedProjectId(null);
                setSaveStatus('UNSAVED');
                setSuccess('🎬 Template Vídeo Capa 8s (Hotplace) carregado! Edite ou clique em "Definir como Capa 8s".');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white text-xs font-black shadow-sm transition"
            >
              <Film className="w-3.5 h-3.5" />
              Vídeo Capa 8s (Hotplace)
            </button>
            <button
              type="button"
              disabled={isGenerating}
              onClick={() =>
                handleGenerateProject({
                  title: 'Distribuição de Energia Elétrica',
                  topic: 'Distribuição de energia elétrica: torre de alta tensão, subestação, transformadores, postes e casas',
                  styleId: 'TECHNICAL',
                  mode: 'IDEA',
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition disabled:opacity-50"
            >
              <Zap className="w-3.5 h-3.5" />
              Demo: Energia Elétrica
            </button>
            <button
              type="button"
              onClick={() => setStudioDark((v) => !v)}
              className="p-2 rounded-xl border border-slate-300 dark:border-slate-700"
            >
              {studioDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* ⚡ 6 Templates Prontos de Alta Conversão (1 Clique) */}
        <div className={`p-4 rounded-2xl border space-y-2.5 ${panelClass}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-black text-slate-900 dark:text-white">
              ⚡ Templates Prontos de Alta Conversão (1 Clique)
            </span>
            <span className="text-[11px] text-slate-500">Escolhe um molde e a IA gera o vídeo completo</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              {
                label: '🔥 VSL Vendas (16:9)',
                title: `VSL: ${productTitle || 'Oferta Irresistível'}`,
                topic: `Vídeo de vendas persuasivo de 60 segundos para ${productTitle || 'o meu produto digital'}: problema real, solução prática, prova social, pagamento em Kwanzas via Multicaixa e chamada para acção imediata.`,
                styleId: 'COLOR_ACCENTS' as WhiteboardStyleId,
                aspect: '16:9' as WhiteboardAspectRatio,
              },
              {
                label: '📱 Reels / Status (9:16)',
                title: `Reels Viral: ${productTitle || 'Dica Rápida'}`,
                topic: `Vídeo vertical curto (30s) estilo Reels, TikTok e WhatsApp Status com gancho forte nos primeiros 3 segundos, 3 benefícios visuais rápidos e CTA directa para ${productTitle || 'o meu produto'}.`,
                styleId: 'ANIMATED_SKETCH' as WhiteboardStyleId,
                aspect: '9:16' as WhiteboardAspectRatio,
              },
              {
                label: '🟦 Post Quadrado (1:1)',
                title: `Post Feed: ${productTitle || 'Destaque'}`,
                topic: `Vídeo quadrado (1:1) para Feed do Instagram, Facebook e LinkedIn apresentando a proposta de valor e benefícios imediatos de ${productTitle || 'o meu produto'}.`,
                styleId: 'COLOR_ACCENTS' as WhiteboardStyleId,
                aspect: '1:1' as WhiteboardAspectRatio,
              },
              {
                label: '📸 Feed Retrato (4:5)',
                title: `Anúncio Feed: ${productTitle || 'Oferta'}`,
                topic: `Anúncio vertical retrato (4:5) otimizado para Meta Ads e Feed Instagram com gancho visual, prova de resultado e chamada para acção de ${productTitle || 'o meu produto'}.`,
                styleId: 'HAND_DRAWN_INFOGRAPHIC' as WhiteboardStyleId,
                aspect: '4:5' as WhiteboardAspectRatio,
              },
              {
                label: '🎓 Aula Explicativa (16:9)',
                title: `Aula: ${productTitle || 'Conceito Essencial'}`,
                topic: `Aula didáctica passo a passo explicando os fundamentos de ${productTitle || 'o tema principal'} com diagramas claros, exemplos práticos de Angola e resumo final.`,
                styleId: 'EDUCATIONAL' as WhiteboardStyleId,
                aspect: '16:9' as WhiteboardAspectRatio,
              },
              {
                label: '💻 Pitch de SaaS (16:9)',
                title: `Pitch SaaS: ${productTitle || 'Meu Software'}`,
                topic: `Apresentação executiva do software SaaS ${productTitle || 'da minha plataforma'}: dor do mercado, demonstração dos 3 módulos principais, segurança, licença automática HOT-M e convite para testar hoje.`,
                styleId: 'CORPORATE' as WhiteboardStyleId,
                aspect: '16:9' as WhiteboardAspectRatio,
              },
              {
                label: '📊 Slide / Apresentação (4:3)',
                title: `Apresentação: ${productTitle || 'Resumo Executivo'}`,
                topic: `Apresentação estilo slide clássico (4:3) resumindo os 4 pilares estratégicos de ${productTitle || 'este projeto'} com diagramas claros e plano de acção.`,
                styleId: 'CLASSIC_BW' as WhiteboardStyleId,
                aspect: '4:3' as WhiteboardAspectRatio,
              },
              {
                label: '🎬 Banner Cinema (21:9)',
                title: `Trailer Cinema: ${productTitle || 'Lançamento'}`,
                topic: `Trailer panorâmico widescreen (21:9) para abertura de página de vendas e lançamento oficial de ${productTitle || 'o meu produto'}.`,
                styleId: 'CORPORATE' as WhiteboardStyleId,
                aspect: '21:9' as WhiteboardAspectRatio,
              },
            ].map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                disabled={isGenerating}
                onClick={() => {
                  setSelectedStyleId(tpl.styleId);
                  setSelectedAspectRatio(tpl.aspect);
                  setPromptTitle(tpl.title);
                  setPromptTopic(tpl.topic);
                  setTargetMinutes(tpl.aspect === '9:16' || tpl.aspect === '4:5' || tpl.aspect === '1:1' ? 1 : 2);
                  void handleGenerateProject({
                    title: tpl.title,
                    topic: tpl.topic,
                    styleId: tpl.styleId,
                    mode: 'IDEA',
                    aspectRatio: tpl.aspect,
                  });
                }}
                className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-orange-500 hover:bg-orange-50 dark:hover:bg-orange-950/30 text-[11px] font-bold text-left transition disabled:opacity-50"
              >
                {tpl.label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* 4 Creation Modes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { id: 'IDEA' as const, label: 'A. A partir de uma Ideia', desc: 'Introduza o tema e a IA cria roteiro e cenas visuais.', icon: <Sparkles className="w-5 h-5 text-orange-600" /> },
            { id: 'TEXT' as const, label: 'B. A partir de Texto', desc: 'Cole um artigo ou resumo e transforme em animação.', icon: <FileText className="w-5 h-5 text-indigo-600" /> },
            { id: 'DOCUMENT' as const, label: 'C. A partir de Documentos', desc: 'Importe PDF, DOCX ou TXT respeitando o conteúdo.', icon: <FileUp className="w-5 h-5 text-emerald-600" /> },
            { id: 'SCRIPT' as const, label: 'D. A partir de Roteiro', desc: 'Forneça o seu roteiro por cenas (Cena 1, Cena 2...).', icon: <Clapperboard className="w-5 h-5 text-purple-600" /> },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setCreationMode(m.id)}
              className={`p-4 rounded-2xl border-2 text-left transition space-y-2 ${panelClass} ${
                creationMode === m.id ? 'border-orange-500 ring-2 ring-orange-500/20' : 'hover:border-slate-400'
              }`}
            >
              <div>{m.icon}</div>
              <div className="font-black text-sm">{m.label}</div>
              <p className="text-[11px] text-slate-500">{m.desc}</p>
            </button>
          ))}
        </div>

        {/* Creation Form */}
        <div className={`p-6 rounded-2xl border space-y-4 ${panelClass}`}>
          {creationMode === 'DOCUMENT' ? (
            <div className="p-8 rounded-2xl border-2 border-dashed border-emerald-400/60 text-center space-y-3">
              <FileUp className="w-9 h-9 text-emerald-600 mx-auto" />
              <div className="font-bold text-sm">Importar Documento PDF, DOCX ou TXT</div>
              <p className="text-xs text-slate-500">
                A IA extrai o texto preservando o conteúdo original e cria cenas desenhadas progressivamente.
              </p>
              <label className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer">
                <FileUp className="w-4 h-4" />
                {isGenerating ? 'A converter documento...' : 'Escolher PDF / DOCX / TXT'}
                <input
                  type="file"
                  accept=".pdf,.docx,.txt,.md"
                  disabled={isGenerating}
                  onChange={handleDocumentUpload}
                  className="hidden"
                />
              </label>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">Título do Vídeo *</label>
                  <input
                    type="text"
                    value={promptTitle}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPromptTitle(val);
                      if (val.trim() === '') {
                        setPromptTopic('');
                        setSourceText('');
                      }
                    }}
                    placeholder="Ex: Como Funciona a Distribuição de Energia Elétrica"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">Formato / Proporção (6 Formatos)</label>
                  <select
                    value={selectedAspectRatio}
                    onChange={(e) => setSelectedAspectRatio(e.target.value as WhiteboardAspectRatio)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-xs font-bold"
                  >
                    {WHITEBOARD_ASPECT_RATIO_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">Estilo Visual (8 Estilos)</label>
                  <select
                    value={selectedStyleId}
                    onChange={(e) => setSelectedStyleId(e.target.value as WhiteboardStyleId)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-xs font-bold"
                  >
                    {WHITEBOARD_STYLE_LIST.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">Duração Alvo (minutos)</label>
                  <select
                    value={targetMinutes}
                    onChange={(e) => setTargetMinutes(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-xs font-bold"
                  >
                    <option value={1}>1 minuto (Curto / Viral)</option>
                    <option value={2}>2 minutos (Educativo)</option>
                    <option value={3}>3 minutos (Empresarial)</option>
                    <option value={5}>5 minutos (Explicação Técnica)</option>
                    <option value={10}>10 minutos (Aula Ilustrada)</option>
                  </select>
                </div>
              </div>

              {creationMode === 'IDEA' ? (
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    Tema / Ideia Principal *
                  </label>
                  <input
                    type="text"
                    value={promptTopic}
                    onChange={(e) => setPromptTopic(e.target.value)}
                    placeholder="Descreva o assunto que deseja ensinar em vídeo animado..."
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    {creationMode === 'SCRIPT' ? 'Cole o Seu Roteiro (ex: Cena 1:, Cena 2:...)' : 'Cole o Texto Completo'}
                  </label>
                  <textarea
                    rows={5}
                    value={sourceText}
                    onChange={(e) => setSourceText(e.target.value)}
                    placeholder="Cole aqui o texto ou roteiro que será convertido em cenas desenhadas pela mão virtual..."
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent p-3 text-xs"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const blank: WhiteboardProjectV2 = {
                      ...createBlankWhiteboardProjectV2({
                        title: promptTitle || 'Novo Vídeo Whiteboard',
                        styleId: selectedStyleId,
                      }),
                      aspectRatio: selectedAspectRatio,
                    };
                    setProject(blank);
                    setSceneTimeSec(blank.scenes[0]?.durationSeconds || 8);
                  }}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold"
                >
                  Abrir Quadro em Branco
                </button>
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={() => handleGenerateProject()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-black shadow-sm transition disabled:opacity-50"
                >
                  <Sparkles className="w-4 h-4" />
                  {isGenerating ? 'A criar cenas animadas...' : 'Gerar Vídeo Whiteboard 2.0'}
                </button>
              </div>
            </>
          )}
        </div>

        {/* Saved Projects */}
        <div className={`p-5 rounded-2xl border space-y-3 ${panelClass}`}>
          <div className="flex items-center justify-between">
            <h3 className="font-black text-sm">🎬 Projetos Guardados ({savedProjects.length})</h3>
            {isLoadingProjects && <span className="text-xs text-slate-400">A carregar...</span>}
          </div>
          {savedProjects.length === 0 ? (
            <p className="text-xs text-slate-500">Nenhum vídeo Whiteboard guardado ainda.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {savedProjects.map((rec) => (
                <div
                  key={rec.id}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-col justify-between gap-2"
                >
                  <div>
                    <div className="font-bold text-xs line-clamp-1">{rec.title}</div>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      {rec.scenes.length} cenas • {rec.aspectRatio}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleOpenSavedProject(rec)}
                    className="w-full py-1.5 rounded-lg bg-slate-900 hover:bg-orange-600 text-white text-xs font-bold transition"
                  >
                    Abrir no Estúdio 2.0
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // 3-PANEL PROFESSIONAL WHITEBOARD STUDIO 2.0 EDITOR
  // =========================================================================
  const previewDims = getExportPixelDimensions('720p', project.aspectRatio);

  return (
    <div className={`rounded-3xl border shadow-sm overflow-hidden ${shellClass}`}>
      {/* TOP BAR */}
      <header className={`px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2 ${panelClass}`}>
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => {
              stopPlayback();
              if (onClose) {
                onClose();
              } else {
                setProject(null);
              }
            }}
            className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            title={onClose ? 'Fechar estúdio da aula' : 'Voltar aos projetos'}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <input
            type="text"
            value={project.title}
            onChange={(e) => mutateProject((p) => ({ ...p, title: e.target.value }))}
            className="bg-transparent font-black text-sm sm:text-base focus:outline-none truncate max-w-[240px]"
          />
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-orange-100 text-orange-700">
            {project.scenes.length} cenas • {Math.round(project.totalDurationSeconds)}s
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={project.aspectRatio}
            onChange={(e) =>
              mutateProject((p) => ({
                ...p,
                aspectRatio: e.target.value as WhiteboardAspectRatio,
              }))
            }
            title="Alterar formato / proporção do vídeo"
            className="rounded-xl border border-indigo-300 dark:border-indigo-700 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-200 px-2.5 py-1.5 text-xs font-bold"
          >
            {WHITEBOARD_ASPECT_RATIO_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.shortLabel}
              </option>
            ))}
          </select>

          <select
            value={project.resolution}
            onChange={(e) =>
              mutateProject((p) => ({ ...p, resolution: e.target.value as ExportResolution }))
            }
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-bold"
          >
            <option value="720p">720p HD</option>
            <option value="1080p">1080p Full HD</option>
            <option value="4k">4K Ultra HD</option>
          </select>

          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
            <button
              type="button"
              onClick={undo}
              disabled={past.length === 0}
              className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35"
              title="Desfazer"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={future.length === 0}
              className="p-1.5 border-l border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35"
              title="Refazer"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => void saveProjectToSupabase(project, savedProjectId)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
          >
            <Save className="w-3.5 h-3.5" />
            {saveStatus === 'SAVING' ? 'A salvar...' : saveStatus === 'UNSAVED' ? 'Salvar*' : 'Salvo ✓'}
          </button>

          <button
            type="button"
            onClick={handleExportScenePng}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-orange-500 text-xs font-bold"
            title="Exportar imagem PNG desta cena"
          >
            <Camera className="w-3.5 h-3.5" /> PNG
          </button>

          <button
            type="button"
            disabled={isExportingZip}
            onClick={() => void handleExportAllPngZip()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-orange-500 text-xs font-bold disabled:opacity-50"
            title="Exportar todas as cenas como imagens PNG (ZIP)"
          >
            <Download className="w-3.5 h-3.5" /> {isExportingZip ? 'ZIP...' : 'Cenas ZIP'}
          </button>

          <button
            type="button"
            disabled={Boolean(exportProgress)}
            onClick={() => void handleExportMp4()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-black shadow-sm disabled:opacity-50"
            title="Renderizar vídeo MP4 com áudio sincronizado"
          >
            <Film className="w-3.5 h-3.5" />
            {exportProgress ? `A renderizar ${exportProgress.percent}%` : `Exportar MP4 (${project.resolution})`}
          </button>

          {onVideoLinked ? (
            <button
              type="button"
              disabled={Boolean(exportProgress)}
              onClick={() => void handleExportAndLinkToLesson()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-sm disabled:opacity-50"
              title="Renderizar MP4 e anexar automaticamente a esta aula do curso"
            >
              🚀 Vincular MP4 à Aula
            </button>
          ) : (
            <button
              type="button"
              disabled={Boolean(exportProgress)}
              onClick={() => void handleExportAsHotplaceCover()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-white text-xs font-black shadow-sm disabled:opacity-50"
              title="Renderizar MP4 720p e publicar automaticamente como Vídeo Capa 8s no Hotplace"
            >
              🔥 Definir como Capa Vídeo 8s (Hotplace)
            </button>
          )}

          <button
            type="button"
            onClick={() => setStudioDark((v) => !v)}
            className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700"
          >
            {studioDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {exportProgress && (
        <div className="px-4 pt-3">
          <div className="p-3 rounded-2xl bg-orange-50 dark:bg-orange-950/30 border border-orange-200 dark:border-orange-800 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-orange-800 dark:text-orange-200">
              <span>🎬 {exportProgress.message}</span>
              <div className="flex items-center gap-2">
                <span>{exportProgress.percent}%</span>
                <button
                  type="button"
                  onClick={() => exportAbortRef.current?.abort()}
                  className="p-1 rounded-lg bg-rose-600 text-white hover:bg-rose-700"
                  title="Cancelar renderização"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
            <div className="h-2 rounded-full bg-orange-200 dark:bg-orange-900 overflow-hidden">
              <div
                className="h-full bg-orange-600 transition-all duration-150"
                style={{ width: `${exportProgress.percent}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {(error || success) && (
        <div className="px-4 pt-3 space-y-1.5">
          {/* ⚡ 6 Templates Prontos de Alta Conversão (1 Clique) */}
        <div className={`p-4 rounded-2xl border space-y-2.5 ${panelClass}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-black text-slate-900 dark:text-white">
              ⚡ Templates Prontos de Alta Conversão (1 Clique)
            </span>
            <span className="text-[11px] text-slate-500">Escolhe um molde e a IA gera o vídeo completo</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              {
                label: '🔥 VSL Vendas (16:9)',
                title: `VSL: ${productTitle || 'Oferta Irresistível'}`,
                topic: `Vídeo de vendas persuasivo de 60 segundos para ${productTitle || 'o meu produto digital'}: problema real, solução prática, prova social, pagamento em Kwanzas via Multicaixa e chamada para acção imediata.`,
                styleId: 'COLOR_ACCENTS' as WhiteboardStyleId,
                aspect: '16:9' as WhiteboardAspectRatio,
              },
              {
                label: '📱 Reels / Status (9:16)',
                title: `Reels Viral: ${productTitle || 'Dica Rápida'}`,
                topic: `Vídeo vertical curto (30s) estilo Reels, TikTok e WhatsApp Status com gancho forte nos primeiros 3 segundos, 3 benefícios visuais rápidos e CTA directa para ${productTitle || 'o meu produto'}.`,
                styleId: 'ANIMATED_SKETCH' as WhiteboardStyleId,
                aspect: '9:16' as WhiteboardAspectRatio,
              },
              {
                label: '🟦 Post Quadrado (1:1)',
                title: `Post Feed: ${productTitle || 'Destaque'}`,
                topic: `Vídeo quadrado (1:1) para Feed do Instagram, Facebook e LinkedIn apresentando a proposta de valor e benefícios imediatos de ${productTitle || 'o meu produto'}.`,
                styleId: 'COLOR_ACCENTS' as WhiteboardStyleId,
                aspect: '1:1' as WhiteboardAspectRatio,
              },
              {
                label: '📸 Feed Retrato (4:5)',
                title: `Anúncio Feed: ${productTitle || 'Oferta'}`,
                topic: `Anúncio vertical retrato (4:5) otimizado para Meta Ads e Feed Instagram com gancho visual, prova de resultado e chamada para acção de ${productTitle || 'o meu produto'}.`,
                styleId: 'HAND_DRAWN_INFOGRAPHIC' as WhiteboardStyleId,
                aspect: '4:5' as WhiteboardAspectRatio,
              },
              {
                label: '🎓 Aula Explicativa (16:9)',
                title: `Aula: ${productTitle || 'Conceito Essencial'}`,
                topic: `Aula didáctica passo a passo explicando os fundamentos de ${productTitle || 'o tema principal'} com diagramas claros, exemplos práticos de Angola e resumo final.`,
                styleId: 'EDUCATIONAL' as WhiteboardStyleId,
                aspect: '16:9' as WhiteboardAspectRatio,
              },
              {
                label: '💻 Pitch de SaaS (16:9)',
                title: `Pitch SaaS: ${productTitle || 'Meu Software'}`,
                topic: `Apresentação executiva do software SaaS ${productTitle || 'da minha plataforma'}: dor do mercado, demonstração dos 3 módulos principais, segurança, licença automática HOT-M e convite para testar hoje.`,
                styleId: 'CORPORATE' as WhiteboardStyleId,
                aspect: '16:9' as WhiteboardAspectRatio,
              },
              {
                label: '📊 Slide / Apresentação (4:3)',
                title: `Apresentação: ${productTitle || 'Resumo Executivo'}`,
                topic: `Apresentação estilo slide clássico (4:3) resumindo os 4 pilares estratégicos de ${productTitle || 'este projeto'} com diagramas claros e plano de acção.`,
                styleId: 'CLASSIC_BW' as WhiteboardStyleId,
                aspect: '4:3' as WhiteboardAspectRatio,
              },
              {
                label: '🎬 Banner Cinema (21:9)',
                title: `Trailer Cinema: ${productTitle || 'Lançamento'}`,
                topic: `Trailer panorâmico widescreen (21:9) para abertura de página de vendas e lançamento oficial de ${productTitle || 'o meu produto'}.`,
                styleId: 'CORPORATE' as WhiteboardStyleId,
                aspect: '21:9' as WhiteboardAspectRatio,
              },
            ].map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                disabled={isGenerating}
                onClick={() => {
                  setSelectedStyleId(tpl.styleId);
                  setSelectedAspectRatio(tpl.aspect);
                  setPromptTitle(tpl.title);
                  setPromptTopic(tpl.topic);
                  setTargetMinutes(tpl.aspect === '9:16' || tpl.aspect === '4:5' || tpl.aspect === '1:1' ? 1 : 2);
                  void handleGenerateProject({
                    title: tpl.title,
                    topic: tpl.topic,
                    styleId: tpl.styleId,
                    mode: 'IDEA',
                    aspectRatio: tpl.aspect,
                  });
                }}
                className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-orange-500 hover:bg-orange-50 dark:hover:bg-orange-950/30 text-[11px] font-bold text-left transition disabled:opacity-50"
              >
                {tpl.label}
              </button>
            ))}
          </div>
        </div>

        {error && (
            <div className="p-2.5 rounded-xl bg-rose-50 text-rose-700 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4" /> {error}
            </div>
          )}
          {success && (
            <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" /> {success}
            </div>
          )}
        </div>
      )}

      {/* MAIN STUDIO BODY: LEFT PANEL + CENTER CANVAS */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 p-4">
        {/* LEFT PANEL */}
        <aside className={`lg:col-span-4 xl:col-span-3 rounded-2xl border p-3.5 space-y-3 ${panelClass}`}>
          <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-[10px] font-bold">
            {[
              { id: 'scenes' as const, label: 'Cenas', icon: <Layers className="w-3 h-3" /> },
              { id: 'elements' as const, label: 'Elementos', icon: <Shapes className="w-3 h-3" /> },
              { id: 'styles' as const, label: 'Estilos', icon: <Palette className="w-3 h-3" /> },
              { id: 'audio' as const, label: 'Áudio', icon: <Volume2 className="w-3 h-3" /> },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setLeftTab(t.id)}
                className={`py-1.5 rounded-lg flex flex-col items-center gap-0.5 transition ${
                  leftTab === t.id ? 'bg-white dark:bg-slate-900 text-orange-600 shadow-sm' : 'text-slate-500'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </div>

          {/* TAB 1: SCENES */}
          {leftTab === 'scenes' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase text-slate-500">Lista de Cenas</span>
                <button
                  type="button"
                  onClick={() => {
                    mutateProject((p) => addBlankSceneV2(p));
                    setActiveSceneIdx(project.scenes.length);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-orange-600 text-white text-[11px] font-bold"
                >
                  <Plus className="w-3 h-3" /> Cena
                </button>
              </div>
              <div className="flex items-center justify-between gap-1.5">
                <button
                  type="button"
                  disabled={activeSceneIdx <= 0}
                  onClick={() => {
                    const prevIdx = Math.max(0, activeSceneIdx - 1);
                    const target = project.scenes[prevIdx];
                    stopPlayback();
                    setActiveSceneIdx(prevIdx);
                    setSelectedElementId(null);
                    if (target) setSceneTimeSec(target.durationSeconds);
                  }}
                  className="flex-1 py-1.5 px-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-orange-500 text-[11px] font-bold disabled:opacity-40"
                >
                  ← Cena Anterior
                </button>
                <button
                  type="button"
                  disabled={activeSceneIdx >= project.scenes.length - 1}
                  onClick={() => {
                    const nextIdx = Math.min(project.scenes.length - 1, activeSceneIdx + 1);
                    const target = project.scenes[nextIdx];
                    stopPlayback();
                    setActiveSceneIdx(nextIdx);
                    setSelectedElementId(null);
                    if (target) setSceneTimeSec(target.durationSeconds);
                  }}
                  className="flex-1 py-1.5 px-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-orange-500 text-[11px] font-bold disabled:opacity-40"
                >
                  Cena Seguinte →
                </button>
              </div>
              <div className="space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
                {project.scenes.map((sc, idx) => (
                  <div
                    key={sc.id}
                    draggable
                    onDragStart={() => setDragSceneIdx(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragSceneIdx !== null && dragSceneIdx !== idx) {
                        mutateProject((p) => reorderScenesV2(p, dragSceneIdx, idx));
                        setActiveSceneIdx(idx);
                      }
                      setDragSceneIdx(null);
                    }}
                    onClick={() => {
                      stopPlayback();
                      setActiveSceneIdx(idx);
                      setSelectedElementId(null);
                      setSceneTimeSec(sc.durationSeconds);
                    }}
                    className={`p-2.5 rounded-xl border cursor-pointer flex items-center gap-2 transition ${
                      activeSceneIdx === idx
                        ? 'border-orange-500 bg-orange-50/70 dark:bg-orange-950/30'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-400'
                    }`}
                  >
                    <GripVertical className="w-3.5 h-3.5 text-slate-400 cursor-grab shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold truncate">
                        {sc.sceneNumber}. {sc.title}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {sc.elements.length} elem. • {sc.durationSeconds}s
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        mutateProject((p) => duplicateSceneV2(p, sc.id));
                      }}
                      className="p-1 hover:text-orange-600"
                      title="Duplicar"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={project.scenes.length <= 1}
                      onClick={(e) => {
                        e.stopPropagation();
                        mutateProject((p) => deleteSceneV2(p, sc.id));
                        setActiveSceneIdx(Math.max(0, idx - 1));
                      }}
                      className="p-1 hover:text-rose-500 disabled:opacity-30"
                      title="Eliminar"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 2: ELEMENTS LIBRARY */}
          {leftTab === 'elements' && (
            <div className="space-y-3 max-h-[450px] overflow-y-auto pr-1 text-xs">
              <div>
                <span className="text-[10px] font-black uppercase text-slate-500 block mb-1.5">
                  Textos, Setas &amp; Diagramas
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { k: 'text' as const, label: '+ Texto / Legenda' },
                    { k: 'arrow' as const, label: '+ Seta de Fluxo' },
                    { k: 'chart' as const, label: '+ Gráfico Barras' },
                    { k: 'flowchart' as const, label: '+ Fluxograma' },
                    { k: 'circle' as const, label: '+ Círculo' },
                  ].map((b) => (
                    <button
                      key={b.k}
                      type="button"
                      onClick={() => handleAddPrimitive(b.k)}
                      className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-orange-500 text-left text-[11px] font-bold"
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="text-[10px] font-black uppercase text-slate-500 block mb-1.5">
                  Ilustrações Vetoriais &amp; Personagens ({VECTOR_ASSET_LIST.length})
                </span>
                <div className="space-y-1.5 mb-2">
                  <select
                    value={assetNicheFilter}
                    onChange={(e) => setAssetNicheFilter(e.target.value as 'ALL' | VectorNiche)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-bold"
                  >
                    <option value="ALL">✨ Todos os Nichos ({VECTOR_ASSET_LIST.length})</option>
                    {(Object.keys(VECTOR_NICHE_META) as VectorNiche[]).map((nicheKey) => {
                      const count = VECTOR_ASSET_LIST.filter((a) => a.niche === nicheKey).length;
                      if (count === 0) return null;
                      const meta = VECTOR_NICHE_META[nicheKey];
                      return (
                        <option key={nicheKey} value={nicheKey}>
                          {meta.emoji} {meta.label} ({count})
                        </option>
                      );
                    })}
                  </select>
                  <input
                    type="text"
                    value={assetSearch}
                    onChange={(e) => setAssetSearch(e.target.value)}
                    placeholder="Pesquisar desenho (ex.: bolo, treino, funil, lei)..."
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-1.5 max-h-[260px] overflow-y-auto pr-0.5">
                  {filteredVectorAssets.map((asset) => (
                    <button
                      key={asset.key}
                      type="button"
                      onClick={() =>
                        handleAddVectorAsset(asset.key, asset.label, asset.category === 'character')
                      }
                      className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-orange-500 text-left text-[11px] font-semibold truncate"
                      title={asset.label}
                    >
                      + {asset.label}
                    </button>
                  ))}
                  {filteredVectorAssets.length === 0 && (
                    <p className="col-span-2 text-center text-[11px] text-slate-400 py-3">
                      Nenhuma ilustração encontrada para &ldquo;{assetSearch}&rdquo;.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: 8 VISUAL STYLES & CUSTOMIZATION */}
          {leftTab === 'styles' && (
            <div className="space-y-3 max-h-[450px] overflow-y-auto pr-1 text-xs">
              <div>
                <label className="block font-bold text-slate-500 mb-1">8 Estilos Visuais</label>
                <div className="space-y-1">
                  {WHITEBOARD_STYLE_LIST.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => mutateProject((p) => applyVisualStyleToProject(p, st.id))}
                      className={`w-full p-2 rounded-xl border text-left transition ${
                        project.style.styleId === st.id
                          ? 'border-orange-600 bg-orange-50/70 dark:bg-orange-950/30 font-bold'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <div className="text-xs">{st.name}</div>
                      <div className="text-[10px] text-slate-500 line-clamp-1">{st.tagline}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Fundo</label>
                  <input
                    type="color"
                    value={project.style.backgroundColor}
                    onChange={(e) =>
                      mutateProject((p) => ({
                        ...p,
                        style: { ...p.style, backgroundColor: e.target.value },
                      }))
                    }
                    className="w-full h-8 rounded border cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Marcador</label>
                  <input
                    type="color"
                    value={project.style.markerColor}
                    onChange={(e) =>
                      mutateProject((p) => ({
                        ...p,
                        style: { ...p.style, markerColor: e.target.value },
                      }))
                    }
                    className="w-full h-8 rounded border cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Destaque</label>
                  <input
                    type="color"
                    value={project.style.accentColor}
                    onChange={(e) =>
                      mutateProject((p) => ({
                        ...p,
                        style: { ...p.style, accentColor: e.target.value },
                      }))
                    }
                    className="w-full h-8 rounded border cursor-pointer"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-500 mb-1">Estilo da Mão</label>
                <select
                  value={project.style.handStyle}
                  onChange={(e) =>
                    mutateProject((p) => ({
                      ...p,
                      style: { ...p.style, handStyle: e.target.value as HandStyle },
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-bold"
                >
                  <option value="REALISTIC_HAND">✋ Mão Realista 3D (Fotográfica)</option>
                  <option value="AI_HOLOGRAM_LASER">⚡ Feixe Laser Holográfico IA (Faíscas)</option>
                  <option value="GOLD_QUILL">🖋️ Pena Caligráfica Dourada 24K</option>
                  <option value="CLASSIC_HAND">Mão Clássica com Marcador</option>
                  <option value="ILLUSTRATED_HAND">Mão Ilustrada</option>
                  <option value="TECH_PEN">Caneta Técnica</option>
                  <option value="NONE">Sem Mão (Desenho Progressivo)</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-500 mb-1">🎨 Superfície do Quadro</label>
                <select
                  value={project.style.boardSurface || 'WHITEBOARD'}
                  onChange={(e) =>
                    mutateProject((p) => ({
                      ...p,
                      style: { ...p.style, boardSurface: e.target.value as BoardSurface },
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-bold"
                >
                  <option value="WHITEBOARD">⬜ Quadro Branco Clássico</option>
                  <option value="CHALKBOARD">🟩 Quadro Negro de Giz (Chalkboard)</option>
                  <option value="GLASSBOARD">🌌 Vidro Futurista (Glassboard Neon)</option>
                  <option value="KRAFT_PAPER">📜 Papel Kraft / Caderno Editorial</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-500 mb-1">🎬 Estilo de Legendas Sincronizadas</label>
                <select
                  value={project.style.subtitleStyle || 'VIRAL_REELS'}
                  onChange={(e) =>
                    mutateProject((p) => ({
                      ...p,
                      style: { ...p.style, subtitleStyle: e.target.value as SubtitleStyle },
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-bold"
                >
                  <option value="VIRAL_REELS">🔥 Viral Reels / CapCut (Palavra Destacada)</option>
                  <option value="EDUCATIONAL">🎓 Educativo (Barra Limpa)</option>
                  <option value="CLASSIC">✨ Clássico Amarelo (Cinema)</option>
                  <option value="NONE">🚫 Sem Legendas</option>
                </select>
              </div>

              <label className="flex items-center gap-2 text-xs font-bold cursor-pointer p-2 rounded-xl bg-orange-50/70 dark:bg-orange-950/30 border border-orange-200 dark:border-orange-900/50">
                <input
                  type="checkbox"
                  checked={project.style.cinematicCamera !== false}
                  onChange={(e) =>
                    mutateProject((p) => ({
                      ...p,
                      style: { ...p.style, cinematicCamera: e.target.checked },
                    }))
                  }
                  className="accent-orange-600"
                />
                <span>🎥 Câmara Cinemática (Pan &amp; Zoom Auto)</span>
              </label>

              <div>
                <label className="block font-bold text-slate-500 mb-1">🖼️ Marca d&apos;Água / Logótipo (canto)</label>
                <input
                  type="text"
                  maxLength={60}
                  value={project.style.watermarkText || ''}
                  onChange={(e) =>
                    mutateProject((p) => ({
                      ...p,
                      style: { ...p.style, watermarkText: e.target.value },
                    }))
                  }
                  placeholder="Ex: VIRALBOOK IA • HOT-M"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-500 mb-1">
                  Espessura do Traço ({project.style.strokeWidth}px)
                </label>
                <input
                  type="range"
                  min={1.5}
                  max={8}
                  step={0.5}
                  value={project.style.strokeWidth}
                  onChange={(e) =>
                    mutateProject((p) => ({
                      ...p,
                      style: { ...p.style, strokeWidth: Number(e.target.value) },
                    }))
                  }
                  className="w-full accent-orange-600"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-500 mb-1">
                  Velocidade do Desenho ({project.style.drawSpeed.toFixed(1)}×)
                </label>
                <input
                  type="range"
                  min={0.5}
                  max={2.0}
                  step={0.1}
                  value={project.style.drawSpeed}
                  onChange={(e) =>
                    mutateProject((p) => ({
                      ...p,
                      style: { ...p.style, drawSpeed: Number(e.target.value) },
                    }))
                  }
                  className="w-full accent-orange-600"
                />
              </div>
            </div>
          )}

          {/* TAB 4: AUDIO, VOICE, MIC RECORDING, MUSIC & SFX (FASE 5) */}
          {leftTab === 'audio' && (
            <div className="space-y-3 max-h-[470px] overflow-y-auto pr-1 text-xs">
              <label className="inline-flex items-center gap-2 font-bold">
                <input
                  type="checkbox"
                  checked={project.audio.voiceEnabled}
                  onChange={(e) =>
                    mutateProject((p) => ({
                      ...p,
                      audio: { ...p.audio, voiceEnabled: e.target.checked },
                    }))
                  }
                />
                Ativar Narração por Voz
              </label>

              {/* STUDIO NEURAL HD VOICE (MP3 + EMBEDDED IN MP4) */}
              <div className="p-2.5 rounded-xl bg-orange-50/80 dark:bg-orange-950/30 border border-orange-200 dark:border-orange-800 space-y-2">
                <div className="font-black text-[11px] text-orange-800 dark:text-orange-200">
                  🎙️ Voz Neural HD de Estúdio (Incluída no MP4)
                </div>
                <select
                  value={neuralVoiceId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setNeuralVoiceId(nextId);
                    savePreferredHotmVoiceId(nextId);
                    const matched = NEURAL_VOICE_PRESETS.find((v) => v.id === nextId);
                    if (matched) {
                      mutateProject((p) => ({
                        ...p,
                        audio: { ...p.audio, voiceLocale: matched.locale },
                      }));
                    }
                  }}
                  className="w-full rounded-lg border border-orange-300 dark:border-orange-700 bg-white dark:bg-slate-950 px-2 py-1.5 text-[11px] font-bold"
                >
                  <optgroup label="🇦🇴 Português de Angola (Preferência)">
                    {NEURAL_VOICE_PRESETS.filter((v) => v.group === 'ANGOLA').map((v) => (
                      <option key={v.id} value={v.id}>{v.label}</option>
                    ))}
                  </optgroup>
                  <optgroup label="🇵🇹 Português de Portugal">
                    {NEURAL_VOICE_PRESETS.filter((v) => v.group === 'PORTUGAL').map((v) => (
                      <option key={v.id} value={v.id}>{v.label}</option>
                    ))}
                  </optgroup>
                  <optgroup label="🇧🇷 Português do Brasil">
                    {NEURAL_VOICE_PRESETS.filter((v) => v.group === 'BRASIL').map((v) => (
                      <option key={v.id} value={v.id}>{v.label}</option>
                    ))}
                  </optgroup>
                  <optgroup label="🌍 Outros Idiomas">
                    {NEURAL_VOICE_PRESETS.filter((v) => v.group === 'OUTROS').map((v) => (
                      <option key={v.id} value={v.id}>{v.label}</option>
                    ))}
                  </optgroup>
                </select>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    disabled={isTestingVoice}
                    onClick={() => void handleTestNeuralVoice()}
                    className="py-1.5 px-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-300 text-[11px] font-black disabled:opacity-50 whitespace-nowrap"
                    title="Ouvir amostra desta voz HD antes de gerar"
                  >
                    {isTestingVoice ? '⏳...' : '🎧 Testar'}
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(ttsProgress)}
                    onClick={() => void handleSynthesizeNeuralVoice('ALL')}
                    className="flex-1 py-1.5 px-2 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-[11px] font-black disabled:opacity-50"
                  >
                    {ttsProgress ? 'A gerar...' : 'Gerar Todas'}
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(ttsProgress) || !activeScene}
                    onClick={() => void handleSynthesizeNeuralVoice('CURRENT')}
                    className="py-1.5 px-2.5 rounded-lg border border-orange-400 text-orange-700 dark:text-orange-200 text-[11px] font-bold disabled:opacity-50"
                  >
                    Cena Atual
                  </button>
                </div>
                {ttsProgress && (
                  <div className="text-[10px] font-bold text-orange-700 dark:text-orange-300">
                    {ttsProgress}
                  </div>
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-500 mb-1">Idioma / Sotaque</label>
                <select
                  value={project.audio.voiceLocale}
                  onChange={(e) => {
                    const nextLocale = e.target.value as VoiceLocale;
                    setNeuralVoiceId(getDefaultNeuralVoiceId(nextLocale));
                    mutateProject((p) => ({
                      ...p,
                      audio: {
                        ...p.audio,
                        voiceLocale: nextLocale,
                        voiceName: undefined,
                      },
                    }));
                  }}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-bold"
                >
                  {(Object.keys(VOICE_LOCALE_LABELS) as VoiceLocale[]).map((loc) => (
                    <option key={loc} value={loc}>
                      {VOICE_LOCALE_LABELS[loc]}
                    </option>
                  ))}
                </select>
              </div>

              {availableVoices.length > 0 && (
                <div>
                  <label className="block font-bold text-slate-500 mb-1">
                    Voz do Sistema ({availableVoices.length})
                  </label>
                  <select
                    value={project.audio.voiceName || ''}
                    onChange={(e) =>
                      mutateProject((p) => ({
                        ...p,
                        audio: { ...p.audio, voiceName: e.target.value || undefined },
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                  >
                    <option value="">Automática (melhor correspondência)</option>
                    {availableVoices.slice(0, 25).map((v) => (
                      <option key={`${v.name}-${v.lang}`} value={v.name}>
                        {v.name} ({v.lang})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-slate-500 mb-1">
                    Velocidade ({project.audio.voiceRate.toFixed(1)}×)
                  </label>
                  <input
                    type="range"
                    min={0.7}
                    max={1.4}
                    step={0.1}
                    value={project.audio.voiceRate}
                    onChange={(e) =>
                      mutateProject((p) => ({
                        ...p,
                        audio: { ...p.audio, voiceRate: Number(e.target.value) },
                      }))
                    }
                    className="w-full accent-orange-600"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-500 mb-1">
                    Entonação ({project.audio.voicePitch.toFixed(2)})
                  </label>
                  <input
                    type="range"
                    min={0.8}
                    max={1.2}
                    step={0.05}
                    value={project.audio.voicePitch}
                    onChange={(e) =>
                      mutateProject((p) => ({
                        ...p,
                        audio: { ...p.audio, voicePitch: Number(e.target.value) },
                      }))
                    }
                    className="w-full accent-orange-600"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-500 mb-1">
                  Pausa entre Cenas ({project.audio.pauseBetweenScenesMs}ms)
                </label>
                <input
                  type="range"
                  min={0}
                  max={2000}
                  step={50}
                  value={project.audio.pauseBetweenScenesMs}
                  onChange={(e) =>
                    mutateProject((p) => ({
                      ...p,
                      audio: { ...p.audio, pauseBetweenScenesMs: Number(e.target.value) },
                    }))
                  }
                  className="w-full accent-orange-600"
                />
              </div>

              {/* Per-Scene Custom Voice Import & Mic Recording */}
              {activeScene && (
                <div className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="font-bold text-[11px]">
                    Narração Própria — Cena {activeScene.sceneNumber}
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => void toggleMicRecording()}
                      className={`flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-[11px] font-bold ${
                        isRecordingVoice
                          ? 'bg-rose-600 text-white animate-pulse'
                          : 'bg-slate-900 text-white hover:bg-slate-800'
                      }`}
                    >
                      {isRecordingVoice ? (
                        <>
                          <Square className="w-3 h-3" /> Parar
                        </>
                      ) : (
                        <>
                          <Mic className="w-3 h-3" /> Gravar Voz
                        </>
                      )}
                    </button>
                    <label className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-bold cursor-pointer hover:border-orange-500">
                      <Upload className="w-3 h-3" /> Importar
                      <input
                        type="file"
                        accept="audio/*"
                        onChange={handleCustomSceneAudioUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                  {activeScene.customAudioDataUrl && (
                    <div className="flex items-center justify-between text-[10px] text-emerald-600 font-bold">
                      <span>✓ Áudio próprio ativo nesta cena</span>
                      <button
                        type="button"
                        onClick={() =>
                          mutateProject((p) => ({
                            ...p,
                            scenes: p.scenes.map((s) =>
                              s.id === activeScene.id ? { ...s, customAudioDataUrl: undefined } : s
                            ),
                          }))
                        }
                        className="text-rose-500 underline"
                      >
                        Remover
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-500 mb-1">Música de Fundo</label>
                <select
                  value={project.audio.backgroundMusicTrack}
                  onChange={(e) =>
                    mutateProject((p) => ({
                      ...p,
                      audio: { ...p.audio, backgroundMusicTrack: e.target.value as BackgroundMusicTrack },
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-bold"
                >
                  {MUSIC_TRACK_CATALOG.map((track) => (
                    <option key={track.id} value={track.id}>
                      {track.label}
                    </option>
                  ))}
                </select>
                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <span className="text-[10px] text-slate-500">
                    Volume ({Math.round(project.audio.backgroundMusicVolume * 100)}%)
                  </span>
                  <label className="text-[10px] font-bold text-orange-600 cursor-pointer hover:underline">
                    + Carregar MP3/WAV
                    <input
                      type="file"
                      accept="audio/*"
                      onChange={handleCustomMusicUpload}
                      className="hidden"
                    />
                  </label>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={project.audio.backgroundMusicVolume}
                  onChange={(e) =>
                    mutateProject((p) => ({
                      ...p,
                      audio: { ...p.audio, backgroundMusicVolume: Number(e.target.value) },
                    }))
                  }
                  className="w-full accent-orange-600"
                />
              </div>

              <div className="space-y-1.5 pt-1 border-t border-slate-200 dark:border-slate-800">
                <label className="flex items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={project.audio.markerSfxEnabled}
                    onChange={(e) =>
                      mutateProject((p) => ({
                        ...p,
                        audio: { ...p.audio, markerSfxEnabled: e.target.checked },
                      }))
                    }
                  />
                  Efeito Sonoro de Marcador ({Math.round(project.audio.markerSfxVolume * 100)}%)
                </label>
                {project.audio.markerSfxEnabled && (
                  <input
                    type="range"
                    min={0.05}
                    max={1}
                    step={0.05}
                    value={project.audio.markerSfxVolume}
                    onChange={(e) =>
                      mutateProject((p) => ({
                        ...p,
                        audio: { ...p.audio, markerSfxVolume: Number(e.target.value) },
                      }))
                    }
                    className="w-full accent-orange-600"
                  />
                )}
                <label className="flex items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={project.audio.transitionSfxEnabled}
                    onChange={(e) =>
                      mutateProject((p) => ({
                        ...p,
                        audio: { ...p.audio, transitionSfxEnabled: e.target.checked },
                      }))
                    }
                  />
                  Som Suave nas Transições de Cena
                </label>
                <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={project.audio.autoDuckingEnabled !== false}
                    onChange={(e) =>
                      mutateProject((p) => ({
                        ...p,
                        audio: { ...p.audio, autoDuckingEnabled: e.target.checked },
                      }))
                    }
                    className="accent-orange-600"
                  />
                  🎚️ Auto-Ducking (baixa música quando a voz fala)
                </label>
              </div>
            </div>
          )}
        </aside>

        {/* CENTER AREA: INTERACTIVE WHITEBOARD CANVAS */}
        <section className="lg:col-span-8 xl:col-span-9 space-y-3">
          {/* 🎬 Barra Rápida PRO (sempre visível acima do quadro) */}
          <div className={`p-2.5 rounded-2xl border flex flex-wrap items-center gap-2 text-[11px] ${panelClass}`}>
            <span className="px-2 py-1 rounded-lg bg-gradient-to-r from-orange-600 to-amber-500 text-white font-black text-[10px] uppercase tracking-wide">
              ✨ PRO
            </span>
            <select
              value={project.style.handStyle}
              onChange={(e) =>
                mutateProject((p) => ({
                  ...p,
                  style: { ...p.style, handStyle: e.target.value as HandStyle },
                }))
              }
              title="Estilo da Mão / Laser"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-[11px] font-bold"
            >
              <option value="REALISTIC_HAND">✋ Mão Realista 3D</option>
              <option value="AI_HOLOGRAM_LASER">⚡ Laser Holográfico IA</option>
              <option value="GOLD_QUILL">🖋️ Pena Dourada 24K</option>
              <option value="CLASSIC_HAND">🖊️ Mão Clássica</option>
              <option value="ILLUSTRATED_HAND">🎨 Mão Ilustrada</option>
              <option value="TECH_PEN">📐 Caneta Técnica</option>
              <option value="NONE">✨ Sem Mão</option>
            </select>

            <select
              value={project.style.boardSurface || 'WHITEBOARD'}
              onChange={(e) =>
                mutateProject((p) => ({
                  ...p,
                  style: { ...p.style, boardSurface: e.target.value as BoardSurface },
                }))
              }
              title="Superfície do Quadro"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-[11px] font-bold"
            >
              <option value="WHITEBOARD">⬜ Quadro Branco</option>
              <option value="CHALKBOARD">🟩 Quadro Negro Giz</option>
              <option value="GLASSBOARD">🌌 Vidro Neon</option>
              <option value="KRAFT_PAPER">📜 Papel Kraft</option>
            </select>

            <select
              value={project.style.subtitleStyle || 'VIRAL_REELS'}
              onChange={(e) =>
                mutateProject((p) => ({
                  ...p,
                  style: { ...p.style, subtitleStyle: e.target.value as SubtitleStyle },
                }))
              }
              title="Estilo das Legendas"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-[11px] font-bold"
            >
              <option value="VIRAL_REELS">🔥 Legendas Reels</option>
              <option value="EDUCATIONAL">🎓 Legendas Educativas</option>
              <option value="CLASSIC">✨ Legendas Clássicas</option>
              <option value="NONE">🚫 Sem Legendas</option>
            </select>

            <button
              type="button"
              onClick={() =>
                mutateProject((p) => ({
                  ...p,
                  style: { ...p.style, cinematicCamera: p.style.cinematicCamera === false },
                }))
              }
              className={`px-2.5 py-1 rounded-lg font-black border transition ${
                project.style.cinematicCamera !== false
                  ? 'bg-emerald-600 text-white border-emerald-500'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700'
              }`}
              title="Activar/Desactivar Câmara Cinemática Pan & Zoom"
            >
              🎥 Câmara {project.style.cinematicCamera !== false ? 'ON' : 'OFF'}
            </button>

            <input
              type="text"
              maxLength={40}
              value={project.style.watermarkText || ''}
              onChange={(e) =>
                mutateProject((p) => ({
                  ...p,
                  style: { ...p.style, watermarkText: e.target.value },
                }))
              }
              placeholder="🖼️ Marca d'água..."
              className="flex-1 min-w-[120px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-[11px]"
            />
          </div>

          <div className="rounded-2xl overflow-hidden border border-slate-300 dark:border-slate-700 bg-white shadow-inner relative">
            <canvas
              ref={canvasRef}
              width={previewDims.width}
              height={previewDims.height}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              className="w-full h-auto block cursor-crosshair select-none touch-none"
            />
          </div>

          {/* Playback & Scrub Controls */}
          {activeScene && (
            <div className={`p-3 rounded-2xl border flex flex-wrap items-center gap-3 ${panelClass}`}>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    stopPlayback();
                    setSceneTimeSec(0);
                  }}
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-700"
                  title="Início da cena"
                >
                  <SkipBack className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => (isPlaying ? stopPlayback() : playFromScene(activeSceneIdx, false))}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold"
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {isPlaying ? 'Pausar' : 'Reproduzir Cena'}
                </button>
                <button
                  type="button"
                  onClick={() => playFromScene(0, true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
                >
                  <Play className="w-3.5 h-3.5" /> Tudo
                </button>
              </div>

              <div className="flex-1 flex items-center gap-2 min-w-[180px]">
                <span className="text-[11px] font-mono w-10 text-right">{sceneTimeSec.toFixed(1)}s</span>
                <input
                  type="range"
                  min={0}
                  max={activeScene.durationSeconds}
                  step={0.05}
                  value={sceneTimeSec}
                  onChange={(e) => {
                    stopPlayback();
                    setSceneTimeSec(Number(e.target.value));
                  }}
                  className="flex-1 accent-orange-600"
                />
                <span className="text-[11px] font-mono w-10">{activeScene.durationSeconds}s</span>
              </div>

              <select
                value={playbackSpeed}
                onChange={(e) => setPlaybackSpeed(Number(e.target.value))}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 text-xs font-bold"
              >
                <option value={0.75}>0.75×</option>
                <option value={1}>1.0×</option>
                <option value={1.5}>1.5×</option>
                <option value={2}>2.0×</option>
              </select>
            </div>
          )}

          {/* Selected Element Quick Inspector */}
          {activeScene && selectedElement && (
            <div className={`p-3.5 rounded-2xl border grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end text-xs ${panelClass}`}>
              <div className="col-span-2">
                <label className="block text-[10px] font-bold text-slate-500 mb-1">
                  Texto / Legenda ({selectedElement.label})
                </label>
                <input
                  type="text"
                  value={selectedElement.text || ''}
                  onChange={(e) =>
                    mutateProject((p) =>
                      updateElementInScene(p, activeScene.id, selectedElement.id, {
                        text: e.target.value,
                      })
                    )
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1">Largura</label>
                <input
                  type="number"
                  min={40}
                  max={1800}
                  value={selectedElement.width}
                  onChange={(e) =>
                    mutateProject((p) =>
                      updateElementInScene(p, activeScene.id, selectedElement.id, {
                        width: Math.max(40, Number(e.target.value) || 200),
                      })
                    )
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1">Início (s)</label>
                <input
                  type="number"
                  step={0.1}
                  min={0}
                  max={activeScene.durationSeconds}
                  value={selectedElement.startTimeSec}
                  onChange={(e) =>
                    mutateProject((p) =>
                      updateElementInScene(p, activeScene.id, selectedElement.id, {
                        startTimeSec: Math.max(0, Number(e.target.value) || 0),
                      })
                    )
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1">Duração (s)</label>
                <input
                  type="number"
                  step={0.1}
                  min={0.3}
                  max={20}
                  value={selectedElement.durationSec}
                  onChange={(e) =>
                    mutateProject((p) =>
                      updateElementInScene(p, activeScene.id, selectedElement.id, {
                        durationSec: Math.max(0.3, Number(e.target.value) || 1),
                      })
                    )
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2 py-1.5 text-xs"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  mutateProject((p) => deleteElementFromScene(p, activeScene.id, selectedElement.id));
                  setSelectedElementId(null);
                }}
                className="py-1.5 px-3 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold text-xs inline-flex items-center justify-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" /> Apagar
              </button>
            </div>
          )}
        </section>
      </div>

      {/* BOTTOM PANEL: MULTI-TRACK TIMELINE */}
      {activeScene && (
        <section className={`mx-4 mb-4 p-4 rounded-2xl border space-y-3 ${panelClass}`}>
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="text-xs font-black uppercase tracking-wider text-slate-500 flex items-center gap-2">
              <RefreshCw className="w-3.5 h-3.5 text-orange-600" />
              Timeline Multi-Faixas — Cena {activeScene.sceneNumber} ({activeScene.durationSeconds}s)
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                disabled={Boolean(ttsProgress)}
                onClick={() => void handleSynthesizeNeuralVoice('ALL')}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-[11px] font-black disabled:opacity-50"
              >
                <Volume2 className="w-3 h-3" /> {ttsProgress || 'Gerar Voz Neural HD'}
              </button>
              <button
                type="button"
                onClick={() => mutateProject((p) => autoSyncSceneElementsTiming(p, activeScene.id))}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold"
              >
                <Wand2 className="w-3 h-3" /> Sincronizar Cena
              </button>
              <button
                type="button"
                onClick={() => {
                  mutateProject((p) => syncProjectNarrationAndDrawing(p));
                  setSuccess('✨ Todas as cenas, desenhos e narrações foram sincronizados automaticamente!');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold"
              >
                <RefreshCw className="w-3 h-3" /> Sincronizar Projeto Inteiro
              </button>
            </div>
          </div>

          {/* Track 1: Animation Elements */}
          <div className="space-y-1.5">
            <span className="text-[10px] font-bold uppercase text-slate-400">
              Faixa 1 — Animação &amp; Desenhos ({activeScene.elements.length} elementos)
            </span>
            <div className="relative h-14 rounded-xl bg-slate-100 dark:bg-slate-800/80 overflow-x-auto p-1.5 flex items-center gap-1">
              {activeScene.elements.map((el) => {
                const leftPct = (el.startTimeSec / Math.max(1, activeScene.durationSeconds)) * 100;
                const widthPct = Math.max(
                  6,
                  (el.durationSec / Math.max(1, activeScene.durationSeconds)) * 100
                );
                return (
                  <button
                    key={el.id}
                    type="button"
                    onClick={() => {
                      setSelectedElementId(el.id);
                      setSceneTimeSec(Math.min(activeScene.durationSeconds, el.startTimeSec + el.durationSec * 0.7));
                    }}
                    style={{
                      left: `${Math.min(92, leftPct)}%`,
                      width: `${Math.min(100 - leftPct, widthPct)}%`,
                    }}
                    className={`absolute top-2 bottom-2 rounded-lg px-2 text-[10px] font-bold truncate transition border ${
                      selectedElementId === el.id
                        ? 'bg-orange-600 text-white border-orange-700 z-10'
                        : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:border-orange-400'
                    }`}
                    title={`${el.label} (${el.startTimeSec}s → ${(el.startTimeSec + el.durationSec).toFixed(1)}s)`}
                  >
                    {el.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Track 2: Narration Script + Track 3/4 Indicators */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
            <div className="md:col-span-8">
              <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                Faixa 2 — Narração Sincronizada ({project.audio.voiceLocale})
              </label>
              <textarea
                rows={2}
                value={activeScene.narration}
                onChange={(e) => {
                  const val = e.target.value;
                  mutateProject((p) => ({
                    ...p,
                    scenes: p.scenes.map((s) =>
                      s.id === activeScene.id ? { ...s, narration: val, subtitleText: val } : s
                    ),
                  }));
                }}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-xs"
              />
            </div>
            <div className="md:col-span-4 space-y-1.5">
              <div className="p-2 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold">
                🎵 Faixa 3 (Música): <strong>{project.audio.backgroundMusicTrack}</strong>
              </div>
              <div className="p-2 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 text-[11px] font-semibold">
                🔊 Faixa 4 (SFX): <strong>{project.audio.markerSfxEnabled ? 'Marcador + Transições' : 'Desligado'}</strong>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
