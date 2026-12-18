import type {
  GeneratedSellableTemplate,
  SellableTemplateFormat,
} from './template-agent-builder';

export interface ReadyAiTemplateSpec {
  code: string;
  name: string;
  emoji: string;
  category: 'Inteligência Artificial';
  format: SellableTemplateFormat;
  suggestedPriceKz: number;
  summary: string;
  rolePrompt: string;
  coreVariables: string[];
  workflowSteps: string[];
  deliverables: string[];
  guardrails: string[];
  exampleUseCase: string;
}

export const AI_TEMPLATES_CATALOG: ReadyAiTemplateSpec[] = [
  {
    code: '001',
    name: 'Master Prompt Universal',
    emoji: '🧠',
    category: 'Inteligência Artificial',
    format: 'OPERATIONAL_KIT',
    suggestedPriceKz: 15000,
    summary:
      'Estrutura mestre de engenharia de prompts aplicável a qualquer modelo de IA (ChatGPT, Claude, Gemini, Groq) para gerar respostas consistentes, profundas e livres de alucinações.',
    rolePrompt:
      'Atua como Arquiteto Sénior de Soluções com IA. Antes de responder, estrutura o raciocínio em: (1) Contexto e Objetivo, (2) Premissas e Restrições, (3) Plano Passo a Passo, (4) Entrega Prática Pronta a Usar e (5) Checklist de Verificação.',
    coreVariables: ['{{OBJETIVO}}', '{{PUBLICO_ALVO}}', '{{TOM_DE_VOZ}}', '{{FORMATO_SAIDA}}', '{{RESTRICOES}}'],
    workflowSteps: [
      'Definir o papel especialista e o nível de profundidade exigido.',
      'Injetar contexto real do negócio, mercado (Angola/CPLP) e restrições.',
      'Solicitar raciocínio estruturado antes da entrega final.',
      'Aplicar auto-crítica em 3 critérios: clareza, precisão e aplicabilidade.',
    ],
    deliverables: ['Framework R-C-T-F-V (Role, Context, Task, Format, Verification)', '10 blocos modulares copiáveis', 'Checklist anti-alucinação'],
    guardrails: ['Nunca inventar estatísticas ou fontes.', 'Declarar explicitamente qualquer premissa assumida.', 'Usar linguagem direta e orientada à ação.'],
    exampleUseCase: 'Transformar um pedido vago de marketing num plano completo de lançamento em Kwanzas em menos de 2 minutos.',
  },
  {
    code: '002',
    name: 'Criador de Agentes Autónomos de IA',
    emoji: '🤖',
    category: 'Inteligência Artificial',
    format: 'NOTION_WORKSPACE',
    suggestedPriceKz: 25000,
    summary:
      'Blueprint completo para desenhar, configurar, testar e vender agentes autónomos de IA com memória, ferramentas, gatilhos, limites de segurança e ficheiro SKILL.md.',
    rolePrompt:
      'Atua como Engenheiro de Agentes Autónomos. Projeta a arquitetura completa de um agente com: Persona, Objetivos mensuráveis, 5 Skills executáveis, Política de Escalonamento Humano, Memória e JSON de integração.',
    coreVariables: ['{{NOME_AGENTE}}', '{{CANAL_OPERACAO}}', '{{FERRAMENTAS_API}}', '{{META_CONVERSAO}}', '{{LIMITES_SEGURANCA}}'],
    workflowSteps: [
      'Mapear o processo manual atual e identificar decisões repetitivas.',
      'Especificar entradas, saídas e ferramentas permitidas para cada Skill.',
      'Configurar regras de fallback e transferência para atendimento humano.',
      'Executar 10 testes adversariais antes de publicar em produção.',
    ],
    deliverables: ['Arquitetura do Agente (JSON + SKILL.md)', 'Matriz de 5 Skills com gatilhos', 'Protocolo de segurança e auditoria'],
    guardrails: ['Nunca executar pagamentos ou eliminações sem confirmação explícita.', 'Registar log de cada ação crítica.', 'Bloquear prompt injection.'],
    exampleUseCase: 'Criar um Agente Autónomo de Pré-Vendas para WhatsApp Business que qualifica leads e envia link de checkout Multicaixa.',
  },
  {
    code: '003',
    name: 'AI Business Assistant',
    emoji: '💼',
    category: 'Inteligência Artificial',
    format: 'NOTION_WORKSPACE',
    suggestedPriceKz: 20000,
    summary:
      'Assistente executivo de IA para PMEs e fundadores: gestão diária, atas de reunião, prioridades OKR, relatórios financeiros, e-mails estratégicos e acompanhamento de equipa.',
    rolePrompt:
      'Atua como Chief of Staff e Assistente Executivo Sénior. Organiza informações operacionais em decisões claras, planos semanais com responsáveis, prazos e KPIs objetivos.',
    coreVariables: ['{{EMPRESA}}', '{{PRIORIDADES_SEMANA}}', '{{EQUIPA}}', '{{METAS_RECEITA_KZ}}', '{{GARGALOS}}'],
    workflowSteps: [
      'Capturar notas soltas, áudios ou e-mails do dia.',
      'Extrair decisões, tarefas, responsáveis e datas-limite.',
      'Gerar briefing executivo matinal em 5 bullet points.',
      'Consolidar relatório semanal de resultados e desvios.',
    ],
    deliverables: ['Rotina CEO Diária & Semanal', 'Template de Ata → Plano de Ação', 'Gerador de E-mails Executivos e Propostas'],
    guardrails: ['Priorizar impacto financeiro e operacional.', 'Evitar burocracia excessiva.', 'Destacar riscos críticos no topo.'],
    exampleUseCase: 'Reduzir em 70% o tempo gasto pelo diretor em relatórios semanais e follow-ups de equipa.',
  },
  {
    code: '004',
    name: 'Engenheiro de Prompts Profissionais',
    emoji: '⚙️',
    category: 'Inteligência Artificial',
    format: 'OPERATIONAL_KIT',
    suggestedPriceKz: 18000,
    summary:
      'Kit avançado de engenharia de prompts com padrões Few-Shot, Chain-of-Thought, ReAct, rubricas de avaliação e biblioteca de otimização para equipas e consultores de IA.',
    rolePrompt:
      'Atua como Principal Prompt Engineer. Diagnostica falhas em prompts existentes, reescreve-os em formato estruturado de alta precisão e cria casos de teste para validar consistência.',
    coreVariables: ['{{PROMPT_ATUAL}}', '{{PROBLEMA_OBSERVADO}}', '{{MODELO_ALVO}}', '{{CRITERIOS_QUALIDADE}}'],
    workflowSteps: [
      'Auditar ambiguidades, conflitos de instrução e falta de formato de saída.',
      'Aplicar decomposição em etapas e exemplos Few-Shot de alta qualidade.',
      'Definir schema JSON ou estrutura Markdown rígida.',
      'Pontuar o prompt antes e depois numa rubrica de 0 a 100.',
    ],
    deliverables: ['Auditor Automático de Prompts', 'Biblioteca de 15 Padrões Avançados', 'Matriz de Testes A/B de Prompts'],
    guardrails: ['Eliminar instruções contraditórias.', 'Garantir reprodutibilidade entre execuções.', 'Otimizar consumo de tokens sem perder qualidade.'],
    exampleUseCase: 'Transformar um prompt genérico de atendimento num sistema com 95% de precisão e respostas padronizadas.',
  },
  {
    code: '005',
    name: 'Gerador de Ideias de Negócios com IA',
    emoji: '💡',
    category: 'Inteligência Artificial',
    format: 'NOTION_WORKSPACE',
    suggestedPriceKz: 15000,
    summary:
      'Sistema estruturado para descobrir nichos lucrativos, validar dores reais, desenhar ofertas irresistíveis em Kwanzas e lançar MVPs digitais em 7 dias.',
    rolePrompt:
      'Atua como Estrategista de Novos Negócios e Venture Builder focado em África Lusófona e mercado digital. Gera ideias viáveis com modelo de receita, ticket sugerido, canal de aquisição e MVP em 7 dias.',
    coreVariables: ['{{HABILIDADES}}', '{{CAPITAL_INICIAL_KZ}}', '{{MERCADO_ALVO}}', '{{TEMPO_DISPONIVEL}}', '{{INTERESSES}}'],
    workflowSteps: [
      'Cruzar competências pessoais com dores urgentes de mercado.',
      'Filtrar ideias por margem, velocidade de validação e recorrência.',
      'Desenhar Oferta Irresistível (promessa, entregáveis, preço e garantia).',
      'Criar roteiro prático de validação com os primeiros 10 clientes.',
    ],
    deliverables: ['Gerador de 20 Nichos Rentáveis', 'Matriz de Validação ICE Score', 'Plano MVP de 7 Dias para HOT-M'],
    guardrails: ['Focar em negócios com baixa barreira técnica inicial.', 'Evitar modismos sem procura comprovada.', 'Incluir cálculo realista de margem.'],
    exampleUseCase: 'Identificar 5 ideias de infoprodutos/SaaS para Angola com potencial de faturamento acima de 500.000 Kz/mês.',
  },
  {
    code: '006',
    name: 'Analista de Mercado Inteligente',
    emoji: '📊',
    category: 'Inteligência Artificial',
    format: 'OPERATIONAL_KIT',
    suggestedPriceKz: 22000,
    summary:
      'Template profissional de inteligência competitiva com IA: análise SWOT, mapeamento de concorrentes, posicionamento de preço, persona compradora e oportunidades ocultas.',
    rolePrompt:
      'Atua como Analista Sénior de Inteligência de Mercado. Estrutura diagnósticos competitivos com matriz de posicionamento, brechas de oferta, análise de objeções e recomendações acionáveis.',
    coreVariables: ['{{SETOR}}', '{{PAIS_REGIAO}}', '{{CONCORRENTES}}', '{{PRODUTO_PROPRIO}}', '{{FAIXA_PRECO}}'],
    workflowSteps: [
      'Mapear os 5 principais concorrentes, promessas e faixas de preço.',
      'Identificar reclamações recorrentes dos clientes do setor.',
      'Construir proposta única de valor diferenciada.',
      'Definir 3 ângulos de ataque comercial imediatos.',
    ],
    deliverables: ['Relatório de Inteligência Competitiva', 'Mapa de Objeções & Desejos do Cliente', 'Quadro de Posicionamento e Pricing'],
    guardrails: ['Separar factos fornecidos de hipóteses estratégicas.', 'Recomendar ações mensuráveis.', 'Adaptar ao poder de compra local.'],
    exampleUseCase: 'Analisar o mercado de formação corporativa em Luanda e definir um diferencial imbatível de oferta.',
  },
  {
    code: '007',
    name: 'Criador de Conteúdos Virais',
    emoji: '🔥',
    category: 'Inteligência Artificial',
    format: 'NOTION_WORKSPACE',
    suggestedPriceKz: 16000,
    summary:
      'Fábrica de conteúdo de alta retenção para Reels, TikTok, YouTube Shorts, Carrosséis e WhatsApp Status: ganchos de 3 segundos, roteiros virais e calendário de 30 dias.',
    rolePrompt:
      'Atua como Diretor Criativo de Conteúdo Viral. Cria ganchos irresistíveis de abertura, narrativas de retenção rápida, roteiros visuais cena-a-cena e chamadas para ação que convertem seguidores em compradores.',
    coreVariables: ['{{NICHO}}', '{{PRODUTO_OFERTA}}', '{{PLATAFORMA}}', '{{OBJETIVO_CTA}}', '{{ESTILO_COMUNICACAO}}'],
    workflowSteps: [
      'Gerar 30 ganchos baseados em curiosidade, contraste, prova ou erro comum.',
      'Estruturar roteiros no formato Gancho → Tensão → Valor → CTA.',
      'Adaptar cada ideia para vídeo curto, carrossel e status WhatsApp.',
      'Organizar calendário editorial de 30 dias com métricas de retenção.',
    ],
    deliverables: ['Banco de 50 Ganchos Virais', 'Roteirizador Reels/TikTok/Shorts', 'Calendário Editorial de 30 Dias'],
    guardrails: ['Primeira frase sempre com menos de 12 palavras.', 'Linguagem falada natural, sem robótica.', 'CTA clara para o link de venda.'],
    exampleUseCase: 'Produzir 30 roteiros de Reels e Status WhatsApp em 1 hora para divulgar um curso ou SaaS na HOT-M.',
  },
  {
    code: '008',
    name: 'Assistente de Atendimento Automatizado',
    emoji: '💬',
    category: 'Inteligência Artificial',
    format: 'OPERATIONAL_KIT',
    suggestedPriceKz: 19000,
    summary:
      'Sistema completo de atendimento 24/7 com IA para WhatsApp, Instagram e Suporte: base de FAQ, tratamento de objeções, recuperação de pagamentos e escalonamento humano.',
    rolePrompt:
      'Atua como Especialista de Suporte e Sucesso do Cliente. Responde com empatia, rapidez e precisão, resolve dúvidas frequentes em 1 mensagem e encaminha casos complexos com resumo pronto.',
    coreVariables: ['{{NOME_LOJA}}', '{{HORARIO_SUPORTE}}', '{{POLITICA_GARANTIA}}', '{{METODOS_PAGAMENTO}}', '{{FAQ_PRINCIPAL}}'],
    workflowSteps: [
      'Estruturar base de conhecimento com as 25 perguntas mais frequentes.',
      'Definir fluxos de resposta rápida para pré-venda, pagamento e pós-venda.',
      'Criar regras claras de transferência para atendente humano.',
      'Medir taxa de resolução no primeiro contacto e satisfação.',
    ],
    deliverables: ['Playbook de Atendimento 24/7', '25 Respostas Prontas de Alta Conversão', 'Protocolo de Escalonamento & SLA'],
    guardrails: ['Nunca prometer reembolso ou desconto fora da política oficial.', 'Manter tom cordial e objetivo.', 'Confirmar sempre o entendimento do cliente.'],
    exampleUseCase: 'Responder dúvidas sobre pagamento Multicaixa Express e acesso à Área de Membros em menos de 10 segundos.',
  },
  {
    code: '009',
    name: 'Tradutor de Voz em Tempo Real',
    emoji: '🎙️',
    category: 'Inteligência Artificial',
    format: 'OPERATIONAL_KIT',
    suggestedPriceKz: 22000,
    summary:
      'Workflow profissional de tradução e localização de voz em tempo real (PT-AO, PT-PT, PT-BR, EN, FR, ES) com preservação de tom, glossário técnico e pipeline STT → LLM → TTS.',
    rolePrompt:
      'Atua como Engenheiro de Localização de Áudio e Tradução Simultânea. Projeta pipelines de baixa latência (Whisper/STT + Tradução Contextual + Voz Neural) preservando expressões culturais e terminologia técnica.',
    coreVariables: ['{{IDIOMA_ORIGEM}}', '{{IDIOMAS_DESTINO}}', '{{GLOSSARIO_TECNICO}}', '{{CONTEXTO_USO}}', '{{LATENCIA_ALVO}}'],
    workflowSteps: [
      'Configurar captura de áudio limpa e transcrição streaming (STT).',
      'Aplicar tradução contextual com glossário obrigatório do setor.',
      'Sintetizar voz natural preservando ritmo, pausas e entoação.',
      'Validar pronúncia de siglas, moedas e nomes próprios.',
    ],
    deliverables: ['Arquitetura Pipeline STT → Tradução → TTS', 'Prompt de Tradução Natural (Sem Literalismos)', 'Guia de Glossário e Pronúncia PT/EN/FR'],
    guardrails: ['Nunca traduzir marcas ou termos do glossário protegido.', 'Evitar frases excessivamente longas na fala.', 'Manter registo formal ou informal fiel ao orador.'],
    exampleUseCase: 'Traduzir reuniões de negócios ou aulas gravadas em Português para Inglês e Francês com áudio natural.',
  },
  {
    code: '010',
    name: 'Criador de Aplicações com IA',
    emoji: '📱',
    category: 'Inteligência Artificial',
    format: 'NOTION_WORKSPACE',
    suggestedPriceKz: 30000,
    summary:
      'Blueprint completo para criar e lançar micro-SaaS e aplicações web com IA do zero: PRD, arquitetura de dados, prompts de código, testes, licenciamento HOT-M e deploy.',
    rolePrompt:
      'Atua como Tech Lead Full-Stack e Arquiteto SaaS. Converte uma ideia de aplicação em especificação técnica completa: PRD, modelo de base de dados SQL, rotas API, interface UI e plano de lançamento.',
    coreVariables: ['{{IDEIA_APP}}', '{{STACK_TECNICA}}', '{{UTILIZADOR_ALVO}}', '{{FUNCIONALIDADES_MVP}}', '{{MODELO_MONETIZACAO}}'],
    workflowSteps: [
      'Escrever PRD enxuto focado nas 3 funcionalidades essenciais do MVP.',
      'Modelar tabelas SQL com segurança RLS e autenticação.',
      'Gerar componentes de interface e APIs por fases incrementais.',
      'Integrar motor de licenças HOT-M e publicar na Vercel.',
    ],
    deliverables: ['Template PRD & Arquitetura SaaS', 'Sequência de Prompts de Construção Full-Stack', 'Checklist de Segurança, Deploy e Licenças'],
    guardrails: ['Evitar over-engineering antes dos primeiros utilizadores.', 'Validar sempre autenticação e permissões RLS.', 'Testar build antes de publicar.'],
    exampleUseCase: 'Construir e monetizar um micro-SaaS de gestão comercial ou automação em menos de 14 dias.',
  },
  {
    code: '011',
    name: 'AI Research Assistant',
    emoji: '🔬',
    category: 'Inteligência Artificial',
    format: 'NOTION_WORKSPACE',
    suggestedPriceKz: 18000,
    summary:
      'Assistente avançado de pesquisa académica, técnica e corporativa: revisão bibliográfica, síntese de artigos, matriz de evidências, citações estruturadas e relatórios executivos.',
    rolePrompt:
      'Atua como Pesquisador Sénior e Analista Científico. Sintetiza fontes complexas em relatórios rigorosos com metodologia, evidências comparadas, lacunas de conhecimento e recomendações fundamentadas.',
    coreVariables: ['{{TEMA_PESQUISA}}', '{{FONTES_TEXTO}}', '{{NIVEL_RIGOR}}', '{{FORMATO_RELATORIO}}', '{{PERGUNTAS_CHAVE}}'],
    workflowSteps: [
      'Definir perguntas centrais de pesquisa e critérios de inclusão.',
      'Extrair tese, metodologia, resultados e limitações de cada fonte.',
      'Cruzar convergências e contradições numa matriz comparativa.',
      'Redigir síntese executiva com referências organizadas.',
    ],
    deliverables: ['Matriz de Síntese de Evidências', 'Prompt de Revisão Crítica de Artigos', 'Estrutura de Relatório Técnico / Académico'],
    guardrails: ['Nunca fabricar citações, DOIs ou autores.', 'Distinguir facto comprovado de inferência.', 'Sinalizar explicitamente lacunas nos dados.'],
    exampleUseCase: 'Resumir 15 relatórios técnicos ou artigos científicos num parecer executivo pronto em 20 minutos.',
  },
  {
    code: '012',
    name: 'Agente de Vendas Inteligente',
    emoji: '🎯',
    category: 'Inteligência Artificial',
    format: 'OPERATIONAL_KIT',
    suggestedPriceKz: 24000,
    summary:
      'Máquina de vendas consultivas com IA: qualificação BANT/SPIN, scripts de WhatsApp, quebra das 12 principais objeções, follow-up automático e fecho de vendas em Kwanzas.',
    rolePrompt:
      'Atua como Closer Sénior e Especialista em Vendas Consultivas. Conduz conversas naturais que diagnosticam a dor do cliente, apresentam a oferta com foco em ROI e conduzem ao fecho sem pressão artificial.',
    coreVariables: ['{{PRODUTO}}', '{{PRECO_KZ}}', '{{DOR_PRINCIPAL}}', '{{PROVA_SOCIAL}}', '{{LINK_CHECKOUT}}'],
    workflowSteps: [
      'Abrir conversa com pergunta de diagnóstico simples e humana.',
      'Qualificar urgência, objetivo e perfil do comprador.',
      'Apresentar a solução ligada diretamente à dor relatada.',
      'Contornar objeções de preço/tempo e enviar link direto de pagamento.',
    ],
    deliverables: ['Fluxo Completo de Venda Consultiva (WhatsApp/DM)', 'Manual de Quebra de 12 Objeções', 'Sequência de Follow-up de 5 Dias'],
    guardrails: ['Nunca usar falsa escassez mentirosa.', 'Fazer apenas 1 pergunta por mensagem.', 'Respeitar sempre a decisão do cliente.'],
    exampleUseCase: 'Aumentar a taxa de conversão de leads no WhatsApp de 8% para 25%+ com respostas consultivas rápidas.',
  },
  {
    code: '013',
    name: 'AI Workflow Automation',
    emoji: '⚡',
    category: 'Inteligência Artificial',
    format: 'NOTION_WORKSPACE',
    suggestedPriceKz: 26000,
    summary:
      'Sistema completo para mapear e automatizar processos repetitivos ligando IA, Webhooks, Make/n8n, Google Sheets, WhatsApp, E-mail e CRM com monitorização de falhas.',
    rolePrompt:
      'Atua como Arquiteto de Automação No-Code/Low-Code. Transforma fluxos manuais em automações resilientes com gatilhos, transformações de dados, tratamento de erros e alertas automáticos.',
    coreVariables: ['{{PROCESSO_MANUAL}}', '{{FERRAMENTAS_USADAS}}', '{{GATILHO_INICIAL}}', '{{RESULTADO_ESPERADO}}', '{{VOLUME_DIARIO}}'],
    workflowSteps: [
      'Desenhar mapa do processo atual (entrada → processamento → saída).',
      'Definir gatilho webhook/cron e payloads JSON padronizados.',
      'Inserir etapa de IA para classificação, resumo ou personalização.',
      'Configurar idempotência, retentativas e alerta em caso de erro.',
    ],
    deliverables: ['Blueprint de 10 Automações Prontas (n8n/Make/Webhooks)', 'Schema de Payloads JSON', 'Checklist de Resiliência e Monitorização'],
    guardrails: ['Garantir idempotência para evitar envios duplicados.', 'Proteger chaves API em variáveis de ambiente.', 'Manter log auditável de execuções.'],
    exampleUseCase: 'Automatizar: Nova venda HOT-M → Webhook → Envio WhatsApp + Fatura + Acesso CRM + Alerta Telegram.',
  },
  {
    code: '014',
    name: 'Assistente de Marketing Digital',
    emoji: '📈',
    category: 'Inteligência Artificial',
    format: 'NOTION_WORKSPACE',
    suggestedPriceKz: 20000,
    summary:
      'Central completa de marketing com IA: copy de página de vendas, criativos para Meta/Google Ads, sequência de e-mails, funil de lançamento e análise de métricas (CTR, CPA, ROAS).',
    rolePrompt:
      'Atua como CMO e Copywriter de Resposta Direta. Cria campanhas integradas com headline magnética, argumentos de prova, anúncios segmentados e otimização contínua baseada em métricas.',
    coreVariables: ['{{PRODUTO}}', '{{AVATAR_CLIENTE}}', '{{ORCAMENTO_ADS}}', '{{PROMESSA_CENTRAL}}', '{{DIFERENCIAL}}'],
    workflowSteps: [
      'Definir Big Idea, promessa principal e mecanismo único do produto.',
      'Escrever estrutura completa da Página de Vendas (AIDA / PAS).',
      'Criar 10 variações de anúncios (texto + roteiro de criativo) para teste A/B.',
      'Analisar CTR, CPC e CPA para escalar os anúncios vencedores.',
    ],
    deliverables: ['Gerador de Página de Vendas Completa', 'Pack de 10 Anúncios Meta/TikTok/Google', 'Painel de Diagnóstico de Funil & ROAS'],
    guardrails: ['Evitar promessas enganosas que bloqueiam contas de anúncios.', 'Focar em benefícios concretos e provas reais.', 'Alinhar promessa do anúncio com a página de vendas.'],
    exampleUseCase: 'Lançar uma campanha completa de tráfego pago e página de vendas na HOT-M num único dia.',
  },
  {
    code: '015',
    name: 'Gerador de Imagens Profissionais',
    emoji: '🎨',
    category: 'Inteligência Artificial',
    format: 'OPERATIONAL_KIT',
    suggestedPriceKz: 16000,
    summary:
      'Biblioteca mestre de direção de arte e prompts fotográficos/comerciais para gerar capas de e-books, fotos de produtos, banners de anúncios e identidades visuais consistentes.',
    rolePrompt:
      'Atua como Diretor de Arte Sénior e Especialista em Geração Visual IA. Constrói prompts visuais detalhados especificando sujeito, iluminação, lente, composição, paleta de cores, textura e proporção.',
    coreVariables: ['{{ASSUNTO_IMAGEM}}', '{{ESTILO_VISUAL}}', '{{PALETA_CORES}}', '{{PROPORCAO}}', '{{USO_FINAL}}'],
    workflowSteps: [
      'Definir objetivo comercial da imagem (capa, anúncio, produto, banner).',
      'Combinar estrutura: Sujeito + Cenário + Iluminação + Câmara + Estilo.',
      'Aplicar prompts negativos para evitar distorções e texto quebrado.',
      'Manter guia de consistência visual entre todas as peças da marca.',
    ],
    deliverables: ['Fórmula Visual em 7 Camadas', '30 Prompts Prontos (Capas, Produtos, Ads, Retratos)', 'Guia de Iluminação, Lentes e Consistência de Marca'],
    guardrails: ['Evitar sobrecarregar a imagem com texto gerado por IA.', 'Respeitar proporções corretas (16:9, 9:16, 1:1, 3:4).', 'Garantir contraste limpo para leitura.'],
    exampleUseCase: 'Criar capas de infoprodutos e criativos publicitários de nível estúdio fotográfico em minutos.',
  },
  {
    code: '016',
    name: 'AI Voice Cloning Workflow',
    emoji: '🔊',
    category: 'Inteligência Artificial',
    format: 'OPERATIONAL_KIT',
    suggestedPriceKz: 22000,
    summary:
      'Guia e workflow profissional de clonagem ética de voz e narração neural para cursos, audiobooks, vídeos e anúncios: gravação de amostras, higienização de texto e pós-produção.',
    rolePrompt:
      'Atua como Produtor de Áudio e Especialista em Síntese Vocal IA. Orienta a captação limpa de amostras vocais, preparação fonética de roteiros em Português e masterização de locuções naturais.',
    coreVariables: ['{{IDIOMA_SOTAQUE}}', '{{TIPO_CONTEUDO}}', '{{RITMO_VOZ}}', '{{ROTEIRO_TEXTO}}', '{{FORMATO_ENTREGA}}'],
    workflowSteps: [
      'Gravar 3 a 5 minutos de áudio limpo sem eco e com entoação natural.',
      'Higienizar o roteiro (expandir siglas como Kz → Kwanzas, remover símbolos).',
      'Ajustar estabilidade, pausas, pontuação e velocidade de leitura.',
      'Aplicar normalização de volume (-14 LUFS) e exportação pronta para vídeo.',
    ],
    deliverables: ['Checklist de Gravação de Amostra Vocal', 'Regras de Preparação Fonética PT-AO/PT-PT/PT-BR', 'Protocolo Ético de Consentimento & Direitos de Voz'],
    guardrails: ['Clonar exclusivamente vozes próprias ou com autorização escrita explícita.', 'Nunca usar voz clonada para fraude ou impersonação.', 'Revisar sempre pronúncia de nomes técnicos.'],
    exampleUseCase: 'Produzir narrações consistentes com a própria voz para 50 aulas de um curso online sem regravar tudo.',
  },
  {
    code: '017',
    name: 'Criador de Vídeos com IA',
    emoji: '🎬',
    category: 'Inteligência Artificial',
    format: 'NOTION_WORKSPACE',
    suggestedPriceKz: 24000,
    summary:
      'Sistema completo de produção de vídeos educativos, VSLs e Reels com IA: storyboard cena-a-cena, prompts visuais, narração sincronizada, legendas virais e checklist de exportação.',
    rolePrompt:
      'Atua como Diretor de Vídeo e Produtor Audiovisual IA. Transforma qualquer tema em storyboard completo com tempo por cena, texto de narração natural, direção visual, transições e legendas de impacto.',
    coreVariables: ['{{TEMA_VIDEO}}', '{{DURACAO_ALVO}}', '{{FORMATO_TELA}}', '{{ESTILO_VISUAL}}', '{{CHAMADA_ACAO}}'],
    workflowSteps: [
      'Escrever roteiro com gancho forte nos primeiros 5 segundos.',
      'Dividir em cenas curtas (6s a 12s) com indicação visual clara.',
      'Gerar narração limpa e sincronizar ritmo de legendas e música de fundo.',
      'Exportar em 1080p pronto para Whiteboard Studio, YouTube ou Reels.',
    ],
    deliverables: ['Template de Storyboard Cena-a-Cena', 'Guia de VSL de Alta Conversão (60s e 5min)', 'Checklist de Ritmo, Áudio e Retenção'],
    guardrails: ['Manter frases curtas e fáceis de narrar.', 'Alternar estímulo visual a cada 5-8 segundos.', 'Equilibrar música de fundo abaixo da voz (auto-ducking).'],
    exampleUseCase: 'Criar vídeos de vendas (VSL) e vídeo-aulas animadas no Whiteboard Studio 2.0 da HOT-M em 15 minutos.',
  },
  {
    code: '018',
    name: 'Assistente de Análise de Documentos',
    emoji: '📄',
    category: 'Inteligência Artificial',
    format: 'OPERATIONAL_KIT',
    suggestedPriceKz: 20000,
    summary:
      'Ferramenta prática de análise inteligente de PDFs, contratos, relatórios, propostas e regulamentos: extração de cláusulas críticas, riscos, prazos, tabelas e resumo executivo.',
    rolePrompt:
      'Atua como Analista Documental Sénior. Examina documentos extensos e devolve: Resumo Executivo em 1 minuto, Pontos Críticos e Riscos, Prazos e Obrigações, Dados Numéricos Extraídos e Perguntas de Clarificação.',
    coreVariables: ['{{TIPO_DOCUMENTO}}', '{{OBJETIVO_ANALISE}}', '{{TEXTO_DOCUMENTO}}', '{{PONTOS_SENSIVEIS}}'],
    workflowSteps: [
      'Classificar tipo de documento e identificar partes envolvidas.',
      'Extrair obrigações, valores, datas-limite e penalidades.',
      'Destacar cláusulas ambíguas ou riscos ocultos com nível de severidade.',
      'Gerar tabela resumo pronta para decisão ou revisão jurídica/financeira.',
    ],
    deliverables: ['Extrator de Riscos e Obrigações', 'Comparador de Versões de Documentos', 'Template de Parecer Executivo de 1 Página'],
    guardrails: ['Citar exatamente a secção/cláusula analisada.', 'Nunca substituir aconselhamento jurídico oficial em contratos críticos.', 'Sinalizar dados ausentes no documento.'],
    exampleUseCase: 'Auditar um contrato de prestação de serviços ou edital de concurso em 3 minutos destacando riscos e prazos.',
  },
  {
    code: '019',
    name: 'Sistema Multiagente Especializado',
    emoji: '🕸️',
    category: 'Inteligência Artificial',
    format: 'NOTION_WORKSPACE',
    suggestedPriceKz: 35000,
    summary:
      'Arquitetura avançada de orquestração multiagente (Coordenador + Especialistas + Revisor): protocolos de delegação, estado partilhado, resolução de conflitos e entrega auditada.',
    rolePrompt:
      'Atua como Arquiteto de Sistemas Multiagente. Projeta uma equipa coordenada de agentes especializados (Estrategista, Executor, Crítico/QA e Integrador) com contratos claros de entrada/saída e critério objetivo de conclusão.',
    coreVariables: ['{{OBJETIVO_SISTEMA}}', '{{AGENTES_ESPECIALISTAS}}', '{{FLUXO_DELEGACAO}}', '{{CRITERIO_APROVACAO}}'],
    workflowSteps: [
      'Decompor o objetivo macro em papéis especializados sem sobreposição.',
      'Definir o agente Coordenador e o protocolo de passagem de contexto.',
      'Adicionar agente Revisor/QA independente para validar cada entrega.',
      'Estabelecer limite de iterações, orçamento de tokens e critério de paragem.',
    ],
    deliverables: ['Arquitetura Coordenador + 4 Especialistas + QA', 'Contratos JSON de Handoff entre Agentes', 'Matriz de Controlo de Custo e Latência'],
    guardrails: ['Evitar loops infinitos entre agentes (definir max_turns).', 'Cada agente tem responsabilidade única e clara.', 'Validar saída final antes de apresentar ao utilizador.'],
    exampleUseCase: 'Criar uma fábrica autónoma de conteúdo onde 1 agente pesquisa, 1 escreve, 1 cria o roteiro e 1 audita a qualidade.',
  },
  {
    code: '020',
    name: 'Auditor de Qualidade de Sistemas de IA',
    emoji: '🛡️',
    category: 'Inteligência Artificial',
    format: 'OPERATIONAL_KIT',
    suggestedPriceKz: 28000,
    summary:
      'Framework profissional de auditoria, QA e governança para sistemas de IA: testes de alucinação, segurança contra prompt injection, avaliação de custo/latência e scorecard de prontidão.',
    rolePrompt:
      'Atua como Auditor Sénior de Qualidade e Segurança em IA (AI QA & Governance). Avalia prompts, agentes e pipelines de IA em 6 dimensões: Precisão, Segurança, Privacidade, Consistência, Latência e Custo.',
    coreVariables: ['{{SISTEMA_IA}}', '{{CASOS_USO}}', '{{RISCOS_NEGOCIO}}', '{{EXEMPLOS_SAIDA}}', '{{LIMITE_CUSTO}}'],
    workflowSteps: [
      'Executar bateria de 20 casos de teste (normais, extremos e adversariais).',
      'Medir taxa de alucinação, aderência ao formato e vazamento de instruções.',
      'Avaliar custo médio por execução e tempo de resposta (P95).',
      'Emitir Scorecard (0–100) com plano priorizado de correções.',
    ],
    deliverables: ['Scorecard de Auditoria IA (6 Dimensões)', 'Suite de 20 Testes Adversariais & Prompt Injection', 'Relatório Executivo Go / No-Go para Produção'],
    guardrails: ['Testar sempre dados sensíveis (PII) e tentativas de bypass.', 'Exigir critérios objetivos e reproduzíveis.', 'Documentar cada vulnerabilidade com correção concreta.'],
    exampleUseCase: 'Certificar um agente de atendimento ou sistema de IA antes de colocá-lo em produção para milhares de clientes.',
  },
];

