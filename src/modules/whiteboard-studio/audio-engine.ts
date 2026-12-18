import type {
  BackgroundMusicTrack,
  VoiceLocale,
  WhiteboardAudioConfig,
  WhiteboardProjectV2,
  WhiteboardSceneV2,
} from './types';
import { syncProjectTimeline } from './adapter';
import { autoSyncSceneElementsTiming } from './editor-operations';
import { prepareTextForNaturalSpeech } from './speech-sanitizer';

/**
 * WHITEBOARD STUDIO 2.0 — FASE 5
 * Narration, Web Audio Mixer, Procedural Music/SFX & Intelligent Sync Engine
 */

export interface VoiceOption {
  name: string;
  lang: string;
  localService: boolean;
}

export interface TimeInterval {
  startSec: number;
  endSec: number;
}

export interface SceneSyncEntry {
  sceneId: string;
  sceneNumber: number;
  globalStartSec: number;
  globalEndSec: number;
  durationSec: number;
  pauseAfterSec: number;
  hasCustomAudio: boolean;
  estimatedSpeechSec: number;
  drawingIntervals: TimeInterval[];
}

export interface ProjectSyncPlan {
  totalDurationSec: number;
  scenes: SceneSyncEntry[];
  markerActiveIntervals: TimeInterval[];
  transitionTimesSec: number[];
}

export const VOICE_LOCALE_LABELS: Record<VoiceLocale, string> = {
  'pt-AO': '🇦🇴 Português (Angola) — Preferência',
  'pt-PT': '🇵🇹 Português (Portugal)',
  'pt-BR': '🇧🇷 Português (Brasil)',
  'en-US': '🇺🇸 English (US)',
  'es-ES': '🇪🇸 Español',
  'fr-FR': '🇫🇷 Français',
};

export interface NeuralVoicePreset {
  id: string;
  label: string;
  locale: VoiceLocale;
  gender: 'M' | 'F';
  group: 'ANGOLA' | 'PORTUGAL' | 'BRASIL' | 'OUTROS';
}

export const NEURAL_VOICE_PRESETS: NeuralVoicePreset[] = [
  // 🇦🇴 Português de Angola (Preferência HOT-M)
  { id: 'ao-duarte', label: '🇦🇴 Duarte HD — Português de Angola (Masculino)', locale: 'pt-AO', gender: 'M', group: 'ANGOLA' },
  { id: 'ao-raquel', label: '🇦🇴 Raquel HD — Português de Angola (Feminino)', locale: 'pt-AO', gender: 'F', group: 'ANGOLA' },
  // 🇵🇹 Português de Portugal
  { id: 'pt-PT-RaquelNeural', label: '🇵🇹 Raquel HD — Português de Portugal (Feminino)', locale: 'pt-PT', gender: 'F', group: 'PORTUGAL' },
  { id: 'pt-PT-DuarteNeural', label: '🇵🇹 Duarte HD — Português de Portugal (Masculino)', locale: 'pt-PT', gender: 'M', group: 'PORTUGAL' },
  // 🇧🇷 Português do Brasil
  { id: 'pt-BR-ThalitaMultilingualNeural', label: '🇧🇷 Thalita Ultra HD — Português do Brasil (Feminino)', locale: 'pt-BR', gender: 'F', group: 'BRASIL' },
  { id: 'pt-BR-FranciscaNeural', label: '🇧🇷 Francisca HD — Português do Brasil (Feminino)', locale: 'pt-BR', gender: 'F', group: 'BRASIL' },
  { id: 'pt-BR-AntonioNeural', label: '🇧🇷 António HD — Português do Brasil (Masculino)', locale: 'pt-BR', gender: 'M', group: 'BRASIL' },
  // Outros idiomas
  { id: 'en-US-JennyNeural', label: '🇺🇸 Jenny — Studio HD (English US)', locale: 'en-US', gender: 'F', group: 'OUTROS' },
  { id: 'en-US-GuyNeural', label: '🇺🇸 Guy — Studio HD (English US)', locale: 'en-US', gender: 'M', group: 'OUTROS' },
  { id: 'es-ES-ElviraNeural', label: '🇪🇸 Elvira — Estudio HD (Español)', locale: 'es-ES', gender: 'F', group: 'OUTROS' },
  { id: 'es-ES-AlvaroNeural', label: '🇪🇸 Álvaro — Estudio HD (Español)', locale: 'es-ES', gender: 'M', group: 'OUTROS' },
  { id: 'fr-FR-DeniseNeural', label: '🇫🇷 Denise — Studio HD (Français)', locale: 'fr-FR', gender: 'F', group: 'OUTROS' },
  { id: 'fr-FR-HenriNeural', label: '🇫🇷 Henri — Studio HD (Français)', locale: 'fr-FR', gender: 'M', group: 'OUTROS' },
];

