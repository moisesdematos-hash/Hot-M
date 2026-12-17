import { callGroqChatWithFailover, type GroqChatOptions } from '@/core/ai/groq-client';

export type SellableTemplateFormat =
  | 'NOTION_WORKSPACE'
  | 'SPREADSHEET_CSV'
  | 'LANDING_PAGE_HTML'
  | 'OPERATIONAL_KIT';

export interface GeneratedSellableTemplate {
  kind: 'TEMPLATE';
  title: string;
  format: SellableTemplateFormat;
  niche: string;
  summary: string;
  fileName: string;
  mimeType: string;
  rawContent: string;
  sections: Array<{ name: string; purpose: string }>;
  buyerSetupSteps: string[];
  generatedBy: 'GROQ_AI' | 'HOTM_BUILDER_ENGINE';
}

export interface GeneratedAgentSkillSpec {
  name: string;
  trigger: string;
  inputs: string[];
  steps: string[];
  outputFormat: string;
}

export interface GeneratedSellableAgent {
  kind: 'AI_AGENT';
  agentName: string;
  niche: string;
  channel: string;
  summary: string;
  systemPrompt: string;
  skills: GeneratedAgentSkillSpec[];
  skillMarkdown: string;
  agentBlueprintJson: string;
  sampleDialogues: Array<{ customer: string; agent: string }>;
  buyerSetupSteps: string[];
  generatedBy: 'GROQ_AI' | 'HOTM_BUILDER_ENGINE';
}

