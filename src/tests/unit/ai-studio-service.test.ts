import { describe, it, expect } from 'vitest';
import { AiStudioService, AVATAR_PRESETS } from '@/modules/ai-studio/ai-studio-service';
import {
  generateCourseBlueprintSchema,
  renderAvatarVideoSchema,
} from '@/modules/ai-studio/schemas';

describe('AiStudioService Unit Tests (Hybrid AI Course & Avatar Studio)', () => {
  it('exposes 4 avatar presets and reports provider configuration status', () => {
    const service = new AiStudioService({
      groqApiKey: '',
      heygenApiKey: '',
      didApiKey: '',
    });

    expect(AVATAR_PRESETS.length).toBe(4);
    const status = service.getProviderStatus();
    expect(status.groqConfigured).toBe(false);
    expect(status.heygenConfigured).toBe(false);
    expect(status.didConfigured).toBe(false);
    expect(status.externalVideoSupported).toBe(true);
  });

  it('generates a complete fallback course blueprint with avatar scripts when Groq key is absent', async () => {
    const service = new AiStudioService({ groqApiKey: '' });
    const parsed = generateCourseBlueprintSchema.parse({
      topic: 'Vendas Digitais em Angola',
      targetAudience: 'Empreendedores iniciantes',
      modulesCount: 2,
      lessonsPerModule: 2,
      tone: 'DINAMICO',
      avatarPresetId: 'angola-mentor-female',
    });

    const blueprint = await service.generateCourseBlueprint(parsed);

    expect(blueprint.generatedBy).toBe('HOTM_TEMPLATE_ENGINE');
    expect(blueprint.avatarName).toBe('Dra. Beatriz');
    expect(blueprint.modules.length).toBe(2);
    expect(blueprint.modules[0]!.lessons.length).toBe(2);
    expect(blueprint.modules[0]!.lessons[0]!.avatarScript).toContain('Dra. Beatriz');
  });

  it('validates external avatar video URL immediately (Option A)', async () => {
    const service = new AiStudioService({ heygenApiKey: '', didApiKey: '' });
    const parsed = renderAvatarVideoSchema.parse({
      script: 'Olá! Bem-vindo à aula inaugural do nosso curso oficial.',
      avatarPresetId: 'angola-exec-male',
      provider: 'EXTERNAL_URL',
      externalVideoUrl: 'https://vimeo.com/123456789',
    });

    const result = await service.renderAvatarVideo(parsed);
    expect(result.status).toBe('READY');
    expect(result.provider).toBe('EXTERNAL_URL');
    expect(result.videoUrl).toBe('https://vimeo.com/123456789');
  });

  it('returns NOT_CONFIGURED gracefully for HeyGen and D-ID when keys are missing', async () => {
    const service = new AiStudioService({ heygenApiKey: '', didApiKey: '' });

    const heygenRes = await service.renderAvatarVideo({
      script: 'Roteiro de teste para o avatar da HeyGen.',
      avatarPresetId: 'tech-specialist',
      provider: 'HEYGEN',
    });
    expect(heygenRes.status).toBe('NOT_CONFIGURED');
    expect(heygenRes.message).toContain('HEYGEN_API_KEY');

    const didRes = await service.renderAvatarVideo({
      script: 'Roteiro de teste para o avatar da D-ID.',
      avatarPresetId: 'finance-advisor',
      provider: 'DID',
    });
    expect(didRes.status).toBe('NOT_CONFIGURED');
    expect(didRes.message).toContain('DID_API_KEY');
  });
});
