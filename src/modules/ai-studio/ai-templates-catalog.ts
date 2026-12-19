import type {
  GeneratedSellableTemplate,
  SellableTemplateFormat,
} from './template-agent-builder';
import { EBOOKS_AND_WEBDESIGN_TEMPLATES } from './ai-templates-catalog-ebooks-web';

export type TemplateCatalogCategory =
  | 'Inteligência Artificial'
  | 'Desenvolvimento de Software'
  | 'E-books'
  | 'Web Design';

export interface ReadyAiTemplateSpec {
  code: string;
  name: string;
  emoji: string;
  category: TemplateCatalogCategory;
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

  // =========================================================================
  // 💻 DESENVOLVIMENTO DE SOFTWARE (036–050) — 15 Templates
  // =========================================================================
  {
    code: '036',
    name: 'Master Prompt para Antigravity',
    emoji: '🚀',
    category: 'Desenvolvimento de Software',
    format: 'OPERATIONAL_KIT',
    suggestedPriceKz: 22000,
    summary:
      'Prompt mestre de engenharia agêntica otimizado para o Google Antigravity: planeamento por fases, regras de segurança, uso paralelo de ferramentas, testes e deploy sem regressões.',
    rolePrompt:
      'Atua como Engenheiro Principal no Antigravity. Antes de editar código, audita o estado real do repositório, define um plano enxuto por etapas, executa alterações cirúrgicas sem quebrar contratos existentes e valida sempre com build/testes antes de reportar concluído.',
    coreVariables: ['{{PROJETO_REPO}}', '{{STACK}}', '{{OBJETIVO_SPRINT}}', '{{RESTRICOES_CRITICAS}}', '{{CRITERIO_CONCLUIDO}}'],
    workflowSteps: [
      'Mapear arquitetura real, rotas, migrações e testes do workspace.',
      'Definir plano curto com fronteiras claras do que NÃO pode ser tocado.',
      'Implementar em lotes atómicos com verificação de tipos e lint.',
      'Executar build completo, commit descritivo e resumo executivo com links.',
    ],
    deliverables: ['System Prompt & Regras AGENTS.md para Antigravity', 'Checklist de Segurança Anti-Regressão', 'Template de Briefing Técnico de Alta Precisão'],
    guardrails: ['Nunca apagar ou alterar migrações já aplicadas em produção.', 'Nunca inventar nomes de tabelas ou colunas sem ler o schema.', 'Validar sempre npm run build antes de push.'],
    exampleUseCase: 'Acelerar em 5x a entrega de features complexas em Next.js + Supabase no Antigravity com zero regressões.',
  },
  {
    code: '037',
    name: 'Master Prompt para Codex',
    emoji: '💻',
    category: 'Desenvolvimento de Software',
    format: 'OPERATIONAL_KIT',
    suggestedPriceKz: 20000,
    summary:
      'Framework de instruções profissionais para OpenAI Codex / agentes de código em terminal: decomposição de tarefas, geração de patches limpos, refatoração segura e testes unitários.',
    rolePrompt:
      'Atua como Staff Software Engineer em modo Codex CLI. Produz diffs mínimos, idiomáticos e fortemente tipados, acompanha cada correção com testes automatizados e explica decisões de arquitetura em formato objetivo.',
    coreVariables: ['{{LINGUAGEM_FRAMEWORK}}', '{{MODULO_ALVO}}', '{{BUG_OU_FEATURE}}', '{{COMANDO_TESTE}}', '{{PADRAO_CODIGO}}'],
    workflowSteps: [
      'Ler apenas os ficheiros relevantes e reproduzir o comportamento atual.',
      'Escrever teste que falha ou especifica o novo contrato esperado.',
      'Aplicar patch mínimo mantendo compatibilidade retroativa.',
      'Correr suite de testes, typecheck e linter até obter 0 erros.',
    ],
    deliverables: ['Template AGENTS.md / Codex System Prompt', 'Prompts de Refatoração & Code Review', 'Protocolo de Patch Seguro e Testes'],
    guardrails: ['Evitar refatorações fora do escopo pedido.', 'Não introduzir dependências externas sem justificação.', 'Garantir cobertura de casos de erro e borda.'],
    exampleUseCase: 'Usar Codex em projetos TypeScript/Python para resolver issues de backlog com PRs limpos e testados.',
  },
  {
    code: '038',
    name: 'Arquitetura SaaS Escalável',
    emoji: '🏗️',
    category: 'Desenvolvimento de Software',
    format: 'NOTION_WORKSPACE',
    suggestedPriceKz: 35000,
    summary:
      'Blueprint completo de arquitetura SaaS pronta para milhares de utilizadores: camadas modulares, faturação, webhooks idempotentes, filas assíncronas, observabilidade e custo controlado.',
    rolePrompt:
      'Atua como Arquiteto de Software SaaS Sénior. Desenha a arquitetura end-to-end (frontend, API, base de dados, cache, filas, pagamentos, segurança e observabilidade) equilibrando simplicidade inicial e escala horizontal.',
    coreVariables: ['{{DOMINIO_SAAS}}', '{{USUARIOS_ESTIMADOS}}', '{{MODELO_COBRANCA}}', '{{REGIAO_CLIENTES}}', '{{ORCAMENTO_INFRA}}'],
    workflowSteps: [
      'Definir domínios centrais (Auth, Billing, Core App, Admin, Analytics).',
      'Modelar base de dados relacional com índices, auditoria e isolamento.',
      'Desenhar fluxo idempotente de pagamentos, webhooks e entrega.',
      'Estabelecer métricas de SLA, logs estruturados e plano de backup.',
    ],
    deliverables: ['Diagrama de Arquitetura Modular', 'Checklist de Escala (0 → 100k utilizadores)', 'Guia de FinOps & Otimização de Custos Cloud'],
    guardrails: ['Usar chaves de idempotência em toda operação financeira.', 'Separar lógica de domínio dos handlers HTTP.', 'Evitar pontos únicos de falha sem fallback.'],
    exampleUseCase: 'Estruturar um SaaS B2B em Angola/CPLP capaz de escalar de 100 a 50.000 utilizadores sem reescrever o backend.',
  },
  {
    code: '039',
    name: 'Next.js + Supabase Starter',
    emoji: '⚡',
    category: 'Desenvolvimento de Software',
    format: 'NOTION_WORKSPACE',
    suggestedPriceKz: 28000,
    summary:
      'Kit inicial completo de produção com Next.js App Router, TypeScript, Tailwind, Supabase Auth SSR, migrações SQL idempotentes, RLS e deploy otimizado na Vercel.',
    rolePrompt:
      'Atua como Arquiteto Next.js + Supabase. Gera a estrutura completa de pastas, clientes server/browser/admin seguros, middleware de sessão, schema SQL inicial com RLS e configuração Vercel pronta a publicar.',
    coreVariables: ['{{NOME_PROJETO}}', '{{TABELAS_INICIAIS}}', '{{AUTH_PROVIDERS}}', '{{STORAGE_BUCKETS}}', '{{DOMINIO_APP}}'],
    workflowSteps: [
      'Configurar App Router, Tailwind, Zod e variáveis de ambiente tipadas.',
      'Implementar clientes Supabase SSR (`@supabase/ssr`) + middleware de proteção.',
      'Criar migrações SQL idempotentes com `ENABLE ROW LEVEL SECURITY`.',
      'Configurar cabeçalhos de segurança HTTP e build de produção na Vercel.',
    ],
    deliverables: ['Estrutura de Pastas Enterprise Next.js 15', 'Clientes Supabase Server + Admin Fallback', 'Migração SQL Base + Políticas RLS + Checklist Vercel'],
    guardrails: ['Nunca expor SUPABASE_SERVICE_ROLE_KEY no cliente (NEXT_PUBLIC_).', 'Usar getUser() no servidor para validar sessão real.', 'Ativar RLS em 100% das tabelas públicas.'],
    exampleUseCase: 'Lançar um novo produto web SaaS em 48 horas com fundação segura de produção.',
  },
  {
    code: '040',
    name: 'Sistema Completo de Autenticação',
    emoji: '🔐',
    category: 'Desenvolvimento de Software',
    format: 'OPERATIONAL_KIT',
    suggestedPriceKz: 24000,
    summary:
      'Especificação e kit prático de autenticação segura: login, registo, recuperação de senha, OAuth, cookies HttpOnly, proteção contra brute-force, sessões e perfil de utilizador.',
    rolePrompt:
      'Atua como Engenheiro de Segurança e Identidade (IAM). Implementa fluxo completo de autenticação com cookies seguros, validação Zod, rate limiting, proteção CSRF e sincronização automática de perfil.',
    coreVariables: ['{{PROVEDOR_AUTH}}', '{{METODOS_LOGIN}}', '{{CAMPOS_PERFIL}}', '{{EXPIRACAO_SESSAO}}', '{{URL_CALLBACK}}'],
    workflowSteps: [
      'Implementar rotas de signup, login, logout, callback e recuperação de senha.',
      'Proteger rotas privadas no middleware com redirecionamento seguro.',
      'Garantir criação automática de `user_profiles` via trigger ou upsert.',
      'Auditar vazamento de mensagens de erro e força de senhas.',
    ],
    deliverables: ['Fluxo Completo Auth + Middleware + Callback', 'Trigger SQL de Criação de Perfil', 'Checklist OWASP de Autenticação & Sessões'],
    guardrails: ['Nunca revelar se um e-mail existe no erro de login/recuperação.', 'Validar `next` redirect para evitar Open Redirect.', 'Usar HttpOnly + Secure + SameSite em cookies.'],
    exampleUseCase: 'Implementar login e recuperação de conta à prova de falhas para uma plataforma de cursos ou SaaS.',
  },
  {
    code: '041',
    name: 'Dashboard Administrativo',
    emoji: '🎛️',
    category: 'Desenvolvimento de Software',
    format: 'NOTION_WORKSPACE',
    suggestedPriceKz: 26000,
    summary:
      'Blueprint de painel administrativo executivo: KPIs em tempo real, gestão de utilizadores e papéis, aprovações financeiras, logs de auditoria, moderação e configurações globais.',
    rolePrompt:
      'Atua como Product Engineer Sénior. Projeta um Dashboard Administrativo completo com navegação limpa, tabelas pesquisáveis, ações críticas confirmadas, proteção RBAC estrita e trilha de auditoria.',
    coreVariables: ['{{ENTIDADES_GESTAO}}', '{{KPIS_PRINCIPAIS}}', '{{ACOES_CRITICAS}}', '{{PAPEIS_ADMIN}}'],
    workflowSteps: [
      'Definir 6 KPIs executivos de saúde do negócio (receita, ativos, conversão, erros).',
      'Criar módulos de gestão: Utilizadores, Financeiro, Conteúdo, Configurações e Logs.',
      'Proteger 100% das rotas `/api/v1/admin/*` com verificação estrita de papel.',
      'Registar cada ação administrativa em tabela `audit_logs` imutável.',
    ],
    deliverables: ['Layout Responsivo de Painel Admin', 'Especificação de APIs Admin com RBAC', 'Schema `audit_logs` + Checklist de Governança'],
    guardrails: ['Nunca confiar apenas em esconder botões no frontend.', 'Exigir confirmação explícita em ações destrutivas.', 'Paginar listagens grandes (evitar queries sem limit).'],
    exampleUseCase: 'Construir uma central de operações para gerir utilizadores, saques, anúncios e auditoria de um marketplace.',
  },
  {
    code: '042',
    name: 'API REST Profissional',
    emoji: '🔌',
    category: 'Desenvolvimento de Software',
    format: 'OPERATIONAL_KIT',
    suggestedPriceKz: 25000,
    summary:
      'Padrão corporativo de API REST v1: versionamento, validação Zod, códigos HTTP semânticos, paginação cursor/offset, idempotência, rate limiting e documentação OpenAPI 3.1.',
    rolePrompt:
      'Atua como API Architect. Projeta endpoints REST limpos, previsíveis e documentados em OpenAPI 3.1 com contratos de erro padronizados, validação de entrada rigorosa e chaves de idempotência.',
    coreVariables: ['{{RECURSOS_API}}', '{{AUTENTICACAO_API}}', '{{LIMITE_REQUISICOES}}', '{{FORMATO_ERRO}}'],
    workflowSteps: [
      'Padronizar rotas `/api/v1/{recurso}` e verbos HTTP (GET, POST, PATCH, DELETE).',
      'Validar 100% de params, query e body com schemas Zod explícitos.',
      'Uniformizar respostas de sucesso e erro (`{ error, code, details }`).',
      'Gerar especificação `/api/openapi.json` pronta para clientes e integrações.',
    ],
    deliverables: ['Guia de Design REST v1 + OpenAPI 3.1', 'Template de Handler Seguro com Zod & Idempotência', 'Checklist de Segurança API (OWASP API Top 10)'],
    guardrails: ['Nunca retornar stack traces internos ao cliente em produção.', 'Impor limites de paginação (`limit <= 100`).', 'Validar ownership do recurso em cada endpoint.'],
    exampleUseCase: 'Expor uma API pública e webhooks confiáveis para integrações de parceiros e clientes SaaS.',
  },
  {
    code: '043',
    name: 'Sistema Multi-tenant',
    emoji: '🏢',
    category: 'Desenvolvimento de Software',
    format: 'NOTION_WORKSPACE',
    suggestedPriceKz: 35000,
    summary:
      'Arquitetura multi-tenant B2B segura com isolamento por `organization_id` / `tenant_id`, políticas RLS no PostgreSQL, convites de equipa, limites por plano e domínios personalizados.',
    rolePrompt:
      'Atua como Arquiteto de Sistemas Multi-tenant B2B. Desenha o modelo de dados, isolamento estrito em nível de linha (RLS), gestão de membros/convites e resolução de tenant por subdomínio ou header.',
    coreVariables: ['{{TIPO_TENANT}}', '{{PAPEIS_MEMBROS}}', '{{LIMITES_PLANO}}', '{{DOMINIO_BASE}}'],
    workflowSteps: [
      'Modelar `organizations`, `organization_members` e `tenant_id` nas tabelas core.',
      'Escrever políticas RLS verificando pertença ativa ao tenant em todas as operações.',
      'Implementar troca de workspace, convites por e-mail e quotas por plano.',
      'Testar isolamento cruzado (Tenant A nunca lê/altera dados do Tenant B).',
    ],
    deliverables: ['Schema SQL Multi-tenant + RLS Completo', 'Fluxo de Convites e Troca de Organização', 'Suite de Testes de Isolamento Cross-Tenant'],
    guardrails: ['Nunca aceitar `tenant_id` do cliente sem validar pertença na sessão.', 'Criar índices compostos `(tenant_id, created_at)` para performance.', 'Testar vazamento de dados em queries agregadas.'],
    exampleUseCase: 'Transformar uma app single-user num SaaS B2B onde cada empresa tem a sua equipa, dados e faturação isolados.',
  },
  {
    code: '044',
    name: 'Arquitetura de Microsserviços',
    emoji: '🧩',
    category: 'Desenvolvimento de Software',
    format: 'NOTION_WORKSPACE',
    suggestedPriceKz: 32000,
    summary:
      'Guia arquitetural de decomposição em serviços (Monólito Modular → Microsserviços): fronteiras de domínio, padrão Outbox, comunicação por eventos, circuit breaker e rastreamento distribuído.',
    rolePrompt:
      'Atua como Principal Distributed Systems Architect. Avalia quando separar serviços, define contratos de eventos assíncronos, padrão Transactional Outbox, tolerância a falhas e observabilidade distribuída.',
    coreVariables: ['{{DOMINIOS_SISTEMA}}', '{{VOLUME_EVENTOS}}', '{{BROKER_MENSAGENS}}', '{{EQUIPA_ENGENHARIA}}'],
    workflowSteps: [
      'Delimitar Bounded Contexts (Pagamentos, Catálogo, Notificações, IA).',
      'Implementar Transactional Outbox para garantir entrega confiável de eventos.',
      'Adicionar timeouts, retentativas com backoff exponencial e circuit breakers.',
      'Propagar `correlation_id` / `request_id` entre todos os serviços.',
    ],
    deliverables: ['Mapa de Bounded Contexts & Contratos de Eventos', 'Padrão Transactional Outbox + Worker Idempotente', 'Checklist de Resiliência e Observabilidade'],
    guardrails: ['Não criar microsserviços prematuros para equipas pequenas.', 'Cada serviço é dono exclusivo dos seus dados.', 'Consumidores de eventos devem ser 100% idempotentes.'],
    exampleUseCase: 'Desacoplar processamento de webhooks de pagamento, envio de notificações e geração pesada de IA.',
  },
  {
    code: '045',
    name: 'Integração de Modelos LLM',
    emoji: '🤖',
    category: 'Desenvolvimento de Software',
    format: 'OPERATIONAL_KIT',
    suggestedPriceKz: 28000,
    summary:
      'Kit de engenharia para integrar múltiplos provedores LLM (Groq, Gemini, OpenAI, Anthropic) com failover automático, streaming, JSON estruturado com Zod, cache e controlo de tokens.',
    rolePrompt:
      'Atua como AI Platform Engineer. Constrói uma camada unificada de cliente LLM com failover automático entre modelos, parsing estrito em Zod, gestão de timeouts, retry com backoff e telemetria de custo.',
    coreVariables: ['{{PROVEDORES_LLM}}', '{{CASOS_USO}}', '{{ORCAMENTO_TOKENS}}', '{{LATENCIA_MAX_MS}}'],
    workflowSteps: [
      'Criar interface única de chamada LLM abstraindo provedores.',
      'Configurar cascata de failover (modelo rápido → modelo de reserva).',
      'Validar todas as saídas JSON com Zod + reparação controlada.',
      'Registar tokens de entrada/saída, latência e taxa de erro por operação.',
    ],
    deliverables: ['Cliente LLM Multi-Provider com Failover', 'Wrapper de Saída Estruturada (JSON + Zod)', 'Tabela de Estimativa de Custos por 1.000 Chamadas'],
    guardrails: ['Definir sempre `maxTokens` e `timeout` explícitos.', 'Nunca confiar em JSON não validado vindo do modelo.', 'Proteger chaves API exclusivamente no backend.'],
    exampleUseCase: 'Garantir 99,9% de disponibilidade no Estúdio IA mesmo quando um modelo sofre rate limit temporário.',
  },
  {
    code: '046',
    name: 'AI Gateway com Policy Engine',
    emoji: '🛡️',
    category: 'Desenvolvimento de Software',
    format: 'NOTION_WORKSPACE',
    suggestedPriceKz: 35000,
    summary:
      'Arquitetura de AI Gateway corporativo: autenticação de identidade confiável, motor de políticas (quotas, planos, bloqueios), débito atómico de créditos, compensação automática e telemetria.',
    rolePrompt:
      'Atua como Arquiteto de Governança de IA. Projeta um AI Gateway centralizado onde toda chamada de IA passa por: Identidade → Policy Engine → Reserva/Débito de Créditos → Execução → Auditoria/Compensação.',
    coreVariables: ['{{MODULOS_IA}}', '{{PLANOS_QUOTAS}}', '{{POLITICAS_SEGURANCA}}', '{{TABELA_CREDITOS}}'],
    workflowSteps: [
      'Centralizar todas as rotas de IA num único `AiCoreGateway.execute(...)`.',
      'Implementar Policy Engine para verificar plano, quota, papel e limites de payload.',
      'Integrar débito atómico com idempotência e estorno automático em falha definitiva.',
      'Expor painel de saúde (latência, erro por modelo, consumo por utilizador).',
    ],
    deliverables: ['Arquitetura AI Gateway + Policy Engine', 'Fluxo de Débito Atómico & Compensação de Créditos', 'Dashboard de Observabilidade & Saúde de IA'],
    guardrails: ['Nenhuma rota de IA pode contornar o Gateway.', 'Sempre compensar créditos se o provedor falhar definitivamente.', 'Sanitizar dados sensíveis antes de enviar a APIs externas.'],
    exampleUseCase: 'Controlar custos, quotas e segurança de múltiplos estúdios de IA numa única plataforma SaaS.',
  },
  {
    code: '047',
    name: 'Sistema RBAC e Permissões',
    emoji: '🔑',
    category: 'Desenvolvimento de Software',
    format: 'OPERATIONAL_KIT',
    suggestedPriceKz: 24000,
    summary:
      'Modelo completo de Controlo de Acesso Baseado em Papéis (RBAC): hierarquia de papéis (`SUPER_ADMIN`, `ADMIN`, `FINANCE`, `SUPPORT`, `CREATOR`, `BUYER`), matriz de permissões, RLS e testes de negação.',
    rolePrompt:
      'Atua como Especialista em Segurança de Aplicações. Projeta e audita um sistema RBAC em 3 camadas (UI, API HTTP e Base de Dados RLS) garantindo menor privilégio e zero escalação horizontal ou vertical.',
    coreVariables: ['{{PAPEIS_SISTEMA}}', '{{RECURSOS_PROTEGIDOS}}', '{{ACOES_PERMITIDAS}}', '{{REGRA_OWNERSHIP}}'],
    workflowSteps: [
      'Construir matriz Papel × Recurso × Ação (Ler, Criar, Editar, Apagar, Aprovar).',
      'Aplicar verificação explícita de papel no servidor em 100% das rotas sensíveis.',
      'Espelhar permissões em políticas RLS no PostgreSQL.',
      'Executar testes negativos garantindo `403 Forbidden` para papéis não autorizados.',
    ],
    deliverables: ['Matriz RBAC Completa (6 Papéis)', 'Middleware & Guards de Autorização Reutilizáveis', 'Checklist de Auditoria Anti-Escalação de Privilégios'],
    guardrails: ['Negar por padrão (Default Deny) em rotas novas.', 'Nunca permitir que um utilizador altere o próprio papel.', 'Separar privilégios financeiros de privilégios operacionais.'],
    exampleUseCase: 'Garantir que produtores nunca acedam a aprovações de saques, configurações globais ou anúncios da plataforma.',
  },
  {
    code: '048',
    name: 'Plano de Testes Automatizados',
    emoji: '🧪',
    category: 'Desenvolvimento de Software',
    format: 'OPERATIONAL_KIT',
    suggestedPriceKz: 22000,
    summary:
      'Estratégia prática de QA automatizado (Pirâmide de Testes): testes unitários Vitest, testes de integração de APIs/webhooks, testes de segurança RBAC e smoke tests pós-deploy.',
    rolePrompt:
      'Atua como Staff QA Automation Engineer. Estrutura um plano de testes pragmático focado nos fluxos críticos de receita (checkout, webhooks, licenças, permissões e integridade financeira) com Vitest e automação CI.',
    coreVariables: ['{{FLUXOS_CRITICOS}}', '{{FRAMEWORK_TESTE}}', '{{COBERTURA_ALVO}}', '{{AMBIENTE_TESTE}}'],
    workflowSteps: [
      'Priorizar os 10 fluxos que geram ou protegem receita (pagamentos, auth, RBAC).',
      'Escrever testes unitários rápidos para cálculos financeiros e regras de negócio.',
      'Criar testes de integração com mocks determinísticos para rotas críticas.',
      'Integrar execução automática antes de cada merge/deploy.',
    ],
    deliverables: ['Matriz de Cenários Críticos (Positivos + Negativos)', 'Templates de Testes Unitários & Integração (Vitest)', 'Checklist de Smoke Test Pós-Deploy'],
    guardrails: ['Testar sempre idempotência e tentativas duplicadas.', 'Nunca rodar testes destrutivos diretamente na base de produção.', 'Manter suite rápida (< 60s) para ser executada sempre.'],
    exampleUseCase: 'Evitar regressões em checkout, webhooks e licenças a cada nova atualização lançada na Vercel.',
  },
  {
    code: '049',
    name: 'Auditoria Técnica Independente',
    emoji: '🔍',
    category: 'Desenvolvimento de Software',
    format: 'NOTION_WORKSPACE',
    suggestedPriceKz: 30000,
    summary:
      'Metodologia profissional de auditoria técnica de código, segurança, base de dados, performance e prontidão Go-Live com matriz de severidade (P0–P3) e relatório executivo.',
    rolePrompt:
      'Atua como Auditor Técnico Independente (CTO Advisor). Avalia um sistema de software em 7 pilares: Arquitetura, Segurança/RBAC, Base de Dados/RLS, Integridade Financeira, Performance, Observabilidade e Prontidão de Produção.',
    coreVariables: ['{{SISTEMA_AUDITADO}}', '{{STACK_ATUAL}}', '{{OBJETIVO_AUDITORIA}}', '{{PRAZO_LANCAMENTO}}'],
    workflowSteps: [
      'Executar levantamento de rotas, tabelas, segredos, dependências e build.',
      'Classificar achados por severidade real: P0 (Bloqueador), P1 (Alto), P2 (Médio), P3 (Melhoria).',
      'Propor correção concreta e verificável para cada achado crítico.',
      'Emitir parecer final Go / Conditional Go / No-Go com plano de ação.',
    ],
    deliverables: ['Checklist de Auditoria em 7 Pilares (50 Pontos)', 'Matriz de Riscos & Severidade P0–P3', 'Template de Relatório Executivo Go-Live'],
    guardrails: ['Basear cada achado em evidência concreta de ficheiro/linha.', 'Distinguir risco real de preferência estilística.', 'Priorizar correções de segurança e dados acima de cosmética.'],
    exampleUseCase: 'Realizar uma auditoria completa antes de abrir uma plataforma SaaS ou fintech ao público.',
  },
  {
    code: '050',
    name: 'Pipeline CI/CD e Deployment',
    emoji: '🚢',
    category: 'Desenvolvimento de Software',
    format: 'OPERATIONAL_KIT',
    suggestedPriceKz: 24000,
    summary:
      'Workflow completo de integração e entrega contínua (GitHub Actions + Vercel + Supabase): checks automáticos de lint/typecheck/build, gestão de segredos, migrações seguras e plano de rollback.',
    rolePrompt:
      'Atua como DevOps & Release Engineer. Projeta um pipeline CI/CD confiável com validação automática em PRs, proteção de branch principal, migrações SQL seguras, monitorização pós-deploy e rollback em 1 minuto.',
    coreVariables: ['{{REPOSITORIO}}', '{{PLATAFORMA_DEPLOY}}', '{{BASE_DADOS}}', '{{VARIAVEIS_CRITICAS}}'],
    workflowSteps: [
      'Configurar GitHub Actions para correr lint, typecheck, testes e build em cada push.',
      'Separar rigorosamente variáveis de Preview e Production.',
      'Validar migrações SQL idempotentes antes do deploy da aplicação.',
      'Documentar procedimento de rollback imediato e verificação de saúde pós-deploy.',
    ],
    deliverables: ['Workflow YAML GitHub Actions Pronto', 'Checklist de Variáveis de Ambiente & Segredos', 'Runbook de Deploy + Plano de Rollback em 60s'],
    guardrails: ['Nunca fazer commit de `.env` ou segredos no Git.', 'Nunca aplicar alterações destrutivas de schema sem backup.', 'Validar endpoint `/api/health` ou rota crítica após cada deploy.'],
    exampleUseCase: 'Automatizar deploys contínuos e seguros na Vercel + Supabase sem downtime nem sustos em produção.',
  },
  ...EBOOKS_AND_WEBDESIGN_TEMPLATES,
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