function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48) || 'produto-hotm';
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class TemplateAgentBuilderService {
  static async generateSellableTemplate(input: {
    title: string;
    niche: string;
    format: SellableTemplateFormat;
    targetAudience?: string;
    language?: string;
    executeLlm?: (options: GroqChatOptions) => Promise<{ content: string } | null>;
  }): Promise<GeneratedSellableTemplate> {
    const audience = input.targetAudience || 'Empreendedores e PMEs em Angola e CPLP';
    const formatMeta: Record<SellableTemplateFormat, { ext: string; mime: string; label: string }> = {
      NOTION_WORKSPACE: { ext: 'md', mime: 'text/markdown', label: 'Workspace Notion (Markdown importável)' },
      SPREADSHEET_CSV: { ext: 'csv', mime: 'text/csv', label: 'Planilha Excel / Google Sheets (CSV)' },
      LANDING_PAGE_HTML: { ext: 'html', mime: 'text/html', label: 'Landing Page HTML/CSS Pronta' },
      OPERATIONAL_KIT: { ext: 'md', mime: 'text/markdown', label: 'Kit Operacional (SOPs & Checklists)' },
    };

    const meta = formatMeta[input.format];

    const runLlm = input.executeLlm ?? callGroqChatWithFailover;
    const groqRes = await runLlm({
      temperature: 0.55,
      maxTokens: 3500,
      jsonMode: true,
      messages: [
        {
          role: 'system',
          content: `Você é um Arquiteto de Produtos Digitais da plataforma HOT-M (Angola & CPLP).
Crie um TEMPLATE COMERCIAL PRONTO PARA VENDER no formato "${meta.label}".
Responda APENAS JSON válido no formato exato:
{
  "summary": "Descrição clara do valor prático do template (2 frases)",
  "rawContent": "Conteúdo REAL, completo e pronto a usar do arquivo (se CSV: cabeçalho + 10 linhas reais com valores em Kz; se Notion/Kit: Markdown rico com tabelas e checklists; se HTML: código HTML+CSS completo e responsivo)",
  "sections": [
    { "name": "Nome do bloco/aba", "purpose": "Para que serve" }
  ] (4 a 6 secções),
  "buyerSetupSteps": ["Passo 1", "Passo 2", "Passo 3", "Passo 4"]
}`,
        },
        {
          role: 'user',
          content: `Título do Template: ${input.title}\nNicho: ${input.niche}\nFormato: ${meta.label}\nPúblico-alvo: ${audience}\nIdioma: ${input.language || 'pt-AO'}`,
        },
      ],
    });

    if (groqRes?.content) {
      try {
        const parsed = JSON.parse(groqRes.content) as Partial<GeneratedSellableTemplate>;
        if (parsed.rawContent && parsed.rawContent.trim().length > 40) {
          return {
            kind: 'TEMPLATE',
            title: input.title,
            format: input.format,
            niche: input.niche,
            summary: parsed.summary || `Template profissional pronto para uso em ${input.niche}.`,
            fileName: `${slugify(input.title)}.${meta.ext}`,
            mimeType: meta.mime,
            rawContent: parsed.rawContent.trim(),
            sections: Array.isArray(parsed.sections) ? parsed.sections : [],
            buyerSetupSteps: Array.isArray(parsed.buyerSetupSteps) ? parsed.buyerSetupSteps : [],
            generatedBy: 'GROQ_AI',
          };
        }
      } catch {
        // Fallback below
      }
    }

    const fallbackRaw =
      input.format === 'SPREADSHEET_CSV'
        ? `Data,Categoria,Descricao,Entrada_Kz,Saida_Kz,Saldo_Kz,Status\n2026-01-05,Vendas,Venda Infoproduto Principal,25000,0,25000,Pago\n2026-01-06,Marketing,Anuncios Meta Ads,0,8000,17000,Pago\n2026-01-08,Vendas,Combo Promocional,49000,0,66000,Pago\n2026-01-10,Operacao,Ferramentas & Internet,0,12000,54000,Pago`
        : input.format === 'LANDING_PAGE_HTML'
        ? `<!DOCTYPE html><html lang="pt"><head><meta charset="utf-8"/><title>${escapeHtml(input.title)}</title><style>body{font-family:system-ui;margin:0;background:#0f172a;color:#fff;text-align:center;padding:64px 20px}.cta{display:inline-block;margin-top:24px;padding:16px 32px;background:#ea580c;color:#fff;border-radius:12px;text-decoration:none;font-weight:800}</style></head><body><h1>${escapeHtml(input.title)}</h1><p>Solução prática para ${escapeHtml(audience)} em ${escapeHtml(input.niche)}.</p><a class="cta" href="#checkout">Comprar Agora com Multicaixa Express →</a></body></html>`
        : `# ${input.title}\n\n## Visão Geral (${input.niche})\nWorkspace pronto para duplicar e operar diariamente.\n\n## Checklist de Execução Semanal\n- [ ] Revisar metas e indicadores em Kwanzas (AOA)\n- [ ] Atualizar funil de clientes e propostas\n- [ ] Executar rotina de follow-up no WhatsApp\n- [ ] Exportar relatório semanal de resultados\n\n| Área | Responsável | Frequência | Meta |\n| --- | --- | --- | --- |\n| Comercial | Equipa / Produtor | Diária | 10 leads/dia |\n| Financeiro | Gestor | Semanal | Margem > 40% |`;

    return {
      kind: 'TEMPLATE',
      title: input.title,
      format: input.format,
      niche: input.niche,
      summary: `Template profissional pronto para uso imediato em ${input.niche}, desenhado para ${audience}.`,
      fileName: `${slugify(input.title)}.${meta.ext}`,
      mimeType: meta.mime,
      rawContent: fallbackRaw,
      sections: [
        { name: 'Painel Principal', purpose: 'Visão consolidada de metas e operações diárias' },
        { name: 'Controle Financeiro (Kz)', purpose: 'Registo de entradas, saídas e lucro líquido' },
        { name: 'Pipeline de Clientes', purpose: 'Acompanhamento de leads do primeiro contacto ao fecho' },
        { name: 'Checklists de Rotina', purpose: 'Padronização rápida da operação sem esquecer etapas' },
      ],
      buyerSetupSteps: [
        'Descarregue o ficheiro oficial deste pacote.',
        'Importe diretamente no Notion, Excel/Google Sheets ou editor HTML conforme o formato.',
        'Personalize com o nome da sua empresa, moeda (Kz/USD) e logótipo.',
        'Comece a usar hoje mesmo e acompanhe os indicadores semanalmente.',
      ],
      generatedBy: 'HOTM_BUILDER_ENGINE',
    };
  }

  static async generateSellableAgentBlueprint(input: {
    agentName: string;
    niche: string;
    channel?: string;
    targetAudience?: string;
    language?: string;
    executeLlm?: (options: GroqChatOptions) => Promise<{ content: string } | null>;
  }): Promise<GeneratedSellableAgent> {
    const channel = input.channel || 'WhatsApp Business + Web + HOT-M';
    const audience = input.targetAudience || 'Empresas, lojas e empreendedores em Angola e CPLP';

    const runLlm = input.executeLlm ?? callGroqChatWithFailover;
    const groqRes = await runLlm({
      temperature: 0.55,
      maxTokens: 3800,
      jsonMode: true,
      messages: [
        {
          role: 'system',
          content: `Você é um Engenheiro Sênior de Agentes de IA & Skills da plataforma HOT-M (Angola & CPLP).
Crie um PACOTE COMERCIAL COMPLETO de Agente de IA + 5 Skills prontas para vender a clientes.
Responda APENAS JSON válido no formato exato:
{
  "summary": "Proposta de valor comercial do agente (2 frases)",
  "systemPrompt": "System Prompt completo, profissional e blindado (mín. 180 palavras) com papel, tom de voz, regras anti-alucinação, tratamento de objeções e fecho via Multicaixa Express/Referência/PayPay",
  "skills": [
    {
      "name": "snake_case_skill_name",
      "trigger": "Quando ativar esta skill",
      "inputs": ["campo1", "campo2"],
      "steps": ["Passo 1", "Passo 2", "Passo 3"],
      "outputFormat": "Formato exato da resposta/ação"
    }
  ] (EXATAMENTE 5 skills reais),
  "sampleDialogues": [
    { "customer": "Pergunta/objeção realista do cliente", "agent": "Resposta persuasiva e precisa do agente" }
  ] (3 diálogos reais),
  "buyerSetupSteps": ["Passo 1", "Passo 2", "Passo 3", "Passo 4"]
}`,
        },
        {
          role: 'user',
          content: `Nome do Agente: ${input.agentName}\nNicho: ${input.niche}\nCanal Principal: ${channel}\nPúblico-alvo: ${audience}\nIdioma: ${input.language || 'pt-AO'}`,
        },
      ],
    });

    let summary = `Agente especialista em ${input.niche} pronto para atender, qualificar e converter clientes 24/7 no canal ${channel}.`;
    let systemPrompt = `Você é o ${input.agentName}, especialista oficial em ${input.niche} atendendo clientes em Angola e CPLP.\n\nREGRAS INEGOCIÁVEIS:\n1. Responda sempre em Português claro, cordial e consultivo.\n2. Nunca invente preços, stock ou prazos — consulte sempre a tabela configurada.\n3. Identifique rapidamente a necessidade principal do cliente em até 2 perguntas.\n4. Apresente a melhor oferta e encaminhe o link oficial de pagamento (Multicaixa Express, Referência, PayPay ou PayPal).\n5. Se o cliente tiver uma dúvida fora do escopo, encaminhe educadamente para um atendente humano.`;
    let skills: GeneratedAgentSkillSpec[] = [
      {
        name: 'qualificar_lead_nicho',
        trigger: 'Primeiro contacto do cliente interessado',
        inputs: ['nome_cliente', 'necessidade_principal', 'orcamento_estimado'],
        steps: ['Cumprimentar de forma natural', 'Identificar objetivo e urgência', 'Classificar lead (Quente/Morno/Frio)'],
        outputFormat: 'Resumo estruturado + recomendação imediata',
      },
      {
        name: 'apresentar_catalogo_e_precos',
        trigger: 'Cliente pergunta valores, pacotes ou serviços',
        inputs: ['categoria_servico', 'moeda_preferida'],
        steps: ['Listar opções mais adequadas', 'Destacar benefícios concretos', 'Informar preço em Kz/USD'],
        outputFormat: 'Lista clara com CTA de próximo passo',
      },
      {
        name: 'quebrar_objecao_preco',
        trigger: 'Cliente diz que está caro ou vai pensar',
        inputs: ['objecao_detectada', 'produto_interesse'],
        steps: ['Validar a preocupação do cliente', 'Mostrar retorno/economia prática', 'Oferecer garantia ou opção parcelada/combo'],
        outputFormat: 'Resposta empática com fecho suave',
      },
      {
        name: 'enviar_link_pagamento_multicaixa',
        trigger: 'Cliente demonstra intenção de compra',
        inputs: ['produto_id', 'metodo_pagamento'],
        steps: ['Confirmar produto escolhido', 'Enviar link direto de checkout HOT-M', 'Explicar confirmação automática sem comprovativo'],
        outputFormat: 'Mensagem curta pronta para clicar e pagar',
      },
      {
        name: 'follow_up_recuperacao_24h',
        trigger: 'Cliente não respondeu após receber proposta',
        inputs: ['nome_cliente', 'ultima_mensagem'],
        steps: ['Retomar conversa sem pressão', 'Lembrar principal benefício', 'Perguntar se ficou alguma dúvida'],
        outputFormat: 'Mensagem breve de reengajamento',
      },
    ];
    let sampleDialogues = [
      {
        customer: `Olá! Como funciona o vosso serviço de ${input.niche} e quanto custa?`,
        agent: `Olá! Seja muito bem-vindo. Trabalhamos com soluções completas em ${input.niche} adaptadas à sua necessidade. Para lhe indicar o plano ideal em Kwanzas, diga-me: o seu foco hoje é começar do zero ou escalar uma operação já ativa?`,
      },
      {
        customer: 'Parece ótimo, mas preciso confirmar se posso pagar com Multicaixa Express.',
        agent: 'Sim, 100%! Aceitamos Multicaixa Express, Referência Multicaixa, PayPay e PayPal. Assim que confirmar o pagamento no telemóvel, o acesso é liberado automaticamente em segundos.',
      },
      {
        customer: 'Vou pensar e falo amanhã.',
        agent: 'Perfeito, sem pressa! Só para facilitar a sua decisão: hoje temos garantia total de 7 dias. Se quiser, já lhe deixo o link reservado aqui para quando estiver pronto.',
      },
    ];
    let buyerSetupSteps = [
      'Copie o System Prompt oficial deste pacote e cole no seu agente (ChatGPT GPTs, n8n, Typebot, WhatsApp API ou HOT-M).',
      'Importe o ficheiro SKILL.md ou agent-blueprint.json fornecido abaixo.',
      'Substitua os campos de preço, telefone e link de checkout pelos dados reais do seu negócio.',
      'Execute os 3 diálogos de teste incluídos para validar o comportamento antes de ligar aos clientes.',
    ];
    let generatedBy: 'GROQ_AI' | 'HOTM_BUILDER_ENGINE' = 'HOTM_BUILDER_ENGINE';

    if (groqRes?.content) {
      try {
        const parsed = JSON.parse(groqRes.content) as Partial<GeneratedSellableAgent>;
        if (parsed.systemPrompt && Array.isArray(parsed.skills) && parsed.skills.length > 0) {
          summary = parsed.summary || summary;
          systemPrompt = parsed.systemPrompt.trim();
          skills = parsed.skills.slice(0, 5);
          if (Array.isArray(parsed.sampleDialogues) && parsed.sampleDialogues.length > 0) {
            sampleDialogues = parsed.sampleDialogues.slice(0, 3);
          }
          if (Array.isArray(parsed.buyerSetupSteps) && parsed.buyerSetupSteps.length > 0) {
            buyerSetupSteps = parsed.buyerSetupSteps;
          }
          generatedBy = 'GROQ_AI';
        }
      } catch {
        // Use fallback above
      }
    }

    const skillSlug = slugify(input.agentName);
    const skillMarkdown = `---\nname: ${skillSlug}\ndescription: ${summary.replace(/\n/g, ' ')}\n---\n\n# ${input.agentName} (${input.niche})\n\n## System Prompt Oficial\n\`\`\`text\n${systemPrompt}\n\`\`\`\n\n## Skills Incluídas (${skills.length})\n${skills
      .map(
        (s, idx) =>
          `### ${idx + 1}. \`${s.name}\`\n- **Gatilho:** ${s.trigger}\n- **Entradas:** ${s.inputs.join(', ')}\n- **Passos:** ${s.steps.join(' → ')}\n- **Saída:** ${s.outputFormat}`
      )
      .join('\n\n')}\n`;

    const agentBlueprintJson = JSON.stringify(
      {
        schemaVersion: '1.0',
        provider: 'HOT-M Agent & Skill Builder',
        agentName: input.agentName,
        niche: input.niche,
        channel,
        systemPrompt,
        skills,
        sampleDialogues,
      },
      null,
      2
    );

    return {
      kind: 'AI_AGENT',
      agentName: input.agentName,
      niche: input.niche,
      channel,
      summary,
      systemPrompt,
      skills,
      skillMarkdown,
      agentBlueprintJson,
      sampleDialogues,
      buyerSetupSteps,
      generatedBy,
    };
  }

  static renderBuilderDeliverableHtml(
    asset: GeneratedSellableTemplate | GeneratedSellableAgent
  ): string {
    const title = asset.kind === 'TEMPLATE' ? asset.title : asset.agentName;
    const badge =
      asset.kind === 'TEMPLATE' ? '🧩 TEMPLATE COMERCIAL HOT-M' : '🤖 AGENTE IA & SKILLS HOT-M';

    const bodyHtml =
      asset.kind === 'TEMPLATE'
        ? `
          <section class="box">
            <h2>📦 Estrutura do Template (${escapeHtml(asset.fileName)})</h2>
            <ul>${asset.sections
              .map((s) => `<li><strong>${escapeHtml(s.name)}:</strong> ${escapeHtml(s.purpose)}</li>`)
              .join('')}</ul>
          </section>
          <section class="box">
            <h2>📄 Código / Conteúdo Pronto a Copiar e Importar</h2>
            <pre>${escapeHtml(asset.rawContent)}</pre>
          </section>`
        : `
          <section class="box">
            <h2>🧠 System Prompt Oficial Blindado</h2>
            <pre>${escapeHtml(asset.systemPrompt)}</pre>
          </section>
          <section class="box">
            <h2>⚡ Skills Incluídas (${asset.skills.length})</h2>
            ${asset.skills
              .map(
                (s, i) => `
              <div class="skill">
                <strong>${i + 1}. ${escapeHtml(s.name)}</strong>
                <p><em>Gatilho:</em> ${escapeHtml(s.trigger)}</p>
                <p><em>Passos:</em> ${escapeHtml(s.steps.join(' → '))}</p>
                <p><em>Saída:</em> ${escapeHtml(s.outputFormat)}</p>
              </div>`
              )
              .join('')}
          </section>
          <section class="box">
            <h2>💬 Diálogos de Teste Reais</h2>
            ${asset.sampleDialogues
              .map(
                (d) => `
              <div class="skill">
                <p><strong>Cliente:</strong> ${escapeHtml(d.customer)}</p>
                <p><strong>Agente:</strong> ${escapeHtml(d.agent)}</p>
              </div>`
              )
              .join('')}
          </section>
          <section class="box">
            <h2>📜 Ficheiro SKILL.md (Pronto para Importar)</h2>
            <pre>${escapeHtml(asset.skillMarkdown)}</pre>
          </section>
          <section class="box">
            <h2>⚙️ Blueprint JSON (n8n / API / Assistants)</h2>
            <pre>${escapeHtml(asset.agentBlueprintJson)}</pre>
          </section>`;

    return `<!DOCTYPE html>
