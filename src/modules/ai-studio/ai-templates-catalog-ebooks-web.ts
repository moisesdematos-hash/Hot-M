import type { ReadyAiTemplateSpec } from './ai-templates-catalog';

/**
 * PACK 2 DO CATÁLOGO OFICIAL HOT-M:
 * - 📘 E-books (051–065): 15 templates
 * - 🎨 Web Design (086–100): 15 templates
 */
export const EBOOKS_AND_WEBDESIGN_TEMPLATES: ReadyAiTemplateSpec[] = [
  // =========================================================================
  // 📘 E-BOOKS (051–065) — 15 Templates
  // =========================================================================
  {
    code: '051',
    name: 'E-book Premium de Negócios',
    emoji: '💼',
    category: 'E-books',
    format: 'NOTION_WORKSPACE',
    suggestedPriceKz: 18000,
    summary:
      'Estrutura editorial executiva para livros digitais de negócios e gestão: capa de autoridade, 8 capítulos estratégicos, estudos de caso reais, quadros-resumo e plano de implementação.',
    rolePrompt:
      'Atua como Editor-Chefe de Livros de Negócios (estilo Harvard Business Review). Estrutura e redige um e-book executivo com frameworks acionáveis, métricas reais, estudos de caso em Angola/CPLP e conclusões orientadas a ROI.',
    coreVariables: ['{{TITULO_LIVRO}}', '{{SETOR_NEGOCIO}}', '{{PUBLICO_DECISOR}}', '{{PROMESSA_ROI}}', '{{AUTOR}}'],
    workflowSteps: [
      'Definir tese central, promessa comercial e estrutura de 8 capítulos.',
      'Redigir cada capítulo com abertura narrativa, framework visual e caso real.',
      'Inserir caixas de resumo executivo e checklist de decisão por capítulo.',
      'Diagramar no Estúdio Editorial HOT-M e exportar em PDF + EPUB.',
    ],
    deliverables: ['Estrutura Editorial Completa (Capa → Ficha Técnica → 8 Capítulos → Conclusão)', 'Modelos de Estudos de Caso & Quadros Executivos', 'Copy de Capa, Contracapa e Página de Vendas'],
    guardrails: ['Evitar teoria genérica sem aplicação prática.', 'Usar dados e exemplos coerentes com o mercado alvo.', 'Manter parágrafos limpos e leitura escaneável.'],
    exampleUseCase: 'Publicar um e-book de liderança e vendas corporativas para vender a 15.000–25.000 Kz no Hotplace.',
  },
  {
    code: '052',
    name: 'E-book Educativo',
    emoji: '🎓',
    category: 'E-books',
    format: 'NOTION_WORKSPACE',
    suggestedPriceKz: 14000,
    summary:
      'Modelo pedagógico completo para materiais didáticos, apostilas e livros educativos com objetivos de aprendizagem, explicações progressivas, glossário e testes de revisão.',
    rolePrompt:
      'Atua como Designer Instrucional Sénior. Organiza o conteúdo educativo em módulos progressivos com objetivos claros de aprendizagem, analogias simples, exemplos resolvidos e perguntas de autoavaliação.',
    coreVariables: ['{{DISCIPLINA_TEMA}}', '{{NIVEL_ALUNO}}', '{{NUMERO_CAPITULOS}}', '{{OBJETIVO_DIDATICO}}'],
    workflowSteps: [
      'Definir pré-requisitos e resultados esperados de aprendizagem.',
      'Dividir o tema do básico ao avançado em unidades didáticas.',
      'Incluir 1 exemplo resolvido + 3 perguntas de revisão por capítulo.',
      'Fechar com glossário de termos essenciais e gabarito comentado.',
    ],
    deliverables: ['Plano Pedagógico de Capítulos', 'Blocos de Conceito + Analogia + Exercício', 'Glossário + Quiz Final Comentado'],
    guardrails: ['Usar linguagem clara e adequada à faixa do aluno.', 'Nunca saltar etapas lógicas na explicação.', 'Destacar conceitos-chave em caixas visuais.'],
    exampleUseCase: 'Criar apostilas e e-books preparatórios para concursos, exames ou cursos técnicos.',
  },
  {
    code: '053',
    name: 'E-book de Desenvolvimento Pessoal',
    emoji: '🌟',
    category: 'E-books',
    format: 'NOTION_WORKSPACE',
    suggestedPriceKz: 14000,
    summary:
      'Estrutura envolvente para livros de hábitos, produtividade, mindset, inteligência emocional e propósito com histórias inspiradoras, reflexões guiadas e desafio de 21 dias.',
    rolePrompt:
      'Atua como Autor Bestseller de Desenvolvimento Pessoal. Escreve com empatia, profundidade psicológica e clareza prática, combinando histórias reais, ciência comportamental e exercícios diários de transformação.',
    coreVariables: ['{{TEMA_TRANSFORMACAO}}', '{{DOR_LEITOR}}', '{{METODO_AUTOR}}', '{{DESAFIO_DIAS}}'],
    workflowSteps: [
      'Criar introdução empática que espelha exatamente a dor atual do leitor.',
      'Apresentar o método proprietário em pilares memoráveis (3 a 7 passos).',
      'Encerrar cada capítulo com 3 perguntas de reflexão e 1 micro-hábito.',
      'Incluir um Desafio Prático de 21 ou 30 dias no final do livro.',
    ],
    deliverables: ['Arquitetura Bestseller de Transformação', 'Roteiro de Histórias + Lições Práticas', 'Desafio Guiado de 21 Dias Imprimível'],
    guardrails: ['Evitar clichês vazios sem ação prática.', 'Manter tom acolhedor, honesto e motivador.', 'Equilibrar inspiração com passos concretos.'],
    exampleUseCase: 'Lançar um e-book de disciplina, foco ou gestão do tempo com alta taxa de recomendação orgânica.',
  },
  {
    code: '054',
    name: 'E-book de Tecnologia e IA',
    emoji: '🤖',
    category: 'E-books',
    format: 'NOTION_WORKSPACE',
    suggestedPriceKz: 20000,
    summary:
      'Template editorial moderno para livros de Inteligência Artificial, programação, automação e carreira tech: diagramas conceituais, blocos de código/prompts e projetos práticos.',
    rolePrompt:
      'Atua como Autor Técnico Sénior em IA e Engenharia de Software. Explica conceitos avançados de forma cristalina, inclui prompts copiáveis, exemplos de código comentados e 3 projetos reais passo a passo.',
    coreVariables: ['{{TECNOLOGIA_TEMA}}', '{{NIVEL_TECNICO}}', '{{FERRAMENTAS}}', '{{PROJETO_FINAL}}'],
    workflowSteps: [
      'Explicar os fundamentos sem jargão desnecessário.',
      'Construir tutoriais práticos reproduzíveis do zero.',
      'Incluir caixas de "Erro Comum vs Solução Pro" e blocos copiáveis.',
      'Fechar com 1 projeto real completo + lista de ferramentas recomendadas.',
    ],
    deliverables: ['Índice Técnico Progressivo', 'Blocos de Código, Prompts & Arquitetura', '3 Projetos Práticos Passo a Passo'],
    guardrails: ['Validar coerência técnica de todos os comandos e fluxos.', 'Evitar referências rapidamente obsoletas sem explicar o princípio.', 'Manter formatação limpa para leitura em PC e telemóvel.'],
    exampleUseCase: 'Publicar um guia prático de Inteligência Artificial Aplicada aos Negócios na HOT-M.',
  },
  {
    code: '055',
    name: 'Guia Prático Passo a Passo',
    emoji: '🧭',
    category: 'E-books',
    format: 'OPERATIONAL_KIT',
    suggestedPriceKz: 12000,
    summary:
      'Formato direto ao ponto ("Zero Enrolação") para ensinar qualquer habilidade ou processo do ponto A ao ponto B com checklists, tempo estimado por etapa e resultados verificáveis.',
    rolePrompt:
      'Atua como Especialista em Documentação Prática. Transforma um objetivo complexo num guia linear passo a passo onde cada capítulo termina com um resultado tangível concluído pelo leitor.',
    coreVariables: ['{{RESULTADO_FINAL}}', '{{PRAZO_EXECUCAO}}', '{{RECURSOS_NECESSARIOS}}', '{{ETAPAS_PRINCIPAIS}}'],
    workflowSteps: [
      'Listar tudo o que o leitor precisa antes de começar (Pré-Checklist).',
      'Dividir a execução em 5 a 10 passos numerados e cronológicos.',
      'Adicionar estimativa de tempo e "Sinal de Sucesso" em cada passo.',
      'Incluir secção de resolução rápida de problemas (Troubleshooting).',
    ],
    deliverables: ['Estrutura Passo-a-Passo Linear', 'Checklists de Execução por Etapa', 'Guia de Resolução de Problemas Comuns'],
    guardrails: ['Zero enchimento de texto; cada parágrafo move o leitor adiante.', 'Usar verbos no imperativo claros e diretos.', 'Validar a ordem lógica das etapas.'],
    exampleUseCase: 'Criar um guia rápido de "Como Abrir e Legalizar o Seu Negócio em Angola" ou "Como Criar a Sua Primeira Loja Online".',
  },
  {
    code: '056',
    name: 'Manual Profissional',
    emoji: '📘',
    category: 'E-books',
    format: 'OPERATIONAL_KIT',
    suggestedPriceKz: 22000,
    summary:
      'Padrão corporativo de manual técnico, operacional (SOP) ou institucional com normas, procedimentos padronizados, matriz de responsabilidades (RACI), tabelas e anexos.',
    rolePrompt:
      'Atua como Consultor de Processos e Qualidade ISO. Redige um manual profissional rigoroso com numeração hierárquica (1.1, 1.2), procedimentos operacionais padrão (POP/SOP), papéis e indicadores de conformidade.',
    coreVariables: ['{{AREA_OPERACIONAL}}', '{{PUBLICO_INTERNO}}', '{{NORMAS_REGRAS}}', '{{PROCESSOS_CHAVE}}'],
    workflowSteps: [
      'Definir escopo, aplicabilidade, versões e glossário oficial.',
      'Documentar cada procedimento com Entrada → Passos → Responsável → Saída.',
      'Incluir tabela de SLAs, exceções e matriz RACI.',
      'Anexar formulários e checklists auditáveis.',
    ],
    deliverables: ['Estrutura Numerada de Manual Técnico/SOP', 'Templates de Procedimentos Padrão + Matriz RACI', 'Anexos Auditáveis & Controlo de Versão'],
    guardrails: ['Usar terminologia técnica consistente em todo o documento.', 'Evitar ambiguidades em regras de conformidade.', 'Definir claramente responsáveis por cada etapa.'],
    exampleUseCase: 'Vender manuais prontos de RH, Atendimento, Segurança ou Operações para PMEs e consultores.',
  },
  {
    code: '057',
    name: 'Workbook Interativo',
    emoji: '✍️',
    category: 'E-books',
    format: 'NOTION_WORKSPACE',
    suggestedPriceKz: 15000,
    summary:
      'Caderno de exercícios prático e interativo (pronto para preencher em PDF/Notion/impresso) com diagnósticos, tabelas de planeamento, espaços de resposta e acompanhamento semanal.',
    rolePrompt:
      'Atua como Coach e Designer de Experiências Práticas. Cria um Workbook 70% prática / 30% teoria, com testes de auto-diagnóstico, planilhas de metas, perguntas poderosas e trackers visuais.',
    coreVariables: ['{{TEMA_WORKBOOK}}', '{{META_LEITOR}}', '{{DURACAO_PROGRAMA}}', '{{EXERCICIOS_CHAVE}}'],
    workflowSteps: [
      'Abrir com um Diagnóstico Inicial (pontuação de 0 a 10 por pilar).',
      'Alternar 1 página de conceito curto com 2 páginas de exercícios guiados.',
      'Incluir tabelas de metas semanais e rastreadores de progresso.',
      'Fechar com reavaliação final para comprovar a evolução do leitor.',
    ],
    deliverables: ['Diagnóstico Inicial & Final Comparativo', '15 Exercícios Guiados & Planilhas Práticas', 'Tracker Semanal de Hábitos e Metas'],
    guardrails: ['Deixar instruções cristalinas sobre como preencher cada exercício.', 'Equilibrar espaço visual sem poluir a página.', 'Garantir aplicação imediata em menos de 15 min/dia.'],
    exampleUseCase: 'Oferecer um Workbook Prático de Planeamento Financeiro ou Lançamento Digital como produto principal ou Order Bump.',
  },
  {
    code: '058',
    name: 'E-book de Empreendedorismo',
    emoji: '🚀',
    category: 'E-books',
    format: 'NOTION_WORKSPACE',
    suggestedPriceKz: 18000,
    summary:
      'Estrutura completa para livros de empreendedorismo, startups e negócios locais: da ideia à primeira venda, validação, precificação em Kwanzas, equipa, vendas e escala.',
    rolePrompt:
      'Atua como Mentor de Empreendedores e Fundador Experiente. Redige um livro prático cobrindo toda a jornada empreendedora com foco em execução enxuta, caixa positivo, vendas reais e superação de obstáculos.',
    coreVariables: ['{{PERFIL_EMPREENDEDOR}}', '{{MERCADO_LOCAL}}', '{{CAPITAL_FAIXA}}', '{{HISTORIA_AUTOR}}'],
    workflowSteps: [
      'Mapear a jornada completa: Ideia → Validação → Oferta → Primeiras Vendas → Escala.',
      'Incluir planilhas simples de custo, margem e ponto de equilíbrio em Kz.',
      'Apresentar erros fatais de iniciantes e como evitá-los.',
      'Concluir com um Plano de Ação de 30 Dias para tirar o negócio do papel.',
    ],
    deliverables: ['Jornada Completa do Empreendedor (8 Capítulos)', 'Modelos de Precificação & Fluxo de Caixa', 'Plano de 30 Dias para as Primeiras Vendas'],
    guardrails: ['Falar a realidade prática do empreendedor sem romantizar dificuldades.', 'Trazer números e exemplos concretos.', 'Incentivar validação rápida antes de grandes gastos.'],
    exampleUseCase: 'Publicar o livro "Do Zero aos Primeiros 1.000.000 Kz com Negócios Digitais".',
  },
  {
    code: '059',
    name: 'Livro Digital de Marketing',
    emoji: '📣',
    category: 'E-books',
    format: 'NOTION_WORKSPACE',
    suggestedPriceKz: 19000,
    summary:
      'Template de alta conversão para livros de marketing digital, tráfego pago, copywriting, redes sociais e funis de vendas com templates copiáveis, scripts e métricas de campanha.',
    rolePrompt:
      'Atua como Estrategista de Growth e Copywriter Sénior. Estrutura um livro digital de marketing focado em aquisição de clientes, funis previsíveis, scripts de vendas WhatsApp e otimização de anúncios.',
    coreVariables: ['{{ESPECIALIDADE_MKT}}', '{{CANAL_PRINCIPAL}}', '{{PUBLICO_COMPRADOR}}', '{{METRICAS_FOCO}}'],
    workflowSteps: [
      'Ensinar posicionamento, oferta irresistível e psicologia do comprador.',
      'Detalhar estratégias orgânicas e pagas com exemplos de criativos.',
      'Incluir scripts copiáveis de anúncios, páginas de vendas e WhatsApp.',
      'Explicar como ler CTR, CPC, CPL e ROAS para escalar lucro.',
    ],
    deliverables: ['Estrutura de 7 Capítulos de Growth Marketing', 'Swipe File com Scripts & Headlines Copiáveis', 'Guia Prático de Métricas e Escala'],
    guardrails: ['Evitar táticas passageiras sem explicar os fundamentos.', 'Incluir exemplos reais de antes e depois de copy.', 'Manter linguagem persuasiva e objetiva.'],
    exampleUseCase: 'Criar um livro bestseller de Marketing Digital & Vendas no WhatsApp para o mercado angolano.',
  },
  {
    code: '060',
    name: 'E-book de Receitas',
    emoji: '🍳',
    category: 'E-books',
    format: 'NOTION_WORKSPACE',
    suggestedPriceKz: 12000,
    summary:
      'Modelo editorial visual para livros de culinária, confeitaria, dieta fitness ou gastronomia angolana: fichas técnicas padronizadas, ingredientes, tempo, rendimento, custos e dicas do chef.',
    rolePrompt:
      'Atua como Chef Executivo e Editor Gastronómico. Organiza receitas em fichas padronizadas e irresistíveis contendo: Tempo de Preparo, Rendimento, Ingredientes com medidas exatas, Modo de Preparo numerado, Segredo do Chef e Custo/Lucro estimado.',
    coreVariables: ['{{TEMA_CULINARIA}}', '{{QTD_RECEITAS}}', '{{RESTRICAO_DIETA}}', '{{OBJETIVO_COMERCIAL}}'],
    workflowSteps: [
      'Agrupar receitas por categorias lógicas (Entradas, Pratos Principais, Sobremesas, Bebidas).',
      'Padronizar 100% das medidas, temperaturas e tempos de preparo.',
      'Adicionar "Dica do Chef", substituições locais e ficha de preço de venda.',
      'Incluir lista de compras organizada e guia de conservação.',
    ],
    deliverables: ['Template de Ficha de Receita Profissional', 'Estrutura para 30 a 50 Receitas Categorizadas', 'Tabela de Precificação para Vender Comida/Doces'],
    guardrails: ['Usar medidas claras (gramas, colheres, chávenas) acessíveis a qualquer cozinha.', 'Garantir passos cronológicos impossíveis de errar.', 'Destacar alergénicos e tempo de validade.'],
    exampleUseCase: 'Lançar um e-book de "50 Receitas de Confeitaria Lucrativa" ou "Gastronomia Angolana Moderna" na HOT-M.',
  },
  {
    code: '061',
    name: 'E-book de Formação Profissional',
    emoji: '🛠️',
    category: 'E-books',
    format: 'OPERATIONAL_KIT',
    suggestedPriceKz: 18000,
    summary:
      'Estrutura oficial de apostila e manual de capacitação técnica/profissional com competências de mercado, rotinas de trabalho, estudo de casos práticos e avaliação para certificação.',
    rolePrompt:
      'Atua como Coordenador de Formação Profissional. Desenvolve um manual de capacitação orientado à empregabilidade, com competências práticas, normas técnicas, simulações de rotina real e prova de certificação.',
    coreVariables: ['{{PROFISSAO_AREA}}', '{{CARGA_HORARIA}}', '{{COMPETENCIAS_ALVO}}', '{{PUBLICO_FORMANDO}}'],
    workflowSteps: [
      'Definir perfil profissional e competências exigidas pelas empresas.',
      'Estruturar módulos técnicos com procedimentos práticos do dia a dia.',
      'Adicionar simulações de problemas reais de trabalho e boas práticas.',
      'Fechar com avaliação final (20 questões) e orientações de currículo/portfólio.',
    ],
    deliverables: ['Apostila Modular de Formação Profissional', 'Simulações Práticas de Mercado', 'Exame de Avaliação (20 Questões) + Gabarito'],
    guardrails: ['Focar no que o profissional realmente faz no emprego.', 'Manter rigor técnico e clareza didática.', 'Incluir normas de segurança e ética profissional.'],
    exampleUseCase: 'Criar apostilas oficiais para cursos de Contabilidade, RH, Eletricidade, Estética ou Secretariado Executivo.',
  },
  {
    code: '062',
    name: 'Relatório de Investigação',
    emoji: '🔬',
    category: 'E-books',
    format: 'OPERATIONAL_KIT',
    suggestedPriceKz: 24000,
    summary:
      'Template editorial rigoroso para whitepapers, relatórios setoriais, pesquisas de mercado e estudos técnicos: sumário executivo, metodologia, análise de dados, gráficos e recomendações.',
    rolePrompt:
      'Atua como Diretor de Pesquisa e Analista Sénior (estilo McKinsey / Whitepaper Técnico). Redige um relatório de investigação impecável com sumário executivo, metodologia transparente, síntese de dados, quadros comparativos e recomendações estratégicas.',
    coreVariables: ['{{TEMA_ESTUDO}}', '{{METODOLOGIA}}', '{{DADOS_PRINCIPAIS}}', '{{AUDIENCIA_RELATORIO}}'],
    workflowSteps: [
      'Redigir Sumário Executivo de 1 página com os 5 achados mais críticos.',
      'Documentar metodologia, amostra, período e limitações do estudo.',
      'Apresentar resultados com tabelas comparativas e interpretações claras.',
      'Concluir com cenários futuros e recomendações priorizadas.',
    ],
    deliverables: ['Estrutura de Whitepaper / Relatório Executivo', 'Modelos de Tabelas de Dados & Gráficos', 'Secção de Metodologia, Referências e Recomendações'],
    guardrails: ['Nunca fabricar estatísticas ou percentagens sem fonte fornecida.', 'Separar claramente dados observados de projeções.', 'Usar linguagem objetiva, neutra e precisa.'],
    exampleUseCase: 'Publicar um Relatório Anual do Comércio Digital em Angola como produto premium ou íman B2B.',
  },
  {
    code: '063',
    name: 'E-book Ilustrado',
    emoji: '🎨',
    category: 'E-books',
    format: 'NOTION_WORKSPACE',
    suggestedPriceKz: 16000,
    summary:
      'Guia de criação de e-books visualmente ricos (infantil, educativo, lifestyle ou infográfico) combinando texto leve, direção de arte por página e prompts consistentes de ilustração.',
    rolePrompt:
      'Atua como Diretor Editorial Visual e Roteirista de Livros Ilustrados. Cria o texto página-a-página acompanhado da especificação visual e prompt de ilustração com estilo artístico consistente do início ao fim.',
    coreVariables: ['{{TEMA_LIVRO}}', '{{ESTILO_ILUSTRACAO}}', '{{FAIXA_ETARIA_PUBLICO}}', '{{NUM_PAGINAS}}'],
    workflowSteps: [
      'Definir guia visual único (paleta, personagens, traço e iluminação).',
      'Dividir a narrativa em páginas curtas de alto impacto visual.',
      'Escrever o prompt de imagem detalhado para cada página/capítulo.',
      'Montar a diagramação equilibrando imagem, título e texto curto.',
    ],
    deliverables: ['Storyboard Página-a-Página (Texto + Arte)', 'Guia de Consistência de Personagens e Paleta', 'Pack de Prompts de Ilustração para Todas as Páginas'],
    guardrails: ['Manter o mesmo estilo artístico em 100% das ilustrações.', 'Evitar blocos densos de texto em páginas ilustradas.', 'Garantir legibilidade máxima sobre ou ao lado das imagens.'],
    exampleUseCase: 'Criar livros infantis ilustrados, guias visuais de fitness ou infográficos educativos vendáveis.',
  },
  {
    code: '064',
    name: 'E-book de Storytelling',
    emoji: '📖',
    category: 'E-books',
    format: 'NOTION_WORKSPACE',
    suggestedPriceKz: 16000,
    summary:
      'Estrutura narrativa profissional para biografias, memórias, ficção, histórias de marca e livros envolventes usando Jornada do Herói, arco dramático, diálogos vivos e ritmo de leitura.',
    rolePrompt:
      'Atua como Escritor e Editor Literário Sénior. Constrói narrativas envolventes com arcos de personagem memoráveis, conflito bem dosado, cenas sensoriais ("mostrar em vez de apenas contar") e ganchos entre capítulos.',
    coreVariables: ['{{GENERO_HISTORIA}}', '{{PROTAGONISTA}}', '{{CONFLITO_CENTRAL}}', '{{MENSAGEM_TEMA}}'],
    workflowSteps: [
      'Desenhar o arco completo (Mundo Comum → Incidente → Provações → Clímax → Transformação).',
      'Construir fichas de personagens com motivações e falhas reais.',
      'Escrever cenas ricas em ação, diálogo natural e emoção.',
      'Revisar ritmo, voz narrativa e impacto emocional do desfecho.',
    ],
    deliverables: ['Mapa de Arco Narrativo & Capítulos', 'Fichas de Personagens & Cenários', 'Checklist de Revisão Literária & Ritmo'],
    guardrails: ['Mostrar ações e emoções em vez de explicar tudo abstratamente.', 'Manter consistência de tempo verbal e ponto de vista.', 'Terminar cada capítulo com gancho para o seguinte.'],
    exampleUseCase: 'Escrever um livro de história inspiradora, ficção ou branding narrativo pronto para publicar.',
  },
  {
    code: '065',
    name: 'E-book Comercial Pronto para Publicação',
    emoji: '🏆',
    category: 'E-books',
    format: 'NOTION_WORKSPACE',
    suggestedPriceKz: 22000,
    summary:
      'Kit editorial completo "Chave-na-Mão" para publicar e vender na HOT-M hoje: livro estruturado + capa comercial + ficha catalográfica + página de vendas + anúncios + entrega automática.',
    rolePrompt:
      'Atua como Diretor Editorial e Estrategista de Lançamento de Infoprodutos. Entrega o pacote comercial completo de um e-book pronto a faturar: manuscrito estruturado, copy da capa, descrição para o Hotplace, 5 anúncios e mensagens de WhatsApp.',
    coreVariables: ['{{TITULO_COMERCIAL}}', '{{NICHO}}', '{{PRECO_KZ}}', '{{PUBLICO_ALVO}}', '{{BONUS_INCLUSO}}'],
    workflowSteps: [
      'Criar título magnético, subtítulo de benefício e índice irresistível.',
      'Estruturar conteúdo de alto valor percebido + páginas de bónus/CTA.',
      'Gerar textos da capa, contracapa, descrição Hotplace e FAQ.',
      'Exportar PDF final e vincular diretamente à entrega automática HOT-M.',
    ],
    deliverables: ['Estrutura Completa do E-book + Bónus', 'Kit de Lançamento (Descrição Hotplace + 5 Anúncios + 3 WhatsApps)', 'Checklist Final de Publicação & Prontidão Comercial'],
    guardrails: ['Alinhar 100% a promessa da capa com o conteúdo real entregue.', 'Incluir página final com CTA para o próximo produto (upsell).', 'Revisar ortografia em Português antes de exportar PDF.'],
    exampleUseCase: 'Ir do zero a um e-book publicado e pronto a vender no Hotplace em menos de 1 dia.',
  },

  // =========================================================================
  // 🎨 WEB DESIGN (086–100) — 15 Templates
  // =========================================================================
  {
    code: '086',
    name: 'Landing Page SaaS Premium',
    emoji: '🚀',
    category: 'Web Design',
    format: 'LANDING_PAGE_HTML',
    suggestedPriceKz: 25000,
    summary:
      'Arquitetura e código de Landing Page SaaS de alta conversão: Hero com demo visual, logos de prova social, grelha Bento de funcionalidades, tabela de planos em Kwanzas/USD e FAQ.',
    rolePrompt:
      'Atua como Principal Product Designer & Frontend Engineer. Projeta uma Landing Page SaaS moderna, ultra-rápida e responsiva com hierarquia visual impecável, secção Hero acima da dobra, Bento Grid, pricing claro e CTAs de alta conversão.',
    coreVariables: ['{{NOME_SAAS}}', '{{PROMESSA_HERO}}', '{{PLANOS_PRECOS}}', '{{COR_MARCA}}', '{{CTA_PRINCIPAL}}'],
    workflowSteps: [
      'Definir Hero com headline forte, subtítulo claro, CTA primário e mockup do produto.',
      'Construir Bento Grid com os 4–6 benefícios técnicos em linguagem de resultado.',
      'Adicionar tabela de preços transparente (Mensal/Anual) com destaque no plano recomendado.',
      'Encerrar com depoimentos verificados, FAQ e CTA final de conversão.',
    ],
    deliverables: ['Blueprint Wireframe + Copy Completa da Landing Page', 'Estrutura HTML/Tailwind Responsiva (Mobile-First)', 'Checklist CRO (Conversion Rate Optimization) & SEO'],
    guardrails: ['Manter 1 objetivo principal por página (sem distrações).', 'Garantir contraste acessível (WCAG AA) e carregamento rápido.', 'Testar layout em 375px (telemóvel) e 1440px (desktop).'],
    exampleUseCase: 'Lançar a página oficial de vendas de um software SaaS integrado ao checkout e licenças da HOT-M.',
  },
  {
    code: '087',
    name: 'Website Institucional',
    emoji: '🏛️',
    category: 'Web Design',
    format: 'LANDING_PAGE_HTML',
    suggestedPriceKz: 22000,
    summary:
      'Estrutura completa de website corporativo de credibilidade para empresas, consultorias e instituições: Home, Sobre Nós, Serviços, Projetos/Clientes, Equipa, Contacto e WhatsApp.',
    rolePrompt:
      'Atua como Diretor Criativo Web. Projeta um Website Institucional elegante e confiável com navegação intuitiva, apresentação clara da empresa, serviços detalhados, certificações e captura de contactos B2B.',
    coreVariables: ['{{NOME_EMPRESA}}', '{{SETOR_ATUACAO}}', '{{SERVICOS}}', '{{CIDADE_PAIS}}', '{{CONTACTOS}}'],
    workflowSteps: [
      'Estruturar arquitetura de informação (Home, Empresa, Serviços, Casos, Contactos).',
      'Criar Hero corporativo com proposta de valor e indicadores de confiança.',
      'Apresentar serviços em cards claros com botão direto para pedido de orçamento.',
      'Integrar formulário de contacto, mapa, WhatsApp flutuante e rodapé legal.',
    ],
    deliverables: ['Mapa do Site + Wireframe de 5 Páginas', 'Copy Institucional Completa + Meta Tags SEO', 'Checklist de Credibilidade, Performance e LGPD/Privacidade'],
    guardrails: ['Evitar textos institucionais genéricos sem prova concreta.', 'Garantir contacto visível em menos de 1 clique.', 'Otimizar imagens e fontes para conexões móveis.'],
    exampleUseCase: 'Entregar websites institucionais profissionais para empresas em Angola em tempo recorde.',
  },
  {
    code: '088',
    name: 'Dashboard SaaS Moderno',
    emoji: '📊',
    category: 'Web Design',
    format: 'NOTION_WORKSPACE',
    suggestedPriceKz: 28000,
    summary:
      'Especificação UI/UX completa de Dashboard SaaS moderno: barra lateral recolhível, topbar com busca `Ctrl+K`, 4 KPIs principais, gráficos limpos, tabela filtrável e modo claro/escuro.',
    rolePrompt:
      'Atua como Staff UI/UX Designer de SaaS (estilo Linear / Stripe / Vercel). Projeta um Dashboard limpo, denso na medida certa e sem ruído visual, com estados vazios, skeletons de carregamento e responsividade completa.',
    coreVariables: ['{{NOME_APP}}', '{{METRICAS_KPIS}}', '{{TABELA_PRINCIPAL}}', '{{ACOES_RAPIDAS}}', '{{TEMA_COR}}'],
    workflowSteps: [
      'Definir navegação lateral enxuta (máx. 7 itens principais) + menu de perfil.',
      'Projetar faixa superior de 4 KPIs com variação percentual.',
      'Criar área principal com gráfico de tendência + tabela pesquisável com ações rápidas.',
      'Especificar estados Empty, Loading Skeleton, Error e Dark Mode.',
    ],
    deliverables: ['Especificação Completa de Layout & Componentes', 'Tokens de Cor Light/Dark + Espaçamento', 'Checklist de Usabilidade & Acessibilidade SaaS'],
    guardrails: ['Evitar excesso de cores competindo pela atenção.', 'Usar tipografia tabular (`tabular-nums`) em valores monetários.', 'Garantir que a ação mais frequente esteja a 1 clique.'],
    exampleUseCase: 'Desenhar o painel principal de um SaaS de gestão, CRM, finanças ou educação.',
  },
  {
    code: '089',
    name: 'Marketplace Digital',
    emoji: '🏪',
    category: 'Web Design',
    format: 'NOTION_WORKSPACE',
    suggestedPriceKz: 30000,
    summary:
      'Blueprint UI/UX de Marketplace multi-vendedor (estilo Amazon/Hotmart): barra de pesquisa inteligente, filtros por categoria/preço, cards de produto com badges, página de detalhes e vitrine do vendedor.',
    rolePrompt:
      'Atua como Arquiteto de UX para Marketplaces. Projeta a jornada completa de descoberta e compra: vitrine com curadoria, filtros rápidos, cards ricos em prova social, página de produto persuasiva e checkout sem fricção.',
    coreVariables: ['{{NOME_MARKETPLACE}}', '{{CATEGORIAS}}', '{{MOEDA_LOCAL}}', '{{TIPOS_PRODUTO}}'],
    workflowSteps: [
      'Criar topo com busca instantânea, categorias rápidas e destaques.',
      'Desenhar card de produto equilibrado (capa, badge, título, nota, preço e CTA).',
      'Estruturar página de detalhes com galeria, benefícios, avaliações verificadas e garantia.',
      'Otimizar vitrine pública do vendedor com selos de confiança.',
    ],
    deliverables: ['Arquitetura Completa de Vitrine + Filtros + Detalhes', 'Especificação de Cards & Badges de Conversão', 'Checklist de UX de Descoberta e Checkout'],
    guardrails: ['Manter filtros acessíveis no mobile sem bloquear o ecrã.', 'Exibir preço e garantia com total transparência.', 'Priorizar velocidade de carregamento nas imagens da grelha.'],
    exampleUseCase: 'Projetar um marketplace de produtos digitais, serviços locais ou classificados premium.',
  },
  {
    code: '090',
    name: 'Loja Virtual Profissional',
    emoji: '🛒',
    category: 'Web Design',
    format: 'LANDING_PAGE_HTML',
    suggestedPriceKz: 25000,
    summary:
      'Modelo completo de E-commerce de alta conversão: banner promocional, vitrine por coleções, página de produto com variações, carrinho deslizante (drawer), cupões e checkout expresso.',
    rolePrompt:
      'Atua como Especialista em UX de E-commerce. Projeta uma loja virtual moderna com foco máximo em adicionar ao carrinho e finalizar compra, incluindo barra de frete/bónus, provas de confiança e carrinho lateral.',
    coreVariables: ['{{NOME_LOJA}}', '{{NICHO_PRODUTOS}}', '{{METODOS_PAGAMENTO}}', '{{POLITICA_ENTREGA}}'],
    workflowSteps: [
      'Montar vitrine principal com oferta em destaque e coleções visuais.',
      'Criar página de produto com fotos em destaque, preço, botão comprar fixo e avaliações.',
      'Implementar carrinho lateral com cálculo imediato, cupão e sugestão de Order Bump.',
      'Reduzir o checkout ao mínimo de campos necessários.',
    ],
    deliverables: ['Wireframe Completo (Home + Produto + Carrinho + Checkout)', 'Guia de Elementos de Confiança e Urgência Ética', 'Checklist de Otimização Mobile Commerce'],
    guardrails: ['Nunca surpreender o cliente com taxas ocultas no último passo.', 'Manter botão "Comprar" sempre visível no mobile.', 'Exibir selos de pagamento local (Multicaixa/Transferência).'],
    exampleUseCase: 'Criar lojas online profissionais para marcas de moda, eletrónica, cosméticos ou infoprodutos.',
  },
  {
    code: '091',
    name: 'Plataforma de Cursos Online',
    emoji: '🎓',
    category: 'Web Design',
    format: 'NOTION_WORKSPACE',
    suggestedPriceKz: 26000,
    summary:
      'Design UI/UX de Área de Membros estilo Netflix/Hotmart: catálogo de cursos, player de vídeo cinema, barra de progresso, lista lateral de módulos/aulas, materiais de apoio, comentários e certificado.',
    rolePrompt:
      'Atua como Product Designer de EdTech/LMS. Projeta uma Área de Membros imersiva que maximiza a taxa de conclusão do aluno, com player focado, navegação rápida entre aulas, download de anexos e emissão de certificado.',
    coreVariables: ['{{NOME_ESCOLA}}', '{{FORMATO_AULAS}}', '{{RECURSOS_ALUNO}}', '{{CERTIFICADO}}'],
    workflowSteps: [
      'Criar Biblioteca do Aluno com progresso visual e botão "Continuar de onde parou".',
      'Desenhar sala de aula com player 16:9, sidebar de módulos e botões Anterior/Próxima aula.',
      'Adicionar abas de Materiais Complementares, Comentários/Dúvidas e Tutor IA.',
      'Integrar desbloqueio automático de Certificado ao atingir 100%.',
    ],
    deliverables: ['UX Completa da Biblioteca + Sala de Aula + Certificado', 'Especificação de Gamificação e Progresso', 'Checklist de Experiência do Aluno (Mobile & Desktop)'],
    guardrails: ['Eliminar distrações durante a reprodução do vídeo.', 'Salvar progresso da aula automaticamente.', 'Garantir acesso fácil aos PDFs e bónus da aula.'],
    exampleUseCase: 'Desenhar uma academia online ou escola digital premium com experiência memorável para alunos.',
  },
  {
    code: '092',
    name: 'Website de Portefólio',
    emoji: '✨',
    category: 'Web Design',
    format: 'LANDING_PAGE_HTML',
    suggestedPriceKz: 16000,
    summary:
      'Portefólio pessoal de alto impacto para designers, programadores, fotógrafos, consultores e freelancers: apresentação forte, galeria de estudos de caso, serviços, depoimentos e contacto rápido.',
    rolePrompt:
      'Atua como Diretor de Arte de Portefólios Criativos. Projeta um portefólio minimalista e memorável que destaca os melhores projetos com narrativa Problema → Solução → Resultado e converte visitantes em clientes.',
    coreVariables: ['{{NOME_PROFISSIONAL}}', '{{ESPECIALIDADE}}', '{{PROJETOS_DESTAQUE}}', '{{CONTACTO_WHATSAPP}}'],
    workflowSteps: [
      'Abrir com posicionamento claro em 1 frase + foto profissional + CTA de contacto.',
      'Apresentar 4 a 6 projetos em formato Estudo de Caso (não apenas imagens soltas).',
      'Listar serviços oferecidos e processo de trabalho em 3 etapas.',
      'Fechar com depoimentos de clientes e botão direto para agendamento/WhatsApp.',
    ],
    deliverables: ['Layout Minimalista Responsivo (HTML/Tailwind)', 'Template de Estudo de Caso que Vende', 'Checklist de Marca Pessoal & SEO'],
    guardrails: ['Qualidade acima de quantidade: mostrar só os melhores trabalhos.', 'Destacar resultados reais alcançados para clientes.', 'Manter carregamento instantâneo.'],
    exampleUseCase: 'Criar um portefólio de elite para fechar projetos internacionais e clientes premium.',
  },
  {
    code: '093',
    name: 'Landing Page de Conversão',
    emoji: '🎯',
    category: 'Web Design',
    format: 'LANDING_PAGE_HTML',
    suggestedPriceKz: 20000,
    summary:
      'Estrutura científica de Landing Page de resposta direta (VSL ou Copy Longa) desenhada para campanhas de tráfego pago: dobra principal irresistível, dor/solução, oferta empilhada, garantia e FAQ.',
    rolePrompt:
      'Atua como Especialista em CRO e Design de Páginas de Vendas. Estrutura uma página de captura ou vendas de altíssima conversão eliminando pontos de fuga e guiando o olhar diretamente para o botão de checkout.',
    coreVariables: ['{{OFERTA_PRODUTO}}', '{{PRECO_OFERTA}}', '{{GARANTIA_DIAS}}', '{{BONUS}}', '{{LINK_CHECKOUT}}'],
    workflowSteps: [
      'Criar primeira dobra de impacto (Promessa + Subheadline + Vídeo/Imagem + CTA).',
      'Desenvolver secções de Dor, Mecanismo Único, Entregáveis e Prova Social.',
      'Montar Caixa de Oferta com empilhamento de valor, bónus e selo de garantia.',
      'Responder às 6 maiores objeções no FAQ + CTA final repetido.',
    ],
    deliverables: ['Estrutura Visual de 10 Blocos de Alta Conversão', 'Template HTML/CSS Pronto para Tráfego Pago', 'Checklist de Velocidade & Rastreamento Pixel/UTM'],
    guardrails: ['Remover menu superior com links de saída desnecessários.', 'Repetir CTA estrategicamente após cada bloco de prova.', 'Garantir tempo de carregamento abaixo de 2 segundos no 4G.'],
    exampleUseCase: 'Aumentar a taxa de conversão de anúncios Meta/TikTok direcionados para produtos na HOT-M.',
  },
  {
    code: '094',
    name: 'Website de Agência Digital',
    emoji: '⚡',
    category: 'Web Design',
    format: 'LANDING_PAGE_HTML',
    suggestedPriceKz: 24000,
    summary:
      'Website moderno e arrojado para agências de marketing, tráfego pago, software, design ou IA: posicionamento ousado, portefólio de resultados, pacotes de serviço e formulário de qualificação de leads.',
    rolePrompt:
      'Atua como Diretor Criativo de Agência Digital. Projeta um website com estética premium, prova de resultados numéricos, metodologia proprietária em 4 passos e funil de agendamento de reunião diagnóstica.',
    coreVariables: ['{{NOME_AGENCIA}}', '{{SERVICOS_CORE}}', '{{CASES_RESULTADO}}', '{{TICKET_MEDIO}}'],
    workflowSteps: [
      'Posicionar a agência com proposta clara de resultado (não apenas lista de tarefas).',
      'Exibir métricas de clientes atendidos e casos com antes/depois.',
      'Detalhar serviços e metodologia própria de entrega.',
      'Capturar leads qualificados com formulário curto (Empresa, Faturamento, Objetivo).',
    ],
    deliverables: ['Estrutura Completa de Site de Agência B2B', 'Formulário de Qualificação de Leads', 'Copy Persuasiva + Secção de Cases de Sucesso'],
    guardrails: ['Falar a linguagem de retorno financeiro do empresário.', 'Evitar excesso de animações pesadas que travam o telemóvel.', 'Ter CTA de "Agendar Diagnóstico" sempre acessível.'],
    exampleUseCase: 'Posicionar uma agência de tráfego, web design ou automação IA para cobrar contratos mensais maiores.',
  },
  {
    code: '095',
    name: 'Interface de Aplicação Financeira',
    emoji: '💳',
    category: 'Web Design',
    format: 'NOTION_WORKSPACE',
    suggestedPriceKz: 30000,
    summary:
      'Design UI/UX de Fintech / Carteira Digital: visão de saldos (Disponível/Pendente), cartões virtuais, extrato de transações claro, transferências IBAN/Multicaixa, gráficos de gastos e segurança visual.',
    rolePrompt:
      'Atua como Lead Fintech Product Designer. Projeta uma interface financeira que transmite segurança absoluta, clareza numérica instantânea (tipografia tabular), fluxos de transferência em 3 passos e confirmação auditável.',
    coreVariables: ['{{NOME_FINTECH}}', '{{MOEDAS_SUPORTADAS}}', '{{OPERACOES_PRINCIPAIS}}', '{{COMPROVATIVOS}}'],
    workflowSteps: [
      'Destacar Saldo Disponível vs Pendente com opção de ocultar valores (modo privacidade).',
      'Criar ações rápidas imediatas: Transferir, Depositar, Extrato e Comprovativos.',
      'Desenhar tabela/lista de extrato com ícones semânticos (Entrada verde, Saída vermelha).',
      'Projetar ecrã de confirmação clara antes de qualquer movimentação financeira.',
    ],
    deliverables: ['Sistema UI de Carteira, Extrato & Transferência', 'Padrões de Tipografia Numérica e Estados de Segurança', 'Fluxo de Recibo & Comprovativo Exportável'],
    guardrails: ['Nunca usar cores ambíguas entre crédito e débito.', 'Mostrar taxas e valor líquido claramente antes da confirmação.', 'Exigir revisão final antes de concluir saques/pagamentos.'],
    exampleUseCase: 'Desenhar interfaces de carteiras digitais, apps de finanças pessoais ou painéis financeiros B2B.',
  },
  {
    code: '096',
    name: 'Dashboard de Analytics',
    emoji: '📈',
    category: 'Web Design',
    format: 'NOTION_WORKSPACE',
    suggestedPriceKz: 26000,
    summary:
      'Sistema de visualização de dados e BI web: seletor de período (7d/30d/90d/Ano), funil de conversão visual, gráficos de receita e coortes, ranking de produtos e exportação CSV/PDF.',
    rolePrompt:
      'Atua como Especialista em Data Visualization & Product Analytics. Projeta um painel analítico onde qualquer gestor entende em 5 segundos o que subiu, o que caiu e qual ação tomar.',
    coreVariables: ['{{FONTE_DADOS}}', '{{KPIS_NEGOCIO}}', '{{DIMENSOES_FILTRO}}', '{{FORMATO_EXPORTACAO}}'],
    workflowSteps: [
      'Adicionar barra global de filtros (Período, Produto, Canal, Moeda).',
      'Organizar hierarquia: KPIs macro no topo → Tendência no meio → Detalhe/Ranking em baixo.',
      'Escolher o gráfico certo para cada dado (linha para tempo, barras para ranking, funil para conversão).',
      'Incluir botões de exportação CSV e relatório executivo.',
    ],
    deliverables: ['Arquitetura Visual de Painel de BI & Funil', 'Guia de Escolha de Gráficos & Paleta Semântica', 'Checklist de Performance para Grandes Volumes de Dados'],
    guardrails: ['Evitar gráficos 3D ou pizza com mais de 5 fatias.', 'Mostrar sempre comparação com o período anterior.', 'Tratar estados sem dados com orientação clara.'],
    exampleUseCase: 'Criar painéis de métricas de vendas, tráfego pago, retenção ou desempenho comercial.',
  },
  {
    code: '097',
    name: 'Website de Startup Tecnológica',
    emoji: '🛰️',
    category: 'Web Design',
    format: 'LANDING_PAGE_HTML',
    suggestedPriceKz: 25000,
    summary:
      'Website moderno estilo Silicon Valley para startups de tecnologia e IA: estética dark/light sofisticada, narrativa de visão, demonstração interativa do produto, segurança, equipa e lista de espera/acesso.',
    rolePrompt:
      'Atua como Brand & Web Designer de Startups Tech. Projeta um website com identidade visual marcante, narrativa orientada ao futuro, secção de demonstração do produto, credibilidade técnica e captação de early adopters e investidores.',
    coreVariables: ['{{NOME_STARTUP}}', '{{CATEGORIA_TECH}}', '{{PROBLEMA_SOLUCAO}}', '{{ESTAGIO_ATUAL}}'],
    workflowSteps: [
      'Criar Hero de alto impacto visual com demo do produto em destaque.',
      'Apresentar o "Antes vs Depois" da tecnologia em 3 blocos visuais.',
      'Adicionar secção de Segurança, Integrações e Arquitetura confiável.',
      'Incluir CTA duplo: "Começar Grátis" + "Falar com Fundadores / Demo".',
    ],
    deliverables: ['Design Completo Estilo Startup Tech (Hero + Demo + Trust)', 'Copy Orientada a Inovação e Clareza', 'Kit de Meta Tags OpenGraph para Partilha Social'],
    guardrails: ['Explicar o produto em termos simples (evitar buzzwords vazias).', 'Garantir animações suaves a 60fps sem sacrificar performance.', 'Destacar prova real de funcionamento.'],
    exampleUseCase: 'Lançar o site oficial de uma startup de IA, fintech ou edtech pronta para clientes e investidores.',
  },
  {
    code: '098',
    name: 'Interface de CRM',
    emoji: '🤝',
    category: 'Web Design',
    format: 'NOTION_WORKSPACE',
    suggestedPriceKz: 28000,
    summary:
      'Blueprint UI/UX de CRM comercial completo: pipeline Kanban drag-and-drop, ficha 360° do cliente, histórico de interações WhatsApp/e-mail, tarefas de follow-up e previsão de receita.',
    rolePrompt:
      'Atua como Product Designer de Ferramentas Comerciais (estilo Pipedrive / HubSpot). Projeta uma interface de CRM intuitiva que equipas de vendas realmente gostam de usar, com Kanban rápido, atalhos e zero preenchimento redundante.',
    coreVariables: ['{{ETAPAS_FUNIL}}', '{{CAMPOS_LEAD}}', '{{CANAIS_CONTACTO}}', '{{METAS_EQUIPA}}'],
    workflowSteps: [
      'Projetar quadro Kanban com totais em Kwanzas por coluna e drag-and-drop.',
      'Criar painel lateral da Ficha do Cliente (dados, histórico, notas e próxima ação).',
      'Incluir vista de Lista + Filtros por responsável, origem e temperatura do lead.',
      'Adicionar alertas visuais para leads sem contacto há mais de 48h.',
    ],
    deliverables: ['Wireframe Completo: Kanban + Ficha 360° + Lista', 'Especificação de Estados de Lead & Follow-up', 'Guia de Atalhos e Produtividade para Vendedores'],
    guardrails: ['Reduzir ao máximo cliques para atualizar a etapa de um negócio.', 'Destacar sempre a "Próxima Ação Agendada" em cada cartão.', 'Manter vista responsiva funcional para vendedores no telemóvel.'],
    exampleUseCase: 'Projetar um CRM próprio para equipas de vendas consultivas, imobiliárias ou agências.',
  },
  {
    code: '099',
    name: 'Website de Serviços Profissionais',
    emoji: '⚖️',
    category: 'Web Design',
    format: 'LANDING_PAGE_HTML',
    suggestedPriceKz: 20000,
    summary:
      'Website de autoridade para advogados, médicos, contabilistas, arquitetos, psicólogos e consultores: posicionamento ético, especialidades, credenciais, artigos, FAQ e agendamento imediato.',
    rolePrompt:
      'Atua como Especialista em Web Design para Profissionais Liberais. Projeta um website sóbrio, elegante e confiável que transmite autoridade imediata e facilita o agendamento de consultas ou reuniões via WhatsApp/formulário.',
    coreVariables: ['{{PROFISSAO_ESPECIALIDADE}}', '{{NOME_ESCRITORIO_CLINICA}}', '{{LOCALIZACAO}}', '{{CANAL_AGENDAMENTO}}'],
    workflowSteps: [
      'Apresentar posicionamento profissional, registo/credenciais e foto de confiança.',
      'Detalhar áreas de atuação em linguagem clara que o cliente entende.',
      'Incluir secção "Como funciona o atendimento" em 3 passos simples.',
      'Facilitar agendamento imediato com botão WhatsApp, localização e horários.',
    ],
    deliverables: ['Layout Elegante de Alta Confiança (HTML/Tailwind)', 'Copy Estruturada para Serviços & Credenciais', 'Checklist de SEO Local (Google Maps & Pesquisa)'],
    guardrails: ['Respeitar normas éticas da profissão (sem promessas abusivas).', 'Priorizar tipografia legível e paleta sóbria.', 'Deixar localização, horário e contacto sempre claros.'],
    exampleUseCase: 'Criar sites profissionais para clínicas, escritórios de advocacia, contabilidade ou consultoria.',
  },
  {
    code: '100',
    name: 'Design System Completo',
    emoji: '🎨',
    category: 'Web Design',
    format: 'NOTION_WORKSPACE',
    suggestedPriceKz: 32000,
    summary:
      'Fundação profissional de Design System para equipas de produto e software: tokens de cores (Light/Dark), escala tipográfica, espaçamento, botões, inputs, modais, tabelas, acessibilidade e guia Tailwind.',
    rolePrompt:
      'Atua como Design Systems Architect. Documenta um Design System escalável e pronto para código (Tailwind CSS + React) com tokens semânticos, anatomia de componentes, estados interativos (hover, focus, disabled, error) e regras de acessibilidade.',
    coreVariables: ['{{NOME_MARCA}}', '{{COR_PRIMARIA}}', '{{FONTES}}', '{{STACK_UI}}'],
    workflowSteps: [
      'Definir tokens fundacionais: Cores Semânticas, Tipografia, Raio, Sombra e Espaçamento.',
      'Especificar os 15 componentes base (Button, Input, Select, Card, Modal, Badge, Table, Toast).',
      'Documentar regras de Light/Dark Mode e contraste mínimo WCAG 2.1 AA.',
      'Exportar configuração pronta de variáveis CSS + `tailwind.config.ts`.',
    ],
    deliverables: ['Documentação Completa de Tokens & 15 Componentes', 'Ficheiro de Tokens CSS + Configuração Tailwind', 'Checklist de Consistência Visual & Acessibilidade'],
    guardrails: ['Usar nomes semânticos (`surface`, `primary`, `danger`) em vez de cores literais.', 'Garantir estados `focus-visible` em 100% dos elementos interativos.', 'Manter documentação viva e fácil de consultar por devs.'],
    exampleUseCase: 'Padronizar toda a interface de um SaaS ou agência para construir novas telas 3x mais rápido.',
  },
];
