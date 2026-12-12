import { describe, it, expect, vi } from 'vitest';
import { TemplateAgentBuilderService } from '@/modules/ai-studio/template-agent-builder';

vi.mock('@/core/ai/groq-client', () => ({
  callGroqChatWithFailover: vi.fn().mockResolvedValue(null),
}));

describe('TemplateAgentBuilderService', () => {
  it('generates a sellable CSV spreadsheet template and HTML package', async () => {
    const tpl = await TemplateAgentBuilderService.generateSellableTemplate({
      title: 'Planilha Fluxo de Caixa Angola',
      niche: 'Finanças PME',
      format: 'SPREADSHEET_CSV',
    });

    expect(tpl.kind).toBe('TEMPLATE');
    expect(tpl.fileName).toMatch(/\.csv$/);
    expect(tpl.rawContent).toContain('Entrada_Kz');

    const html = TemplateAgentBuilderService.renderBuilderDeliverableHtml(tpl);
    expect(html).toContain('TEMPLATE COMERCIAL HOT-M');
    expect(html).toContain('Planilha Fluxo de Caixa Angola');
  });

  it('generates a sellable AI Agent with 5 skills, SKILL.md, and JSON blueprint', async () => {
    const agent = await TemplateAgentBuilderService.generateSellableAgentBlueprint({
      agentName: 'Agente Closer Imobiliário',
      niche: 'Imobiliária Luanda',
      channel: 'WhatsApp Business',
    });

    expect(agent.kind).toBe('AI_AGENT');
    expect(agent.skills.length).toBe(5);
    expect(agent.skillMarkdown).toContain('name: agente-closer-imobiliario');
    expect(JSON.parse(agent.agentBlueprintJson).agentName).toBe('Agente Closer Imobiliário');

    const html = TemplateAgentBuilderService.renderBuilderDeliverableHtml(agent);
    expect(html).toContain('AGENTE IA &amp; SKILLS HOT-M');
  });
});
