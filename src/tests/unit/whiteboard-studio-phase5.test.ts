import { describe, it, expect } from 'vitest';
import {
  buildProjectSyncPlan,
  encodePcmToWavBuffer,
  estimateSpeechDurationSec,
  renderProjectAudioTrackPCM,
  resolveVoiceForLocale,
  syncProjectNarrationAndDrawing,
  type VoiceOption,
} from '@/modules/whiteboard-studio/audio-engine';
import { generateWhiteboardV2Project } from '@/modules/whiteboard-studio/scene-composer';

describe('Whiteboard Studio 2.0 — Phase 5 Audio, Narration & Intelligent Sync', () => {
  it('resolves voices accurately for pt-AO, pt-PT, pt-BR, en-US and explicit voiceName', () => {
    const voices: VoiceOption[] = [
      { name: 'Joana PT', lang: 'pt-PT', localService: true },
      { name: 'Luciana BR', lang: 'pt-BR', localService: true },
      { name: 'Samantha EN', lang: 'en-US', localService: true },
    ];

    // pt-AO falls back gracefully to pt-PT when no native pt-AO voice is installed
    expect(resolveVoiceForLocale(voices, 'pt-AO')?.name).toBe('Joana PT');
    expect(resolveVoiceForLocale(voices, 'pt-BR')?.name).toBe('Luciana BR');
    expect(resolveVoiceForLocale(voices, 'en-US')?.name).toBe('Samantha EN');

    // Native pt-AO voice wins when available
    const withAngola: VoiceOption[] = [
      ...voices,
      { name: 'Kiala AO', lang: 'pt-AO', localService: true },
    ];
    expect(resolveVoiceForLocale(withAngola, 'pt-AO')?.name).toBe('Kiala AO');

    // Explicit voiceName override
    expect(resolveVoiceForLocale(voices, 'pt-PT', 'Luciana BR')?.name).toBe('Luciana BR');
  });

  it('builds deterministic sync plans and synchronizes all scenes with voiceRate and pauses', async () => {
    const { project } = await generateWhiteboardV2Project({
      creationMode: 'IDEA',
      title: 'Distribuição de Energia Elétrica',
      topic: 'Como funciona a distribuição de energia elétrica',
      styleId: 'TECHNICAL',
      targetDurationMinutes: 1,
    });

    project.audio.pauseBetweenScenesMs = 500;
    project.audio.voiceRate = 1.2;

    const synced = syncProjectNarrationAndDrawing(project);
    const plan = buildProjectSyncPlan(synced);

    expect(plan.scenes.length).toBe(synced.scenes.length);
    expect(plan.markerActiveIntervals.length).toBeGreaterThan(0);
    expect(plan.transitionTimesSec.length).toBe(synced.scenes.length - 1);

    // Every scene's drawing intervals must stay within its global [start, end] window
    for (const sc of plan.scenes) {
      expect(sc.globalEndSec).toBeGreaterThan(sc.globalStartSec);
      for (const iv of sc.drawingIntervals) {
        expect(iv.startSec).toBeGreaterThanOrEqual(sc.globalStartSec);
        expect(iv.endSec).toBeLessThanOrEqual(sc.globalEndSec + 0.01);
      }
    }

    // Speech estimate decreases when speaking faster
    const slow = estimateSpeechDurationSec('Este é um teste de narração educativa no quadro branco.', 0.8);
    const fast = estimateSpeechDurationSec('Este é um teste de narração educativa no quadro branco.', 1.3);
    expect(slow).toBeGreaterThan(fast);
  });

  it('synthesizes non-silent, clip-free stereo PCM audio and valid RIFF WAVE header', async () => {
    const { project } = await generateWhiteboardV2Project({
      creationMode: 'IDEA',
      title: 'Teste Áudio PCM',
      topic: 'Energia solar residencial',
      styleId: 'EDUCATIONAL',
      targetDurationMinutes: 1,
    });
    // Trim to 1 scene for fast unit test
    project.scenes = [project.scenes[0]!];
    project.scenes[0]!.durationSeconds = 4;
    project.audio.backgroundMusicTrack = 'calm_study';
    project.audio.backgroundMusicVolume = 0.25;
    project.audio.markerSfxEnabled = true;

    const pcm = renderProjectAudioTrackPCM(project, 8000);
    expect(pcm.left.length).toBe(pcm.right.length);
    expect(pcm.left.length).toBeGreaterThanOrEqual(8000 * 4);

    let maxAbs = 0;
    for (let i = 0; i < pcm.left.length; i++) {
      maxAbs = Math.max(maxAbs, Math.abs(pcm.left[i]!), Math.abs(pcm.right[i]!));
    }
    expect(maxAbs).toBeGreaterThan(0.01);
    expect(maxAbs).toBeLessThanOrEqual(0.98);

    const wav = encodePcmToWavBuffer(pcm.left, pcm.right, pcm.sampleRate);
    const riff = String.fromCharCode(wav[0]!, wav[1]!, wav[2]!, wav[3]!);
    const wave = String.fromCharCode(wav[8]!, wav[9]!, wav[10]!, wav[11]!);
    expect(riff).toBe('RIFF');
    expect(wave).toBe('WAVE');
    expect(wav.byteLength).toBe(44 + pcm.left.length * 4);
  });
});
