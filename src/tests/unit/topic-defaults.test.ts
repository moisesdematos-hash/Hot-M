import { describe, expect, it } from 'vitest';
import { buildThemeFidelityRule, inferTopicDefaults } from '@/modules/ai-studio/topic-defaults';

describe('AI Studio topic defaults & theme fidelity', () => {
  it('maps recipe e-books to a culinary audience, not entrepreneurs', () => {
    const d = inferTopicDefaults('E-book de Receitas: Clássicos da Culinária dos Estados Unidos');
    expect(d.category).toBe('CULINARIA');
    expect(d.isBusinessTopic).toBe(false);
    expect(d.targetAudience.toLowerCase()).not.toContain('empreendedor');
  });

  it('keeps business defaults for sales/traffic products', () => {
    const d = inferTopicDefaults('Mestrado em Tráfego Pago & Vendas no Multicaixa Express');
    expect(d.isBusinessTopic).toBe(true);
    expect(d.targetAudience).toContain('Empreendedores');
  });

  it('forbids payment/business digressions in non-business topics only', () => {
    expect(buildThemeFidelityRule('Receitas de Moçambique')).toContain('PROIBIDO');
    expect(buildThemeFidelityRule('Marketing Digital para Lojas')).not.toContain('PROIBIDO');
  });
});
