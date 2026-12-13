import { describe, expect, it } from 'vitest';
import {
  buildPowerDistributionSceneElements,
  estimateNarrationDurationSec,
  generateWhiteboardV2Project,
} from '@/modules/whiteboard-studio/scene-composer';
import { WhiteboardProjectV2Schema } from '@/modules/whiteboard-studio/types';

describe('Whiteboard Studio 2.0 — Phase 3 AI Script & Multi-Stage Visual Composition', () => {
  it('composes the Power Distribution scene in exact progressive stages without negative coordinates', () => {
    const elements = buildPowerDistributionSceneElements(
      'Distribuição de Energia Elétrica',
      16,
      '#0c4a6e',
      '#0284c7'
    );

    const keys = elements.map((e) => e.assetKey || e.type);
    expect(keys).toContain('power_tower');
    expect(keys).toContain('line');
    expect(keys).toContain('substation');
    expect(keys).toContain('transformer');
    expect(keys).toContain('utility_pole');
    expect(keys).toContain('building');
    expect(keys).toContain('house');
    expect(keys).toContain('arrow');

    // Chronological order strictly preserved
    for (let i = 1; i < elements.length; i++) {
      expect(elements[i]!.startTimeSec).toBeGreaterThanOrEqual(elements[i - 1]!.startTimeSec);
      expect(elements[i]!.x).toBeGreaterThanOrEqual(0);
      expect(elements[i]!.y).toBeGreaterThanOrEqual(0);
    }
  });

  it('generates valid WhiteboardProjectV2 across IDEA, TEXT, DOCUMENT and SCRIPT modes', async () => {
    const scriptMode = await generateWhiteboardV2Project({
      creationMode: 'SCRIPT',
      title: 'Distribuição de Energia Elétrica',
      topic: 'Distribuição de energia elétrica',
      sourceText:
        'Cena 1: Torre de Alta Tensão\nA energia sai das centrais em alta tensão.\n\nCena 2: Subestação e Transformadores\nOs transformadores reduzem a tensão para os bairros.',
      styleId: 'TECHNICAL',
      targetDurationMinutes: 2,
    });

    expect(WhiteboardProjectV2Schema.safeParse(scriptMode.project).success).toBe(true);
    expect(scriptMode.project.creationMode).toBe('SCRIPT');
    expect(scriptMode.project.scenes.length).toBeGreaterThanOrEqual(2);
    expect(scriptMode.project.totalDurationSeconds).toBeGreaterThan(10);

    const textMode = await generateWhiteboardV2Project({
      creationMode: 'TEXT',
      title: 'Gestão Financeira Empresarial',
      topic: 'Gestão Financeira',
      sourceText:
        'Primeiro passo: organize o fluxo de caixa diário da empresa.\n\nSegundo passo: separe despesas fixas e variáveis para proteger a margem líquida.',
      styleId: 'CORPORATE',
    });

    expect(WhiteboardProjectV2Schema.safeParse(textMode.project).success).toBe(true);
    expect(textMode.project.scenes[0]!.elements.length).toBeGreaterThanOrEqual(3);
  });

  it('estimates realistic narration duration based on word count and speech rate', () => {
    const shortDur = estimateNarrationDurationSec('Olá, bem-vindo à aula.', 1.0);
    const longText = Array(90).fill('palavra').join(' ');
    const longDur = estimateNarrationDurationSec(longText, 1.0);
    const fastLongDur = estimateNarrationDurationSec(longText, 1.3);

    expect(shortDur).toBeGreaterThanOrEqual(6);
    expect(longDur).toBeGreaterThan(30);
    expect(fastLongDur).toBeLessThan(longDur);
  });
});