<html lang="pt">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)} — HOT-M Official Package</title>
  <style>
    body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background: #f8fafc; color: #0f172a; margin: 0; line-height: 1.65; }
    .bar { position: sticky; top: 0; background: #0f172a; color: #fff; padding: 12px 24px; display: flex; justify-content: space-between; align-items: center; }
    .bar button { background: #ea580c; color: #fff; border: none; border-radius: 8px; padding: 8px 16px; font-weight: 700; cursor: pointer; }
    .wrap { max-width: 860px; margin: 24px auto; padding: 0 16px 48px; }
    .hero { background: linear-gradient(135deg, #4338ca, #ea580c); color: #fff; padding: 40px 32px; border-radius: 18px; margin-bottom: 24px; }
    .tag { font-size: 11px; font-weight: 800; letter-spacing: 1px; opacity: 0.9; }
    .box { background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 24px; margin-bottom: 20px; }
    .skill { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px; margin-bottom: 12px; }
    pre { background: #0f172a; color: #e2e8f0; padding: 16px; border-radius: 10px; overflow-x: auto; white-space: pre-wrap; font-size: 12px; }
    @media print { .bar { display: none; } body { background: #fff; } }
  </style>
</head>
<body>
  <div class="bar">
    <span>${escapeHtml(badge)} — ${escapeHtml(title)}</span>
    <button onclick="window.print()">🖨️ Salvar / Imprimir PDF</button>
  </div>
  <main class="wrap">
    <header class="hero">
      <div class="tag">${escapeHtml(badge)}</div>
      <h1>${escapeHtml(title)}</h1>
      <p>${escapeHtml(asset.summary)}</p>
    </header>
    <section class="box">
      <h2>🚀 Guia Rápido de Instalação (Passo a Passo)</h2>
      <ol>${asset.buyerSetupSteps.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ol>
    </section>
    ${bodyHtml}
  </main>
</body>
</html>`;
  }
}