export const PREFERRED_VOICE_STORAGE_KEY = 'hotm_preferred_voice_v1';

export function loadPreferredHotmVoiceId(): string {
  if (typeof window === 'undefined') return 'ao-duarte';
  try {
    const saved = window.localStorage.getItem(PREFERRED_VOICE_STORAGE_KEY);
    if (saved && NEURAL_VOICE_PRESETS.some((v) => v.id === saved)) {
      return saved;
    }
  } catch {
    // ignore
  }
  return 'ao-duarte';
}

export function savePreferredHotmVoiceId(voiceId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREFERRED_VOICE_STORAGE_KEY, voiceId);
  } catch {
    // ignore
  }
}

export function getDefaultNeuralVoiceId(locale: VoiceLocale): string {
  const match = NEURAL_VOICE_PRESETS.find((v) => v.locale === locale);
  return match?.id || 'ao-duarte';
}

export const MUSIC_TRACK_CATALOG: Array<{
  id: BackgroundMusicTrack;
  label: string;
  bpm: number;
  chordsHz: number[][];
}> = [
  { id: 'none', label: 'Sem Música', bpm: 0, chordsHz: [] },
  {
    id: 'calm_study',
    label: 'Estudo Calmo (Lo-fi Suave)',
    bpm: 76,
    chordsHz: [
      [261.63, 329.63, 392.0], // C major
      [220.0, 261.63, 329.63], // A minor
      [174.61, 220.0, 261.63], // F major
      [196.0, 246.94, 293.66], // G major
    ],
  },
  {
    id: 'corporate_pulse',
    label: 'Pulso Empresarial',
    bpm: 102,
    chordsHz: [
      [293.66, 369.99, 440.0], // D major
      [220.0, 277.18, 329.63], // A major
      [246.94, 293.66, 369.99], // B minor
      [196.0, 246.94, 293.66], // G major
    ],
  },
  {
    id: 'tech_ambient',
    label: 'Ambiente Técnico',
    bpm: 88,
    chordsHz: [
      [220.0, 261.63, 329.63, 392.0], // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [196.0, 246.94, 293.66, 392.0], // G
    ],
  },
  {
    id: 'inspiring_acoustic',
    label: 'Acústico Inspirador',
    bpm: 94,
    chordsHz: [
      [196.0, 246.94, 293.66], // G
      [293.66, 369.99, 440.0], // D
      [164.81, 196.0, 246.94], // Em
      [261.63, 329.63, 392.0], // C
    ],
  },
];

/**
 * Estimates narration speech duration in seconds taking voiceRate into account.
 */
export function estimateSpeechDurationSec(narration: string, voiceRate = 1.0): number {
  const words = narration
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  if (words === 0) return 0;
  const safeRate = Math.max(0.7, Math.min(1.4, voiceRate || 1));
  const wordsPerSec = 2.35 * safeRate;
  return Math.max(2, Number((words / wordsPerSec + 0.6).toFixed(2)));
}

/**
 * Resolves the best available Web Speech API voice for the requested locale.
 * For `pt-AO` (Angola), prefers `pt-AO` if installed, then `pt-PT` (closest phonetic match), then any `pt*`.
 */