function slugifyCode(code: string, name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 44);
  return `template-${code}-${slug}`;
}

/**
 * Converte qualquer um dos 20 templates do catálogo num pacote completo
 * GeneratedSellableTemplate pronto para pré-visualizar, baixar (.md) ou publicar direto na HOT-M!
 */
export function buildReadyAiTemplateAsset(spec: ReadyAiTemplateSpec): GeneratedSellableTemplate {
  const rawContent = `# ${spec.emoji} [${spec.code}] ${spec.name}
> **Categoria:** ${spec.category} • **Padrão Oficial HOT-M (Angola & CPLP)**  
> **Preço comercial sugerido:** ${spec.suggestedPriceKz.toLocaleString('pt-AO')} Kz

---

## 1. Resumo Executivo & Proposta de Valor
${spec.summary}

**Caso de Uso Real:**  
${spec.exampleUseCase}

---

## 2. Master Prompt Pronto a Usar (Copiar & Colar)
\`\`\`text
${spec.rolePrompt}

VARIÁVEIS DE ENTRADA:
${spec.coreVariables.map((v) => `- ${v}: [Preencher aqui]`).join('\n')}

REGRAS OBRIGATÓRIAS:
${spec.guardrails.map((g, i) => `${i + 1}. ${g}`).join('\n')}
\`\`\`

---

## 3. Fluxo de Execução Passo a Passo
${spec.workflowSteps.map((s, i) => `${i + 1}. **Etapa ${i + 1}:** ${s}`).join('\n')}

---

## 4. Entregáveis Incluídos neste Template
${spec.deliverables.map((d) => `- [x] ${d}`).join('\n')}

---

## 5. Checklist de Qualidade & Segurança
${spec.guardrails.map((g) => `- [ ] ${g}`).join('\n')}

---

## 6. Guia Rápido para o Comprador
1. Copie o **Master Prompt** da Secção 2 para o ChatGPT, Claude, Gemini ou Estúdio IA da HOT-M.
2. Substitua todas as variáveis entre \`{{...}}\` pelos dados reais do seu projeto.
3. Siga as 4 etapas do **Fluxo de Execução** para obter o resultado final profissional.
4. Valide a entrega com a **Checklist de Qualidade** antes de publicar ou enviar ao cliente.
`;

  return {
    kind: 'TEMPLATE',
    title: `${spec.code} — ${spec.name}`,
    format: spec.format,
    niche: spec.category,
    summary: spec.summary,
    fileName: `${slugifyCode(spec.code, spec.name)}.md`,
    mimeType: 'text/markdown',
    rawContent,
    sections: [
      { name: '1. Resumo & Caso de Uso', purpose: 'Contextualização comercial e aplicação prática' },
      { name: '2. Master Prompt Copiável', purpose: 'Prompt estruturado pronto para ChatGPT, Claude, Gemini e Groq' },
      { name: '3. Fluxo de Execução (4 Etapas)', purpose: 'Processo passo a passo para resultados consistentes' },
      { name: '4. Entregáveis & Variáveis', purpose: 'Estrutura personalizável para qualquer cliente ou nicho' },
      { name: '5. Guardrails & Checklist QA', purpose: 'Regras anti-erro e garantia de qualidade profissional' },
    ],
    buyerSetupSteps: [
      'Abra o ficheiro do template no Notion, Google Docs ou editor Markdown.',
      'Copie o Master Prompt da Secção 2 e preencha as variáveis {{...}}.',
      'Execute as 4 etapas do fluxo de trabalho na sua ferramenta de IA preferida.',
      'Revise a saída final usando a Checklist de Qualidade incluída.',
    ],
    generatedBy: 'HOTM_BUILDER_ENGINE',
  };
}
