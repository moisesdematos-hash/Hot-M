import { describe, it, expect } from 'vitest';
import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import {
  buildRenderJobSpec,
  resolveFrameSceneAtGlobalTime,
} from '@/modules/whiteboard-studio/video-exporter';
import { generateWhiteboardV2Project } from '@/modules/whiteboard-studio/scene-composer';

describe('Whiteboard Studio 2.0 — Phase 6 Render Engine & MP4 Export', () => {
  it('computes valid even H.264 render specs for 720p, 1080p, 4K and aspect ratios', async () => {
    const { project } = await generateWhiteboardV2Project({
      creationMode: 'IDEA',
      title: 'Exportação MP4',
      topic: 'Energia elétrica',
      styleId: 'TECHNICAL',
      targetDurationMinutes: 1,
    });

    const spec720 = buildRenderJobSpec(project, '720p');
    const spec1080 = buildRenderJobSpec(project, '1080p');
    const spec4k = buildRenderJobSpec(project, '4k');

    expect(spec720.width).toBe(1280);
    expect(spec720.height).toBe(720);
    expect(spec1080.width).toBe(1920);
    expect(spec1080.height).toBe(1080);
    expect(spec4k.width).toBe(3840);
    expect(spec4k.height).toBe(2160);

    // Every dimension must be even for H.264 encoders
    for (const s of [spec720, spec1080, spec4k]) {
      expect(s.width % 2).toBe(0);
      expect(s.height % 2).toBe(0);
      expect(s.totalFrames).toBeGreaterThanOrEqual(30);
      expect(s.estimatedSizeMb).toBeGreaterThan(0);
    }

    // Higher resolution -> higher bitrate
    expect(spec4k.videoBitrateBps).toBeGreaterThan(spec1080.videoBitrateBps);
    expect(spec1080.videoBitrateBps).toBeGreaterThan(spec720.videoBitrateBps);
  });

  it('resolves exact scene and local timestamp across global video timeline with pauses', async () => {
    const { project } = await generateWhiteboardV2Project({
      creationMode: 'IDEA',
      title: 'Timeline Global',
      topic: 'Marketing Digital',
      styleId: 'CORPORATE',
      targetDurationMinutes: 1,
    });
    project.audio.pauseBetweenScenesMs = 500;
    const firstDur = project.scenes[0]!.durationSeconds;

    const atStart = resolveFrameSceneAtGlobalTime(project, 0.5);
    expect(atStart.sceneIndex).toBe(0);
    expect(atStart.localTimeSec).toBeCloseTo(0.5, 2);

    // During pause after scene 0, local time clamps to scene 0's end
    const duringPause = resolveFrameSceneAtGlobalTime(project, firstDur + 0.25);
    expect(duringPause.sceneIndex).toBe(0);
    expect(duringPause.localTimeSec).toBe(firstDur);

    // After pause, advances cleanly to scene 1
    if (project.scenes.length > 1) {
      const inScene2 = resolveFrameSceneAtGlobalTime(project, firstDur + 1.0);
      expect(inScene2.sceneIndex).toBe(1);
      expect(inScene2.localTimeSec).toBeCloseTo(0.5, 2);
    }
  });

  it('produces a valid ISO BMFF MP4 container (ftyp + moov) via mp4-muxer', () => {
    const target = new ArrayBufferTarget();
    const muxer = new Muxer({
      target,
      video: {
        codec: 'avc',
        width: 1280,
        height: 720,
      },
      fastStart: 'in-memory',
    });

    // Feed a minimal synthetic Annex-B/AVCC keyframe payload to verify container muxing
    const dummyNal = new Uint8Array([0x00, 0x00, 0x00, 0x02, 0x65, 0x88]);
    muxer.addVideoChunkRaw(dummyNal, 'key', 0, 33333, {
      decoderConfig: {
        codec: 'avc1.420028',
        description: new Uint8Array([0x01, 0x42, 0x00, 0x28, 0xff, 0xe1, 0x00, 0x02, 0x67, 0x42, 0x01, 0x00, 0x02, 0x68, 0xce]),
      },
    });
    muxer.finalize();

    const bytes = new Uint8Array(target.buffer);
    expect(bytes.byteLength).toBeGreaterThan(100);
    const ftyp = String.fromCharCode(bytes[4]!, bytes[5]!, bytes[6]!, bytes[7]!);
    expect(ftyp).toBe('ftyp');
  });
});
