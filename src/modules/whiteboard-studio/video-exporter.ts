import JSZip from 'jszip';
import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import {
  getExportPixelDimensions,
  type ExportResolution,
  type WhiteboardProjectV2,
  type WhiteboardSceneV2,
} from './types';
import { renderWhiteboardV2Frame } from './drawing-engine';
import { buildProjectSyncPlan, renderProjectAudioTrackPCM } from './audio-engine';

/**
 * WHITEBOARD STUDIO 2.0 — FASE 6
 * Deterministic Audiovisual Compositor & Real MP4 (720p / 1080p / 4K) Exporter
 */

export interface RenderJobSpec {
  width: number;
  height: number;
  fps: 30 | 60;
  totalDurationSec: number;
  totalFrames: number;
  videoBitrateBps: number;
  audioSampleRate: number;
  audioBitrateBps: number;
  videoCodec: string;
  estimatedSizeMb: number;
}

export interface ExportProgress {
  phase: 'PREPARING' | 'RENDERING_VIDEO' | 'ENCODING_AUDIO' | 'FINALIZING' | 'DONE';
  frame: number;
  totalFrames: number;
  percent: number;
  message: string;
}

export interface ExportVideoResult {
  blob: Blob;
  mimeType: string;
  fileExtension: 'mp4' | 'webm';
  engine: 'WEBCODECS_MP4' | 'MEDIARECORDER_FALLBACK';
  width: number;
  height: number;
  durationSec: number;
  totalFrames: number;
  sizeBytes: number;
}

/**
 * Ensures H.264 even pixel dimensions and computes optimal bitrates and codec profile.
 */
export function buildRenderJobSpec(
  project: WhiteboardProjectV2,
  overrideResolution?: ExportResolution
): RenderJobSpec {
  const resolution = overrideResolution || project.resolution || '1080p';
  const rawDims = getExportPixelDimensions(resolution, project.aspectRatio);
  const width = rawDims.width % 2 === 0 ? rawDims.width : rawDims.width + 1;
  const height = rawDims.height % 2 === 0 ? rawDims.height : rawDims.height + 1;
  const fps: 30 | 60 = project.fps === 60 ? 60 : 30;

  const plan = buildProjectSyncPlan(project);
  const totalDurationSec = Math.max(1, plan.totalDurationSec);
  const totalFrames = Math.max(1, Math.ceil(totalDurationSec * fps));

  const videoBitrateBps =
    resolution === '4k' ? 20_000_000 : resolution === '1080p' ? 8_500_000 : 4_500_000;
  const audioBitrateBps = 128_000;
  const audioSampleRate = 44100;
  const videoCodec = resolution === '4k' ? 'avc1.640033' : 'avc1.640028';

  const estimatedBytes = ((videoBitrateBps + audioBitrateBps) / 8) * totalDurationSec;
  const estimatedSizeMb = Number((estimatedBytes / (1024 * 1024)).toFixed(2));

  return {
    width,
    height,
    fps,
    totalDurationSec,
    totalFrames,
    videoBitrateBps,
    audioSampleRate,
    audioBitrateBps,
    videoCodec,
    estimatedSizeMb,
  };
}

/**
 * Resolves which scene and local scene timestamp correspond to a global video time `tSec`.
 */
export function resolveFrameSceneAtGlobalTime(
  project: WhiteboardProjectV2,
  globalTimeSec: number
): { scene: WhiteboardSceneV2; localTimeSec: number; sceneIndex: number } {
  const plan = buildProjectSyncPlan(project);
  const clamped = Math.max(0, globalTimeSec);

  for (let i = 0; i < plan.scenes.length; i++) {
    const entry = plan.scenes[i]!;
    const windowEnd = entry.globalEndSec + entry.pauseAfterSec;
    if (clamped <= windowEnd || i === plan.scenes.length - 1) {
      const scene = project.scenes[i]!;
      const localTimeSec = Math.min(scene.durationSeconds, Math.max(0, clamped - entry.globalStartSec));
      return { scene, localTimeSec, sceneIndex: i };
    }
  }

  const fallbackScene = project.scenes[0]!;
  return { scene: fallbackScene, localTimeSec: 0, sceneIndex: 0 };
}

/**
 * Mixes any custom per-scene recorded/uploaded narration audio into the deterministic PCM buffer
 * using the browser's AudioContext.decodeAudioData when available.
 */
