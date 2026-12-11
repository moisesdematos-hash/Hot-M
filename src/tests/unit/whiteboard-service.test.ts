import { describe, it, expect } from 'vitest';
import {
  WhiteboardService,
  generateWhiteboardSchema,
} from '@/modules/ai-studio/whiteboard-service';

describe('WhiteboardService Unit Tests (Automatic Whiteboard Animation)', () => {
  it('generates 4 structured whiteboard scenes from a lesson script in fallback mode', async () => {
    const parsed = generateWhiteboardSchema.parse({
      lessonTitle: 'Aula 1.1 — Tráfego Pago com Multicaixa',
      script:
        'Bem-vindo à aula de tráfego pago. Primeiro vamos configurar o Meta Pixel. Em seguida estruturamos campanhas focadas em conversão. Por fim medimos o retorno sobre investimento em Kwanzas.',
      avatarName: 'Dra. Beatriz',
    });

    const storyboard = await WhiteboardService.generateStoryboard({
      ...parsed,
      groqApiKey: '',
    });

    expect(storyboard.scenes.length).toBe(4);
    expect(storyboard.presenterName).toBe('Dra. Beatriz');
    expect(storyboard.totalDurationSeconds).toBeGreaterThanOrEqual(20);
    expect(storyboard.scenes[0]!.bullets.length).toBeGreaterThan(0);
  });
});