export function resolveVoiceForLocale(
  voices: VoiceOption[],
  locale: VoiceLocale,
  preferredName?: string
): VoiceOption | null {
  if (!voices.length) return null;

  if (preferredName) {
    const exact = voices.find((v) => v.name === preferredName);
    if (exact) return exact;
  }

  const norm = (s: string) => s.toLowerCase().replace('_', '-');
  const target = norm(locale);

  const exactLocale = voices.find((v) => norm(v.lang) === target);
  if (exactLocale) return exactLocale;

  if (locale === 'pt-AO') {
    const ptPt = voices.find((v) => norm(v.lang).startsWith('pt-pt'));
    if (ptPt) return ptPt;
    const anyPt = voices.find((v) => norm(v.lang).startsWith('pt'));
    if (anyPt) return anyPt;
  }

  const baseLang = target.split('-')[0] || 'pt';
  const sameLang = voices.find((v) => norm(v.lang).startsWith(baseLang));
  return sameLang || voices[0] || null;
}

/**
 * Lists browser TTS voices sorted with matching locale voices first.
 */
export function getAvailableBrowserVoices(locale: VoiceLocale): VoiceOption[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const raw = window.speechSynthesis.getVoices() || [];
  const baseLang = locale.toLowerCase().split('-')[0] || 'pt';

  return raw
    .map((v) => ({
      name: v.name,
      lang: v.lang,
      localService: v.localService,
    }))
    .sort((a, b) => {
      const aMatch = a.lang.toLowerCase().startsWith(baseLang) ? 0 : 1;
      const bMatch = b.lang.toLowerCase().startsWith(baseLang) ? 0 : 1;
      if (aMatch !== bMatch) return aMatch - bMatch;
      return a.name.localeCompare(b.name);
    });
}

/**
 * Builds the complete deterministic audio-visual synchronization plan for a project.
 * Used both by the live editor playback and by the offline MP4 audio renderer.
 */
export function buildProjectSyncPlan(project: WhiteboardProjectV2): ProjectSyncPlan {
  const pauseSec = Math.max(0, (project.audio.pauseBetweenScenesMs || 0) / 1000);
  const drawSpeed = Math.max(0.5, Math.min(2.0, project.style.drawSpeed || 1));

  let cursorSec = 0;
  const scenes: SceneSyncEntry[] = [];
  const markerActiveIntervals: TimeInterval[] = [];
  const transitionTimesSec: number[] = [];

  for (let i = 0; i < project.scenes.length; i++) {
    const scene = project.scenes[i]!;
    const globalStartSec = Number(cursorSec.toFixed(3));
    const durationSec = Math.max(2, scene.durationSeconds);
    const globalEndSec = Number((globalStartSec + durationSec).toFixed(3));
    const isLast = i === project.scenes.length - 1;
    const pauseAfterSec = isLast ? 0 : pauseSec;

    const drawingIntervals: TimeInterval[] = [];
    for (const el of scene.elements) {
      const effectiveDur = Math.max(0.2, el.durationSec / drawSpeed);
      const start = Math.min(durationSec, Math.max(0, el.startTimeSec));
      const end = Math.min(durationSec, start + effectiveDur);
      if (end > start + 0.05) {
        drawingIntervals.push({
          startSec: Number((globalStartSec + start).toFixed(3)),
          endSec: Number((globalStartSec + end).toFixed(3)),
        });
      }
    }

    // Merge overlapping drawing intervals so marker SFX never doubles up
    drawingIntervals.sort((a, b) => a.startSec - b.startSec);
    for (const interval of drawingIntervals) {
      const prev = markerActiveIntervals[markerActiveIntervals.length - 1];
      if (prev && interval.startSec <= prev.endSec + 0.05) {
        prev.endSec = Math.max(prev.endSec, interval.endSec);
      } else {
        markerActiveIntervals.push({ ...interval });
      }
    }

    if (i > 0 && scene.transition !== 'none') {
      transitionTimesSec.push(globalStartSec);
    }

    scenes.push({
      sceneId: scene.id,
      sceneNumber: i + 1,
      globalStartSec,
      globalEndSec,
      durationSec,
      pauseAfterSec,
      hasCustomAudio: Boolean(scene.customAudioDataUrl),
      estimatedSpeechSec: estimateSpeechDurationSec(scene.narration, project.audio.voiceRate),
      drawingIntervals,
    });

    cursorSec = globalEndSec + pauseAfterSec;
  }

  return {
    totalDurationSec: Number(cursorSec.toFixed(3)),
    scenes,
    markerActiveIntervals,
    transitionTimesSec,
  };
}