async function overlayCustomSceneAudiosOntoPcm(
  project: WhiteboardProjectV2,
  left: Float32Array,
  right: Float32Array,
  sampleRate: number
): Promise<void> {
  const hasCustom = project.scenes.some((s) => Boolean(s.customAudioDataUrl));
  if (!hasCustom || typeof window === 'undefined') return;

  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return;

  const ctx = new Ctor({ sampleRate });
  const plan = buildProjectSyncPlan(project);

  try {
    for (let i = 0; i < project.scenes.length; i++) {
      const scene = project.scenes[i]!;
      const entry = plan.scenes[i]!;
      if (!scene.customAudioDataUrl) continue;

      try {
        const res = await fetch(scene.customAudioDataUrl);
        const arrBuf = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arrBuf);
        const srcL = decoded.getChannelData(0);
        const srcR = decoded.numberOfChannels > 1 ? decoded.getChannelData(1) : srcL;

        const startIdx = Math.floor(entry.globalStartSec * sampleRate);
        const maxLen = Math.min(
          srcL.length,
          Math.floor(entry.durationSec * sampleRate),
          left.length - startIdx
        );

        for (let k = 0; k < maxLen; k++) {
          const idx = startIdx + k;
          left[idx] = Math.max(-0.98, Math.min(0.98, (left[idx] ?? 0) + (srcL[k] ?? 0) * 0.92));
          right[idx] = Math.max(-0.98, Math.min(0.98, (right[idx] ?? 0) + (srcR[k] ?? 0) * 0.92));
        }
      } catch {
        // Ignore undecodable custom audio clip without aborting export
      }
    }
  } finally {
    await ctx.close().catch(() => {});
  }
}

/**
 * Exports the full Whiteboard Studio 2.0 project into a real MP4 video with synchronized audio.
 * - Primary engine: Deterministic frame-by-frame WebCodecs H.264 + AAC muxed via `mp4-muxer`.
 * - Automatic fallback: Offscreen Canvas `MediaRecorder` when WebCodecs is unavailable.
 */
export async function exportWhiteboardToMp4(params: {
  project: WhiteboardProjectV2;
  resolution?: ExportResolution;
  showSubtitles?: boolean;
  onProgress?: (progress: ExportProgress) => void;
  signal?: AbortSignal;
}): Promise<ExportVideoResult> {
  const { project, resolution, showSubtitles = true, onProgress, signal } = params;
  const spec = buildRenderJobSpec(project, resolution);

  onProgress?.({
    phase: 'PREPARING',
    frame: 0,
    totalFrames: spec.totalFrames,
    percent: 2,
    message: `A preparar compositor ${spec.width}×${spec.height} @ ${spec.fps}fps...`,
  });

  const hasWebCodecs =
    typeof window !== 'undefined' &&
    typeof VideoEncoder !== 'undefined' &&
    typeof VideoFrame !== 'undefined';

  if (hasWebCodecs) {
    try {
      return await exportWithWebCodecsMp4({ project, spec, showSubtitles, onProgress, signal });
    } catch (err) {
      if (signal?.aborted) throw err;
      // Fall through cleanly to MediaRecorder fallback if H.264 codec unsupported on device
    }
  }

  return exportWithMediaRecorderFallback({ project, spec, showSubtitles, onProgress, signal });
}