/**
 * Intelligent Sync: aligns every scene's duration with its narration (respecting voiceRate)
 * and redistributes element start/duration windows evenly across the scene.
 */
export function syncProjectNarrationAndDrawing(project: WhiteboardProjectV2): WhiteboardProjectV2 {
  let current = project;
  for (const scene of project.scenes) {
    current = autoSyncSceneElementsTiming(current, scene.id);
  }
  return syncProjectTimeline(current);
}

/**
 * Deterministic PCM synthesizer for offline MP4 export & WAV validation.
 * Generates stereo Float32Array buffers containing:
 *  - Procedural background music (with automatic ducking during narration)
 *  - Synchronized whiteboard marker drawing SFX
 *  - Subtle scene transition whoosh SFX
 */
export function renderProjectAudioTrackPCM(
  project: WhiteboardProjectV2,
  sampleRate = 22050
): { left: Float32Array; right: Float32Array; sampleRate: number; durationSec: number } {
  const plan = buildProjectSyncPlan(project);
  const durationSec = Math.max(1, plan.totalDurationSec);
  const totalSamples = Math.ceil(durationSec * sampleRate);
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  const audio = project.audio;
  const trackMeta = MUSIC_TRACK_CATALOG.find((t) => t.id === audio.backgroundMusicTrack);

  // 1. Studio-Warm Background Music (Electric Piano + Soft Sub-Bass + Low-Pass Warmth + Auto-Ducking)
  if (trackMeta && trackMeta.id !== 'none' && trackMeta.chordsHz.length > 0 && audio.backgroundMusicVolume > 0) {
    const baseVol = Math.min(0.42, audio.backgroundMusicVolume * 0.34);
    const beatSec = 60 / trackMeta.bpm;
    const chordSec = beatSec * 4;
    let lpL = 0;
    let lpR = 0;
    const lpAlpha = 0.28; // warm low-pass smoothing

    for (let i = 0; i < totalSamples; i++) {
      const t = i / sampleRate;
      const chordIdx = Math.floor(t / chordSec) % trackMeta.chordsHz.length;
      const chord = trackMeta.chordsHz[chordIdx]!;
      const localChordT = t % chordSec;

      // Soft Rhodes-style attack/sustain/release envelope
      const attack = Math.min(1, localChordT / 0.14);
      const decay = 0.72 + 0.28 * Math.exp(-localChordT * 1.4);
      const release = Math.min(1, (chordSec - localChordT) / 0.4);
      const env = attack * decay * release;

      // Dynamic Auto-Ducking: baixa suavemente a música quando a voz fala e sobe nas pausas
      const inSpeech =
        audio.voiceEnabled &&
        plan.scenes.some((sc) => t >= sc.globalStartSec && t <= sc.globalStartSec + sc.estimatedSpeechSec);
      const duck =
        audio.autoDuckingEnabled === false
          ? 1.0
          : inSpeech
          ? 0.32
          : audio.voiceEnabled
          ? 0.85
          : 1.0;

      // Warm sub-bass root note (one octave below chord root)
      const rootSub = chord[0]! * 0.5;
      const subWave = Math.sin(2 * Math.PI * rootSub * t) * 0.38 * env;

      let sampleL = subWave;
      let sampleR = subWave;
      for (let n = 0; n < chord.length; n++) {
        const freq = chord[n]!;
        // Warm Rhodes harmonics with gentle stereo chorus detune
        const wL =
          Math.sin(2 * Math.PI * (freq * 0.9992) * t) * 0.62 +
          Math.sin(4 * Math.PI * freq * t) * 0.14 * Math.exp(-localChordT * 2.2);
        const wR =
          Math.sin(2 * Math.PI * (freq * 1.0008) * t) * 0.62 +
          Math.sin(4 * Math.PI * freq * t) * 0.14 * Math.exp(-localChordT * 2.2);
        const pan = n % 2 === 0 ? 0.58 : 0.42;
        sampleL += wL * pan;
        sampleR += wR * (1 - pan);
      }

      // Soft bell-like plucked arpeggio pulse on each beat
      const beatT = t % beatSec;
      const arpNote = chord[Math.floor(t / beatSec) % chord.length]! * 2;
      const arpEnv = Math.min(1, beatT / 0.015) * Math.exp(-beatT * 6.5) * 0.18;
      const arpWave = Math.sin(2 * Math.PI * arpNote * t) * arpEnv;

      const gain = (baseVol * env * duck) / Math.max(1, chord.length);
      const rawL = sampleL * gain + arpWave * baseVol * duck;
      const rawR = sampleR * gain + arpWave * baseVol * duck;

      lpL += lpAlpha * (rawL - lpL);
      lpR += lpAlpha * (rawR - lpR);

      left[i] = (left[i] ?? 0) + lpL;
      right[i] = (right[i] ?? 0) + lpR;
    }
  }

  // 2. Natural Felt-Tip Marker Drawing SFX (warm pink-noise friction contour)
  if (audio.markerSfxEnabled && audio.markerSfxVolume > 0) {
    const sfxGain = Math.min(0.18, audio.markerSfxVolume * 0.11);
    let lcg = 1234567;
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;

    for (const interval of plan.markerActiveIntervals) {
      const startIdx = Math.max(0, Math.floor(interval.startSec * sampleRate));
      const endIdx = Math.min(totalSamples, Math.ceil(interval.endSec * sampleRate));
      const len = Math.max(1, endIdx - startIdx);

      for (let i = startIdx; i < endIdx; i++) {
        const progress = (i - startIdx) / len;
        const env = Math.sin(Math.PI * progress);
        lcg = (lcg * 1664525 + 1013904223) >>> 0;
        const white = (lcg / 0xffffffff) * 2 - 1;
        // Paul Kellet warm pink-noise approximation (much softer than harsh white noise)
        b0 = 0.99765 * b0 + white * 0.099046;
        b1 = 0.963 * b1 + white * 0.2965164;
        b2 = 0.57 * b2 + white * 1.0526913;
        const pink = (b0 + b1 + b2 + white * 0.1848) * 0.16;

        const mod = 0.72 + 0.28 * Math.sin(2 * Math.PI * 11 * (i / sampleRate));
        const isLaser = project.style.handStyle === 'AI_HOLOGRAM_LASER';
        const laserHum = isLaser
          ? Math.sin(2 * Math.PI * (340 + 60 * Math.sin(2 * Math.PI * 6 * (i / sampleRate))) * (i / sampleRate)) * 0.22
          : 0;
        const val = (pink * mod + laserHum) * env * sfxGain;
        left[i] = (left[i] ?? 0) + val;
        right[i] = (right[i] ?? 0) + val;
      }
    }
  }

  // 3. Subtle Scene Transition Whoosh SFX
  if (audio.transitionSfxEnabled) {
    const whooshDurSec = 0.22;
    const whooshSamples = Math.floor(whooshDurSec * sampleRate);
    for (const tSec of plan.transitionTimesSec) {
      const startIdx = Math.max(0, Math.floor(tSec * sampleRate));
      for (let k = 0; k < whooshSamples && startIdx + k < totalSamples; k++) {
        const p = k / whooshSamples;
        const env = Math.sin(Math.PI * p) * 0.08;
        const freq = 220 + 420 * Math.sin(Math.PI * p);
        const val = Math.sin(2 * Math.PI * freq * (k / sampleRate)) * env;
        left[startIdx + k] = (left[startIdx + k] ?? 0) + val;
        right[startIdx + k] = (right[startIdx + k] ?? 0) + val;
      }
    }
  }

  // Broadcast soft-knee mastering limiter (warm tanh saturation, never exceeds 0.96)
  for (let i = 0; i < totalSamples; i++) {
    left[i] = Math.tanh(left[i]! * 1.05) * 0.96;
    right[i] = Math.tanh(right[i]! * 1.05) * 0.96;
  }

  return { left, right, sampleRate, durationSec };
}

/**
 * Encodes stereo Float32Array PCM buffers into a standard 16-bit RIFF WAVE binary.
 */
export function encodePcmToWavBuffer(
  left: Float32Array,
  right: Float32Array,
  sampleRate: number
): Uint8Array {
  const numChannels = 2;
  const numSamples = Math.min(left.length, right.length);
  const dataBytes = numSamples * numChannels * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const l = Math.max(-1, Math.min(1, left[i]!));
    const r = Math.max(-1, Math.min(1, right[i]!));
    view.setInt16(offset, l < 0 ? l * 0x8000 : l * 0x7fff, true);
    offset += 2;
    view.setInt16(offset, r < 0 ? r * 0x8000 : r * 0x7fff, true);
    offset += 2;
  }

  return new Uint8Array(buffer);
}

/**
 * Browser Live Audio Controller for the Editor & Real-Time Preview:
 * - Plays procedural background music (or custom uploaded music) via Web Audio API
 * - Plays custom scene narration audio OR Web Speech API with selected voice/locale/rate/pitch
 * - Triggers soft marker SFX only while the virtual hand is actively drawing
 * - Triggers transition whoosh on scene transitions
 */
export class WhiteboardLiveAudioEngine {
  private ctx: AudioContext | null = null;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private customNarrationAudio: HTMLAudioElement | null = null;
  private customMusicAudio: HTMLAudioElement | null = null;
  private markerGainNode: GainNode | null = null;
  private markerSourceNode: AudioBufferSourceNode | null = null;
  private chordStep = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    if (!this.ctx) {
      this.ctx = new Ctor();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  startBackgroundMusic(config: WhiteboardAudioConfig): void {
    this.stopBackgroundMusic();
    if (config.backgroundMusicVolume <= 0) return;

    const duck = config.voiceEnabled ? 0.55 : 1.0;

    if (config.customMusicDataUrl && typeof Audio !== 'undefined') {
      const el = new Audio(config.customMusicDataUrl);
      el.loop = true;
      el.volume = Math.max(0, Math.min(1, config.backgroundMusicVolume * duck));
      void el.play().catch(() => {});
      this.customMusicAudio = el;
      return;
    }

    const track = MUSIC_TRACK_CATALOG.find((t) => t.id === config.backgroundMusicTrack);
    if (!track || track.id === 'none' || track.chordsHz.length === 0) return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const playChord = () => {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const chord = track.chordsHz[this.chordStep % track.chordsHz.length]!;
      this.chordStep += 1;
      const dur = (60 / track.bpm) * 4;
      const gainVal = (config.backgroundMusicVolume * 0.14 * duck) / chord.length;

      // Warm master low-pass filter so chords sound like a calm electric piano pad
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1150, now);
      lp.Q.setValueAtTime(0.7, now);
      lp.connect(this.ctx.destination);

      // Gentle sub-bass root note
      const subOsc = this.ctx.createOscillator();
      const subGain = this.ctx.createGain();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(chord[0]! * 0.5, now);
      subGain.gain.setValueAtTime(0.0001, now);
      subGain.gain.exponentialRampToValueAtTime(Math.max(0.001, gainVal * 0.9), now + 0.18);
      subGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      subOsc.connect(subGain);
      subGain.connect(lp);
      subOsc.start(now);
      subOsc.stop(now + dur + 0.05);

      for (let idx = 0; idx < chord.length; idx++) {
        const freq = chord[idx]!;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq * (idx % 2 === 0 ? 0.9992 : 1.0008), now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.001, gainVal), now + 0.16);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0005, gainVal * 0.6), now + dur * 0.7);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        osc.connect(gain);
        gain.connect(lp);
        osc.start(now);
        osc.stop(now + dur + 0.05);
      }
    };

    playChord();
    const intervalMs = Math.round((60 / track.bpm) * 4 * 1000);
    this.musicTimer = setInterval(playChord, intervalMs);
  }

  stopBackgroundMusic(): void {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.customMusicAudio) {
      this.customMusicAudio.pause();
      this.customMusicAudio = null;
    }
  }

  playSceneNarration(
    scene: WhiteboardSceneV2,
    config: WhiteboardAudioConfig,
    playbackSpeed = 1.0
  ): void {
    this.stopNarration();
    if (!config.voiceEnabled) return;

    if (scene.customAudioDataUrl && typeof Audio !== 'undefined') {
      const el = new Audio(scene.customAudioDataUrl);
      el.playbackRate = Math.max(0.5, Math.min(2.0, playbackSpeed));
      void el.play().catch(() => {});
      this.customNarrationAudio = el;
      return;
    }

    if (!scene.narration.trim()) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    const cleanNarration = prepareTextForNaturalSpeech(scene.narration, 2400);
    if (!cleanNarration) return;

    const u = new SpeechSynthesisUtterance(cleanNarration);
    const voices = window.speechSynthesis.getVoices();
    const matched = resolveVoiceForLocale(
      voices.map((v) => ({ name: v.name, lang: v.lang, localService: v.localService })),
      config.voiceLocale,
      config.voiceName
    );
    if (matched) {
      const realVoice = voices.find((v) => v.name === matched.name);
      if (realVoice) u.voice = realVoice;
      u.lang = matched.lang;
    } else {
      u.lang = config.voiceLocale === 'pt-AO' ? 'pt-PT' : config.voiceLocale;
    }
    u.rate = Math.max(0.5, Math.min(2.0, config.voiceRate * playbackSpeed));
    u.pitch = Math.max(0.8, Math.min(1.2, config.voicePitch));
    window.speechSynthesis.speak(u);
  }

  stopNarration(): void {
    if (this.customNarrationAudio) {
      this.customNarrationAudio.pause();
      this.customNarrationAudio = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  setMarkerDrawingActive(isDrawing: boolean, config: WhiteboardAudioConfig): void {
    if (!config.markerSfxEnabled || config.markerSfxVolume <= 0) {
      this.stopMarkerLoop();
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (!this.markerGainNode) {
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + white * 0.099046;
        b1 = 0.963 * b1 + white * 0.2965164;
        b2 = 0.57 * b2 + white * 1.0526913;
        data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.18;
      }
      const source = ctx.createBufferSource();
      source.buffer = noiseBuffer;
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1450;
      filter.Q.value = 1.4;

      const gain = ctx.createGain();
      gain.gain.value = 0;

      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      source.start();

      this.markerSourceNode = source;
      this.markerGainNode = gain;
    }

    const targetGain = isDrawing ? Math.min(0.065, config.markerSfxVolume * 0.06) : 0;
    this.markerGainNode.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.06);
  }

  playTransitionWhoosh(config: WhiteboardAudioConfig): void {
    if (!config.transitionSfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(680, now + 0.09);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.2);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.06, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.21);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  private stopMarkerLoop(): void {
    if (this.markerSourceNode) {
      try {
        this.markerSourceNode.stop();
      } catch {
        // ignore
      }
      this.markerSourceNode = null;
    }
    this.markerGainNode = null;
  }

  stopAll(): void {
    this.stopNarration();
    this.stopBackgroundMusic();
    this.stopMarkerLoop();
  }
}