async function exportWithWebCodecsMp4(params: {
  project: WhiteboardProjectV2;
  spec: RenderJobSpec;
  showSubtitles: boolean;
  onProgress?: (progress: ExportProgress) => void;
  signal?: AbortSignal;
}): Promise<ExportVideoResult> {
  const { project, spec, showSubtitles, onProgress, signal } = params;

  const canvas = document.createElement('canvas');
  canvas.width = spec.width;
  canvas.height = spec.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Contexto 2D indisponível para renderização.');

  // Check if AAC AudioEncoder is supported
  let enableAudioTrack = false;
  if (typeof AudioEncoder !== 'undefined' && typeof AudioData !== 'undefined') {
    try {
      const audioSupport = await AudioEncoder.isConfigSupported({
        codec: 'mp4a.40.2',
        numberOfChannels: 2,
        sampleRate: spec.audioSampleRate,
        bitrate: spec.audioBitrateBps,
      });
      enableAudioTrack = Boolean(audioSupport.supported);
    } catch {
      enableAudioTrack = false;
    }
  }

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: 'avc',
      width: spec.width,
      height: spec.height,
    },
    audio: enableAudioTrack
      ? {
          codec: 'aac',
          numberOfChannels: 2,
          sampleRate: spec.audioSampleRate,
        }
      : undefined,
    fastStart: 'in-memory',
  });

  let videoError: Error | null = null;
  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (err) => {
      videoError = err instanceof Error ? err : new Error(String(err));
    },
  });

  // Pick a supported H.264 profile (fallback to baseline/main if 4K high profile unavailable)
  const candidateCodecs = [spec.videoCodec, 'avc1.4d002a', 'avc1.420028'];
  let chosenCodec = spec.videoCodec;
  for (const codec of candidateCodecs) {
    const sup = await VideoEncoder.isConfigSupported({
      codec,
      width: spec.width,
      height: spec.height,
      bitrate: spec.videoBitrateBps,
      framerate: spec.fps,
    });
    if (sup.supported) {
      chosenCodec = codec;
      break;
    }
  }

  videoEncoder.configure({
    codec: chosenCodec,
    width: spec.width,
    height: spec.height,
    bitrate: spec.videoBitrateBps,
    framerate: spec.fps,
  });

  const frameDurationUs = Math.round(1_000_000 / spec.fps);

  // 1. Deterministic Frame-by-Frame Video Rendering
  for (let frameIdx = 0; frameIdx < spec.totalFrames; frameIdx++) {
    if (signal?.aborted) {
      videoEncoder.close();
      throw new Error('Exportação cancelada pelo utilizador.');
    }
    if (videoError) throw videoError;

    const globalSec = frameIdx / spec.fps;
    const { scene, localTimeSec } = resolveFrameSceneAtGlobalTime(project, globalSec);

    renderWhiteboardV2Frame({
      ctx,
      canvasWidth: spec.width,
      canvasHeight: spec.height,
      scene,
      sceneTimeSec: localTimeSec,
      totalScenes: project.scenes.length,
      style: project.style,
      selectedElementId: null,
      showSubtitles,
    });

    const videoFrame = new VideoFrame(canvas, {
      timestamp: frameIdx * frameDurationUs,
      duration: frameDurationUs,
    });

    const isKeyFrame = frameIdx % (spec.fps * 2) === 0;
    videoEncoder.encode(videoFrame, { keyFrame: isKeyFrame });
    videoFrame.close();

    // Prevent encoder queue backpressure and yield to UI for smooth progress bar
    if (videoEncoder.encodeQueueSize > 8 || frameIdx % 10 === 0) {
      const pct = Math.min(82, Math.round((frameIdx / spec.totalFrames) * 80) + 2);
      onProgress?.({
        phase: 'RENDERING_VIDEO',
        frame: frameIdx + 1,
        totalFrames: spec.totalFrames,
        percent: pct,
        message: `A renderizar frame ${frameIdx + 1} / ${spec.totalFrames} (${spec.width}×${spec.height})...`,
      });
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  await videoEncoder.flush();
  videoEncoder.close();

  // 2. Synchronized Audio Encoding (Music + Marker SFX + Transition SFX + Custom Voice)
  if (enableAudioTrack) {
    onProgress?.({
      phase: 'ENCODING_AUDIO',
      frame: spec.totalFrames,
      totalFrames: spec.totalFrames,
      percent: 88,
      message: 'A misturar e codificar faixa de áudio sincronizada (AAC)...',
    });

    const pcm = renderProjectAudioTrackPCM(project, spec.audioSampleRate);
    await overlayCustomSceneAudiosOntoPcm(project, pcm.left, pcm.right, spec.audioSampleRate);

    const audioEncoder = new AudioEncoder({
      output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
      error: () => {},
    });
    audioEncoder.configure({
      codec: 'mp4a.40.2',
      numberOfChannels: 2,
      sampleRate: spec.audioSampleRate,
      bitrate: spec.audioBitrateBps,
    });

    const chunkSize = 1024;
    const totalSamples = pcm.left.length;
    for (let offset = 0; offset < totalSamples; offset += chunkSize) {
      const len = Math.min(chunkSize, totalSamples - offset);
      const planar = new Float32Array(len * 2);
      planar.set(pcm.left.subarray(offset, offset + len), 0);
      planar.set(pcm.right.subarray(offset, offset + len), len);

      const audioData = new AudioData({
        format: 'f32-planar',
        sampleRate: spec.audioSampleRate,
        numberOfFrames: len,
        numberOfChannels: 2,
        timestamp: Math.round((offset / spec.audioSampleRate) * 1_000_000),
        data: planar,
      });
      audioEncoder.encode(audioData);
      audioData.close();
    }

    await audioEncoder.flush();
    audioEncoder.close();
  }

  onProgress?.({
    phase: 'FINALIZING',
    frame: spec.totalFrames,
    totalFrames: spec.totalFrames,
    percent: 97,
    message: 'A empacotar ficheiro MP4 final...',
  });

  muxer.finalize();
  const blob = new Blob([target.buffer], { type: 'video/mp4' });

  onProgress?.({
    phase: 'DONE',
    frame: spec.totalFrames,
    totalFrames: spec.totalFrames,
    percent: 100,
    message: `MP4 pronto (${(blob.size / (1024 * 1024)).toFixed(2)} MB)!`,
  });

  return {
    blob,
    mimeType: 'video/mp4',
    fileExtension: 'mp4',
    engine: 'WEBCODECS_MP4',
    width: spec.width,
    height: spec.height,
    durationSec: spec.totalDurationSec,
    totalFrames: spec.totalFrames,
    sizeBytes: blob.size,
  };
}

async function exportWithMediaRecorderFallback(params: {
  project: WhiteboardProjectV2;
  spec: RenderJobSpec;
  showSubtitles: boolean;
  onProgress?: (progress: ExportProgress) => void;
  signal?: AbortSignal;
}): Promise<ExportVideoResult> {
  const { project, spec, showSubtitles, onProgress, signal } = params;

  const canvas = document.createElement('canvas');
  canvas.width = spec.width;
  canvas.height = spec.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Contexto 2D indisponível.');

  const videoStream = canvas.captureStream(spec.fps);
  const preferredMimes = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
  const mimeType =
    preferredMimes.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) ||
    'video/webm';

  const recorder = new MediaRecorder(videoStream, {
    mimeType,
    videoBitsPerSecond: spec.videoBitrateBps,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  const donePromise = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
  });

  recorder.start();
  const startPerf = performance.now();

  await new Promise<void>((resolve, reject) => {
    const step = (now: number) => {
      if (signal?.aborted) {
        recorder.stop();
        reject(new Error('Exportação cancelada pelo utilizador.'));
        return;
      }
      const elapsedSec = (now - startPerf) / 1000;
      const frame = Math.min(spec.totalFrames, Math.floor(elapsedSec * spec.fps));
      const { scene, localTimeSec } = resolveFrameSceneAtGlobalTime(project, elapsedSec);

      renderWhiteboardV2Frame({
        ctx,
        canvasWidth: spec.width,
        canvasHeight: spec.height,
        scene,
        sceneTimeSec: localTimeSec,
        totalScenes: project.scenes.length,
        style: project.style,
        selectedElementId: null,
        showSubtitles,
      });

      onProgress?.({
        phase: 'RENDERING_VIDEO',
        frame,
        totalFrames: spec.totalFrames,
        percent: Math.min(95, Math.round((elapsedSec / spec.totalDurationSec) * 95)),
        message: `A gravar vídeo (${elapsedSec.toFixed(1)}s / ${spec.totalDurationSec.toFixed(1)}s)...`,
      });

      if (elapsedSec >= spec.totalDurationSec) {
        recorder.stop();
        resolve();
      } else {
        requestAnimationFrame(step);
      }
    };
    requestAnimationFrame(step);
  });

  const blob = await donePromise;
  const isMp4 = mimeType.includes('mp4');

  onProgress?.({
    phase: 'DONE',
    frame: spec.totalFrames,
    totalFrames: spec.totalFrames,
    percent: 100,
    message: 'Vídeo exportado com sucesso!',
  });

  return {
    blob,
    mimeType,
    fileExtension: isMp4 ? 'mp4' : 'webm',
    engine: 'MEDIARECORDER_FALLBACK',
    width: spec.width,
    height: spec.height,
    durationSec: spec.totalDurationSec,
    totalFrames: spec.totalFrames,
    sizeBytes: blob.size,
  };
}

/**
 * Exports all scenes as crisp full-resolution PNG images bundled into a ZIP archive.
 */
export async function exportAllScenesAsPngZip(
  project: WhiteboardProjectV2,
  resolution?: ExportResolution
): Promise<Blob> {
  const spec = buildRenderJobSpec(project, resolution);
  const canvas = document.createElement('canvas');
  canvas.width = spec.width;
  canvas.height = spec.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Contexto 2D indisponível.');

  const zip = new JSZip();
  for (const scene of project.scenes) {
    renderWhiteboardV2Frame({
      ctx,
      canvasWidth: spec.width,
      canvasHeight: spec.height,
      scene,
      sceneTimeSec: scene.durationSeconds,
      totalScenes: project.scenes.length,
      style: project.style,
      selectedElementId: null,
      showSubtitles: true,
    });
    const dataUrl = canvas.toDataURL('image/png');
    const base64 = dataUrl.split(',')[1] || '';
    const filename = `cena-${String(scene.sceneNumber).padStart(2, '0')}-${scene.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, '-')
      .slice(0, 32)}.png`;
    zip.file(filename, base64, { base64: true });
  }

  return zip.generateAsync({ type: 'blob' });
}
