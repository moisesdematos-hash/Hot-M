/**
 * Catálogo completo de explicações contextuais para botões das funcionalidades HOT-M.
 * Alimenta as bolinhas de ajuda (?) exibidas nos botões das páginas operacionais.
 */

export interface ButtonHelpEntry {
  title: string;
  category: string;
  summary: string;
  details: string;
  tips?: string[];
}

interface ButtonHelpRule {
  pattern: RegExp;
  pathPattern?: RegExp;
  entry: ButtonHelpEntry;
}

const BUTTON_HELP_RULES: ButtonHelpRule[] = [
  // =========================================================================
  // PUBLICAÇÃO & GESTÃO DE PRODUTOS
  // =========================================================================
  {
    pattern: /publicar agora/i,
    entry: {
      title: '🚀 Publicar Agora',
      category: 'Produtos & Publicação',
      summary: 'Cria o produto e publica-o imediatamente na vitrine do Hotplace.',
      details:
        'Valida os dados obrigatórios (título, preço em Kwanzas e ficheiro/entrega quando aplicável), grava o produto na base de dados e coloca o estado em PUBLISHED para começar a vender de imediato com link de checkout activo.',
      tips: [
        'Se faltar o ficheiro de entrega (e-book/download) ou preço válido, o sistema avisa exactamente o que falta antes de publicar.',
        'Produtos com preço 0 Kz são publicados automaticamente como Iscas Digitais Gratuitas.',
      ],
    },
  },
  {
    pattern: /publicar curso/i,
    entry: {
      title: '🚀 Publicar Curso',
      category: 'Gestor de Curso (LMS)',
      summary: 'Torna o curso visível e comprável no Hotplace com acesso automático à Área de Membros.',
      details:
        'Verifica se o curso cumpre os critérios comerciais (preço configurado e conteúdo/módulos prontos) e altera o estado para PUBLISHED. Assim que um aluno pagar via Multicaixa, o acesso às aulas é libertado automaticamente em Minha Biblioteca.',
      tips: [
        'Certifique-se de que já adicionou pelo menos um módulo e aula antes de publicar.',
      ],
    },
  },
  {
    pattern: /publicar campanha/i,
    entry: {
      title: '🚀 Publicar Campanha Agora',
      category: 'HOT-M Ads (Publicidade)',
      summary: 'Activa imediatamente o banner patrocinado no espaço escolhido.',
      details:
        'Regista a campanha na tabela oficial de publicidade HOT-M Ads e começa a exibir o banner no Topo do Hotplace, na Biblioteca ou no Painel, contabilizando automaticamente impressões, cliques e CTR real.',
      tips: [
        'Pode pausar ou reactivar a campanha a qualquer momento na tabela abaixo sem perder as métricas acumuladas.',
      ],
    },
  },
  {
    pattern: /despublicar|remover da loja|voltar para rascunho/i,
    entry: {
      title: '⏸️ Despublicar / Remover da Loja',
      category: 'Produtos & Publicação',
      summary: 'Retira o produto da vitrine pública do Hotplace sem apagar os seus dados.',
      details:
        'Muda o estado do produto para rascunho/pausado para que novos compradores não o vejam no Hotplace. Alunos que já compraram continuam com acesso garantido na Minha Biblioteca.',
    },
  },
  {
    pattern: /\bpublicar\b/i,
    entry: {
      title: '🚀 Publicar',
      category: 'Produtos & Publicação',
      summary: 'Coloca este produto/projecto activo e disponível para venda no Hotplace.',
      details:
        'Executa a validação comercial no servidor e altera o estado para PUBLISHED, activando a página de vendas pública (/p/slug) e o checkout Multicaixa/PayPay/PayPal.',
      tips: [
        'Se o produto ainda não tiver preço ou material de entrega, o sistema mostra o motivo exacto para completar em segundos.',
      ],
    },
  },
  {
    pattern: /produto em cria[cç][aã]o/i,
    entry: {
      title: '🛠️ Produto em criação',
      category: 'Produtos & Publicação',
      summary: 'Este produto ainda não está pronto para venda pública no Hotplace.',
      details:
        'O botão 🚀 Publicar só aparece quando o produto já tem preço configurado (AOA/USD/EUR) e material de entrega pronto. Clique em "Produto em criação" para concluir a edição em segundos.',
    },
  },
  {
    pattern: /salvar como rascunho|guardar rascunho|rascunho \(draft\)/i,
    entry: {
      title: '📝 Salvar como Rascunho (DRAFT)',
      category: 'Produtos & Publicação',
      summary: 'Guarda o produto de forma privada sem o expor ainda na loja pública.',
      details:
        'Cria ou guarda o produto no seu painel em modo DRAFT. Ideal quando ainda vai adicionar capa, aulas, e-book ou definir o preço final antes de lançar no Hotplace.',
    },
  },
  {
    pattern: /guardar e abrir no est[uú]dio ia/i,
    entry: {
      title: '✨ Guardar e Abrir no Estúdio IA',
      category: 'Produtos + Estúdio IA',
      summary: 'Cria o produto em rascunho e abre-o directamente no Estúdio IA.',
      details:
        'Regista o produto e leva-o imediatamente para o Estúdio IA ligado a este item, onde pode gerar e-books editoriais, vídeos Whiteboard 2.0, aulas ou kit de vendas 360° sem duplicar o registo.',
    },
  },
  {
    pattern: /criar novo produto|\+\s*novo produto|\+\s*criar produto/i,
    entry: {
      title: '➕ Criar Novo Produto',
      category: 'Produtos & Publicação',
      summary: 'Abre o assistente de cadastro de novos infoprodutos, cursos, e-books ou SaaS.',
      details:
        'Permite configurar título, formato, descrição, preço em Kwanzas (AOA), capa (imagem ou vídeo curto 8s) e ficheiro de entrega, com opção de Publicar Agora ou Guardar em Rascunho.',
    },
  },
  {
    pattern: /preparar em 1 clique|auto-?preparar/i,
    entry: {
      title: '⚡ Preparar em 1 Clique (IA)',
      category: 'Produtos + IA',
      summary: 'Usa a IA para gerar automaticamente copy comercial, estrutura e materiais do produto.',
      details:
        'Consome créditos IA de forma segura (com devolução automática em caso de falha do provedor) para preencher descrições persuasivas, benefícios e preparação comercial pronta a publicar.',
    },
  },
  {
    pattern: /impulsionar|1[ªa]\s*p[aá]gina|destaque|patrocinar produto/i,
    entry: {
      title: '🔥 Impulsionar na 1.ª Página',
      category: 'Hotplace & Visibilidade',
      summary: 'Coloca o seu produto nos espaços patrocinados de destaque no topo do Hotplace.',
      details:
        'Permite escolher planos de destaque por horas, dias, semanas ou permanente, debitando de forma atómica do seu Saldo Disponível em Kwanzas (CREATOR_BALANCE) com rotação justa automática.',
    },
  },
  {
    pattern: /order bump|funil|upsell/i,
    entry: {
      title: '🎯 Funil, Order Bump & Upsell',
      category: 'Conversão & Vendas',
      summary: 'Configura ofertas complementares no checkout e pós-compra para aumentar o ticket médio.',
      details:
        'Permite adicionar uma oferta extra de 1 clique directamente no checkout (Order Bump) e uma oferta especial logo após o pagamento confirmado (Upsell OTO), aumentando a receita por cliente.',
    },
  },
  {
    pattern: /cupons?|cup[oõ]es/i,
    entry: {
      title: '🏷️ Cupons de Desconto',
      category: 'Conversão & Vendas',
      summary: 'Cria códigos promocionais de desconto percentual ou fixo para campanhas.',
      details:
        'Gere cupons com validade, limite de utilizações e desconto personalizado para lançamentos, WhatsApp, influenciadores ou recuperação de carrinhos.',
    },
  },
  {
    pattern: /licen[cç]as?\b|gerar chave hotm/i,
    entry: {
      title: '🔑 Motor Nativo de Licenças SaaS',
      category: 'SaaS & Licenciamento',
      summary: 'Gere chaves HOTM-XXXX-XXXX-XXXX emitidas automaticamente na venda e revogadas no reembolso.',
      details:
        'Permite emitir licenças manuais (VIP ou White-Label), suspender/revogar acessos, libertar domínios em 1 clique e copiar o snippet da API pública /api/v1/licenses/verify.',
    },
  },
  {
    pattern: /libertar dom[ií]nios/i,
    entry: {
      title: '🔄 Libertar Domínios / Dispositivos',
      category: 'SaaS & Licenciamento',
      summary: 'Repõe a contagem de activações desta chave para zero sem gerar uma chave nova.',
      details:
        'Útil quando um cliente troca de domínio ou computador e atingiu o limite de activações: clique uma vez para libertar as vagas e permitir nova activação imediata.',
    },
  },
  {
    pattern: /automa[cç][oõ]es|executar todas agora/i,
    entry: {
      title: '⚡ Central de Automações (12 Motores)',
      category: 'Piloto Automático',
      summary: 'Activa e executa as 12 automações de vendas, SaaS, IA, afiliados, cursos e anúncios.',
      details:
        'Quando em ON, as automações correm sozinhas todos os dias às 09:00 de Angola (e alertas de venda disparam em tempo real). Use "Executar Agora" sempre que quiser disparar imediatamente.',
    },
  },
  {
    pattern: /pixels?|rastreamento/i,
    entry: {
      title: '📡 Pixels de Rastreamento',
      category: 'Tráfego & Ads',
      summary: 'Liga Meta Pixel (Facebook/Instagram), TikTok Pixel ou Google Analytics ao seu checkout.',
      details:
        'Dispara automaticamente eventos de visualização, início de checkout e compra confirmada para optimizar os seus anúncios pagos com precisão.',
    },
  },
  {
    pattern: /webhooks?/i,
    entry: {
      title: '🔗 Webhooks do Produto',
      category: 'Integrações & Automação',
      summary: 'Envia notificações automáticas em tempo real para sistemas externos quando ocorre uma venda.',
      details:
        'Configure URLs de destino para integrar o seu produto com CRMs, automações (n8n/Zapier), grupos VIP ou sistemas próprios sempre que um pagamento for aprovado ou reembolsado.',
    },
  },
  {
    pattern: /co-?produ[cç][aã]o/i,
    entry: {
      title: '🤝 Co-produção (Split Automático)',
      category: 'Parcerias & Comissões',
      summary: 'Divide automaticamente a receita de cada venda entre sócios, especialistas ou agências.',
      details:
        'Define percentagens fixas por co-produtor. Em cada venda confirmada, o Ledger Atómico credita automaticamente a quota exacta de cada participante sem cálculos manuais.',
    },
  },
  {
    pattern: /assinaturas?|planos recorrentes/i,
    entry: {
      title: '🔄 Planos & Assinaturas Recorrentes',
      category: 'SaaS & Recorrência',
      summary: 'Configura cobranças periódicas (mensal, trimestral ou anual) para cursos, comunidades ou SaaS.',
      details:
        'Permite criar diferentes níveis de assinatura para este produto, gerindo renovações e acesso contínuo dos assinantes na Minha Biblioteca.',
    },
  },
  {
    pattern: /p[aá]gina de vendas/i,
    entry: {
      title: '🛍️ Página de Vendas',
      category: 'Conversão & Vendas',
      summary: 'Personaliza ou abre a página pública de apresentação e conversão do produto.',
      details:
        'Edita headline, promessa, benefícios, depoimentos e chamada para acção da página pública (/p/slug) que converte visitantes em compradores.',
    },
  },
  {
    pattern: /checkout customizer|personalizar checkout/i,
    entry: {
      title: '🎨 Personalizar Checkout',
      category: 'Conversão & Vendas',
      summary: 'Customiza cores, selos de garantia, cronómetro e elementos visuais da tela de pagamento.',
      details:
        'Adapta o visual do checkout à identidade da sua marca para aumentar a confiança do comprador na hora de pagar por Multicaixa Express, Referência, PayPay ou PayPal.',
    },
  },
  {
    pattern: /gerir curso|aulas|m[oó]dulos|\blms\b/i,
    entry: {
      title: '🎓 Gestor de Curso (LMS)',
      category: 'Área de Membros',
      summary: 'Organiza os módulos, vídeo-aulas, anexos PDF e publicação do seu curso.',
      details:
        'Permite criar módulos sequenciais, inserir aulas em vídeo, vincular vídeos gerados no Whiteboard Studio 2.0, anexar materiais de apoio e publicar o curso directamente no topo da página.',
    },
  },
  {
    pattern: /salvar altera[cç][oõ]es|guardar altera[cç][oõ]es|\bsalvar\b|\bguardar\b/i,
    entry: {
      title: '💾 Guardar Alterações',
      category: 'Edição & Persistência',
      summary: 'Grava todas as modificações feitas neste formulário no servidor.',
      details:
        'Valida os campos preenchidos e actualiza o registo de forma segura na base de dados. Aguarde a confirmação visual antes de sair da página.',
    },
  },

  // =========================================================================
  // MODOS DE VISUALIZAÇÃO (MOSAICO / LINHAS EM DETALHES)
  // =========================================================================
  {
    pattern: /mosaico/i,
    entry: {
      title: '⊞ Modo Mosaico',
      category: 'Visualização',
      summary: 'Apresenta os itens em cartões visuais lado a lado (grelha).',
      details:
        'Ideal para explorar rapidamente capas, imagens, vídeos preview e badges num formato visual compacto. A sua preferência fica guardada automaticamente no navegador.',
    },
  },
  {
    pattern: /linhas em detalhes|modo detalhes|☰\s*detalhes/i,
    entry: {
      title: '☰ Modo Linhas em Detalhes',
      category: 'Visualização',
      summary: 'Apresenta cada item numa linha horizontal completa com todos os detalhes visíveis.',
      details:
        'Mostra descrições expandidas, estados, métricas, competências e botões de acção rápida lado a lado, facilitando a comparação e gestão rápida. A preferência é guardada no navegador.',
    },
  },

  // =========================================================================
  // ESTÚDIO IA & WHITEBOARD STUDIO 2.0
  // =========================================================================
  {
    pattern: /abrir est[uú]dio ia|est[uú]dio ia/i,
    entry: {
      title: '✨ Estúdio IA (Project Hub)',
      category: 'Criação com IA',
      summary: 'Central de criação de e-books, vídeos Whiteboard 2.0, cursos híbridos e templates com IA.',
      details:
        'Reúne todos os seus projectos criativos num só local, com biblioteca partilhada entre estúdios, conversão directa para produto e botão rápido Publicar.',
    },
  },
  {
    pattern: /whiteboard/i,
    entry: {
      title: '✏️ Whiteboard Studio 2.0',
      category: 'Estúdio IA',
      summary: 'Cria vídeos animados de quadro branco com mão virtual, Voz Neural HD e exportação MP4.',
      details:
        'Transforma ideias, textos, PDFs ou roteiros em vídeos profissionais (720p, 1080p ou 4K) com 8 estilos visuais, timeline multi-faixas e narração neural pronta para aulas ou capa de 8s no Hotplace.',
    },
  },
  {
    pattern: /est[uú]dio editorial|youtube\s*[→>-]+\s*e-?book|\be-?book\b/i,
    entry: {
      title: '📘 Estúdio Editorial (eBooks)',
      category: 'Estúdio IA',
      summary: 'Cria, edita e exporta e-books profissionais em PDF, EPUB 3 e DOCX.',
      details:
        'Inclui 10 temas editoriais, editor visual em 3 painéis, Estúdio de Capas, importação de documentos e conversão YouTube → eBook AI com devolução automática de créditos em caso de falha.',
    },
  },
  {
    pattern: /hybrid studio|avatar studio/i,
    entry: {
      title: '🎬 Hybrid Studio & Avatar',
      category: 'Estúdio IA',
      summary: 'Gera cursos completos combinando texto estruturado, aulas profundas e vídeos animados.',
      details:
        'Permite criar a estrutura curricular de um curso inteiro e gerar vídeos Whiteboard ou Avatar por aula com vinculação directa à Área de Membros.',
    },
  },
  {
    pattern: /templates?\s*&\s*agentes/i,
    entry: {
      title: '🧩 Templates & Agentes Builder',
      category: 'Estúdio IA',
      summary: 'Constrói pacotes de templates Notion, planilhas CSV, prompts e agentes vendáveis.',
      details:
        'Empacota activos digitais de alta procura prontos para vender no Hotplace ou oferecer como Order Bump / Isca Gratuita.',
    },
  },
  {
    pattern: /promover.*produto|converter.*produto/i,
    entry: {
      title: '📦 Promover Projecto a Produto',
      category: 'Estúdio IA',
      summary: 'Transforma este projecto do Estúdio IA num produto oficial pronto para venda.',
      details:
        'Cria o registo de produto associado a este projecto sem duplicar ficheiros, permitindo definir preço em Kwanzas e publicar no Hotplace.',
    },
  },

  // =========================================================================
  // SUPER AGENTES IA
  // =========================================================================
  {
    pattern: /super agente|executar miss[aã]o|enviar para agente|rodar agente/i,
    entry: {
      title: '👑 Executar Missão com Agentes IA',
      category: 'Centro de Agentes IA',
      summary: 'Mobiliza o Super Agente CEO e os 11 especialistas usando dados reais da sua conta.',
      details:
        'Analisa o seu catálogo, vendas e métricas reais no Supabase para gerar planos executivos 360°, scripts de WhatsApp, copies de vendas, precificação em AOA e estratégias de retenção.',
    },
  },
  {
    pattern: /aplicar copy/i,
    entry: {
      title: '✍️ Aplicar Copy na Página de Vendas',
      category: 'Centro de Agentes IA',
      summary: 'Grava o texto persuasivo gerado pelo agente directamente na página de vendas do produto.',
      details:
        'Actualiza headline e descrição comercial do produto escolhido em 1 clique, sem precisar copiar e colar manualmente.',
    },
  },
  {
    pattern: /whatsapp/i,
    entry: {
      title: '📲 Abrir / Enviar via WhatsApp',
      category: 'Vendas & Recuperação',
      summary: 'Abre o WhatsApp já preenchido com a mensagem ou script pronto a enviar.',
      details:
        'Formata automaticamente o número com indicativo angolano (+244) e prepara o texto de recuperação ou atendimento para envio imediato.',
    },
  },

  // =========================================================================
  // FINANÇAS, SAQUES & PLANOS PRO
  // =========================================================================
  {
    pattern: /solicitar saque|confirmar saque|sacar/i,
    entry: {
      title: '💸 Solicitar Saque (AOA)',
      category: 'Finanças & Carteira',
      summary: 'Transfere o seu Saldo Disponível para a sua conta bancária angolana (IBAN AO06...).',
      details:
        'Reserva o valor de forma atómica no Ledger de partidas dobradas. Pode escolher Saque Padrão (0% taxa, 2–5 dias úteis) ou Saque Express 24h (3% taxa, com estorno de 100% se rejeitado antes da transferência).',
    },
  },
  {
    pattern: /ativar.*saldo|activar.*saldo|assinar|ativar plano|activar plano|recarregar|top-?up|\+50 cr[eé]ditos|\+200 cr[eé]ditos/i,
    entry: {
      title: '💎 Activar Plano / Recarregar Créditos IA',
      category: 'Planos PRO & Créditos IA',
      summary: 'Activa o plano PRO/Studio ou adiciona créditos IA usando o seu Saldo Disponível em Kwanzas.',
      details:
        'Executa débito e concessão de créditos numa única transacção atómica no PostgreSQL com chave de idempotência anti-duplicação (mesmo se a internet cair ou fizer F5). Top-ups preservam o seu plano actual.',
      tips: [
        'Preços oficiais: PRO 9.900 Kz (300 cr), Studio 24.900 Kz (1.200 cr), +50 cr (2.500 Kz) e +200 cr (8.000 Kz).',
      ],
    },
  },
  {
    pattern: /recuperar vendas|recupera[cç][aã]o/i,
    entry: {
      title: '💬 Recuperar Vendas',
      category: 'Conversão & Vendas',
      summary: 'Lista pagamentos pendentes e carrinhos abandonados para contactar e recuperar.',
      details:
        'Mostra clientes que geraram referência Multicaixa ou iniciaram checkout sem concluir, permitindo enviar lembrete directo por WhatsApp ou e-mail.',
    },
  },
  {
    pattern: /ranking\s*&\s*xp|leaderboard/i,
    entry: {
      title: '🏆 Ranking & XP',
      category: 'Gamificação',
      summary: 'Acompanha o seu nível, medalhas e posição entre os melhores criadores da HOT-M.',
      details:
        'Cada venda confirmada e marco atingido soma XP e desbloqueia reconhecimentos no ecossistema HOT-M.',
    },
  },

  // =========================================================================
  // AFILIADOS, HOTPLACE & BIBLIOTECA
  // =========================================================================
  {
    pattern: /afiliar-?se/i,
    entry: {
      title: '🤝 Afiliar-se ao Produto',
      category: 'Programa de Afiliados',
      summary: 'Gera o seu link exclusivo de divulgação para ganhar comissão em cada venda.',
      details:
        'Cria imediatamente um link curto (/r/seu-codigo) com rastreio de cookie de 30 dias. Sempre que alguém comprar através do seu link, a comissão cai automaticamente no seu extrato.',
    },
  },
  {
    pattern: /copiar link|copiar/i,
    entry: {
      title: '📋 Copiar Link',
      category: 'Partilha Rápida',
      summary: 'Copia o endereço para a área de transferência do seu dispositivo.',
      details:
        'Pronto para colar directamente no WhatsApp, Instagram, Facebook, TikTok ou anúncios.',
    },
  },
  {
    pattern: /baixar gr[aá]tis|resgatar gr[aá]tis/i,
    entry: {
      title: '🎁 Baixar Grátis (0 Kz)',
      category: 'Hotplace — Isca Digital',
      summary: 'Liberta imediatamente este material gratuito na sua Biblioteca sem pagamento.',
      details:
        'Adiciona o e-book ou recurso gratuito à sua conta (/library) em 1 clique para acesso e download imediato.',
    },
  },
  {
    pattern: /comprar agora|comprar/i,
    entry: {
      title: '🛒 Comprar Produto',
      category: 'Checkout HOT-M',
      summary: 'Inicia o pagamento seguro por Multicaixa Express, Referência, PayPay ou PayPal.',
      details:
        'A confirmação é automática em segundos (sem envio manual de comprovativos) e o acesso é libertado imediatamente na sua Biblioteca.',
    },
  },
  {
    pattern: /assistir|acessar curso|abrir curso/i,
    entry: {
      title: '▶️ Assistir Curso (LMS)',
      category: 'Minha Biblioteca',
      summary: 'Abre o player de vídeo-aulas e materiais complementares do curso adquirido.',
      details:
        'Guarda automaticamente o seu progresso aula por aula, com controlo de velocidade e downloads protegidos.',
    },
  },
  {
    pattern: /baixar arquivo|fazer download|download/i,
    entry: {
      title: '📥 Baixar Arquivo Seguro',
      category: 'Minha Biblioteca',
      summary: 'Gera um link temporário seguro (15 minutos) para descarregar o ficheiro adquirido.',
      details:
        'Os ficheiros ficam guardados num cofre privado anti-pirataria; cada clique gera uma ligação assinada exclusiva para a sua sessão.',
    },
  },
  {
    pattern: /gr[aá]fico|m[eé]tricas|analytics/i,
    entry: {
      title: '📈 Gráficos & Métricas',
      category: 'Analytics Pro',
      summary: 'Mostra a evolução de vendas, receita em Kwanzas, conversão e desempenho.',
      details:
        'Permite analisar a curva de facturação por produto ou do negócio inteiro para tomar decisões baseadas em dados reais.',
    },
  },

  // =========================================================================
  // ADMIN & GOVERNANÇA
  // =========================================================================
  {
    pattern: /aprovar/i,
    pathPattern: /\/dashboard\/admin/i,
    entry: {
      title: '✅ Aprovar Operação (Admin)',
      category: 'Administração',
      summary: 'Autoriza o pedido seleccionado e regista a decisão no log de auditoria.',
      details:
        'Executa a transição de estado autorizada com registo imutável de quem aprovou, data e hora.',
    },
  },
  {
    pattern: /rejeitar/i,
    pathPattern: /\/dashboard\/admin/i,
    entry: {
      title: '❌ Rejeitar & Estornar (Admin)',
      category: 'Administração',
      summary: 'Recusa o pedido e devolve integralmente o valor reservado ao Saldo Disponível do criador.',
      details:
        'No caso de saques (incluindo Saque Express 24h), o Ledger Atómico estorna 100% do montante reservado de volta à carteira do utilizador.',
    },
  },
  {
    pattern: /pausar|activar|ativar/i,
    pathPattern: /\/dashboard\/admin/i,
    entry: {
      title: '⏯️ Pausar / Activar Campanha',
      category: 'HOT-M Ads (Admin)',
      summary: 'Alterna imediatamente a exibição pública deste banner patrocinado.',
      details:
        'Quando pausada, a campanha deixa de aparecer no Hotplace/Biblioteca imediatamente mas mantém todo o histórico de impressões, cliques e receita.',
    },
  },
  {
    pattern: /excluir|apagar|remover|deletar/i,
    entry: {
      title: '🗑️ Remover / Apagar',
      category: 'Acção Destrutiva',
      summary: 'Elimina o item seleccionado após confirmação.',
      details:
        'Use com atenção: esta acção remove o registo seleccionado. Registos financeiros no Ledger nunca são apagados por regras de auditoria.',
    },
  },
  {
    pattern: /editar/i,
    entry: {
      title: '✏️ Editar',
      category: 'Gestão',
      summary: 'Abre o formulário de edição para ajustar informações, preço, capa ou estado.',
      details:
        'Permite actualizar os detalhes do item e guardar as alterações ou publicá-lo directamente.',
    },
  },
  {
    pattern: /sair|logout/i,
    entry: {
      title: '🚪 Sair da Conta',
      category: 'Sessão & Segurança',
      summary: 'Encerra a sua sessão actual na HOT-M neste dispositivo.',
      details:
        'Limpa os tokens de autenticação activos. Os seus dados, produtos e saldo permanecem seguros na nuvem.',
    },
  },
];

function getModuleContextFromPath(pathname: string): { moduleName: string; moduleDesc: string } {
  if (pathname.startsWith('/dashboard/products/new')) {
    return {
      moduleName: 'Criar Novo Produto',
      moduleDesc: 'criação e publicação imediata de produtos digitais, cursos ou e-books',
    };
  }
  if (pathname.includes('/course')) {
    return {
      moduleName: 'Gestor de Curso (LMS)',
      moduleDesc: 'organização de módulos, aulas em vídeo e publicação do curso',
    };
  }
  if (pathname.includes('/edit')) {
    return {
      moduleName: 'Edição de Produto',
      moduleDesc: 'edição de título, preço em AOA, capa, entrega e publicação',
    };
  }
  if (pathname.startsWith('/dashboard/products')) {
    return {
      moduleName: 'Meus Produtos',
      moduleDesc: 'gestão completa do catálogo de infoprodutos, preços, funis e publicação',
    };
  }
  if (pathname.startsWith('/dashboard/ai-studio')) {
    return {
      moduleName: 'Estúdio IA',
      moduleDesc: 'criação assistida por IA (Whiteboard 2.0, eBooks, cursos e templates)',
    };
  }
  if (pathname.startsWith('/dashboard/agents')) {
    return {
      moduleName: 'Centro de Agentes IA',
      moduleDesc: 'operação do Super Agente CEO e dos 11 especialistas ligados aos seus dados',
    };
  }
  if (pathname.startsWith('/dashboard/billing')) {
    return {
      moduleName: 'Planos PRO & Créditos IA',
      moduleDesc: 'activação atómica de planos e recargas de créditos IA em Kwanzas',
    };
  }
  if (pathname.startsWith('/dashboard/finance')) {
    return {
      moduleName: 'Finanças & Saques',
      moduleDesc: 'consulta de saldo, Ledger bancário e transferências para IBAN angolano',
    };
  }
  if (pathname.startsWith('/dashboard/affiliates')) {
    return {
      moduleName: 'Afiliados',
      moduleDesc: 'programa de afiliação, comissões e links exclusivos de divulgação',
    };
  }
  if (pathname.startsWith('/dashboard/analytics')) {
    return {
      moduleName: 'Métricas & Analytics',
      moduleDesc: 'análise de vendas, receita, conversão e desempenho por produto',
    };
  }
  if (pathname.startsWith('/dashboard/admin')) {
    return {
      moduleName: 'Painel Admin',
      moduleDesc: 'governança global, publicidade HOT-M Ads, saques, utilizadores e auditoria',
    };
  }
  if (pathname.startsWith('/dashboard/developer')) {
    return {
      moduleName: 'API & IA (Desenvolvedor)',
      moduleDesc: 'chaves API e ligação externa ao Agent Gateway / MCP',
    };
  }
  if (pathname.startsWith('/dashboard/support')) {
    return {
      moduleName: 'Central de Suporte',
      moduleDesc: 'chamados de atendimento, garantias, reembolsos e pedidos de publicidade',
    };
  }
  if (pathname.startsWith('/library')) {
    return {
      moduleName: 'Minha Biblioteca (LMS)',
      moduleDesc: 'acesso aos cursos em vídeo e downloads adquiridos',
    };
  }
  if (pathname.startsWith('/marketplace') || pathname.startsWith('/hotplace')) {
    return {
      moduleName: 'Hotplace (Vitrine Pública)',
      moduleDesc: 'descoberta, filtragem e compra de cursos, combos e iscas gratuitas',
    };
  }
  return {
    moduleName: 'Painel HOT-M',
    moduleDesc: 'operação e gestão da sua conta na plataforma HOT-M',
  };
}

/**
 * Resolve a explicação completa para qualquer botão de funcionalidade da HOT-M.
 */
export function resolveButtonHelp(params: {
  label: string;
  pathname: string;
  titleAttr?: string;
  ariaLabel?: string;
  href?: string;
}): ButtonHelpEntry {
  const cleanLabel = params.label.replace(/\s+/g, ' ').trim();
  const combined = `${cleanLabel} ${params.titleAttr || ''} ${params.ariaLabel || ''}`.trim();

  // 1. Regras específicas com correspondência de rota primeiro
  for (const rule of BUTTON_HELP_RULES) {
    if (rule.pathPattern && !rule.pathPattern.test(params.pathname)) continue;
    if (rule.pathPattern && rule.pattern.test(combined)) {
      return rule.entry;
    }
  }

  // 2. Regras globais de funcionalidades
  for (const rule of BUTTON_HELP_RULES) {
    if (rule.pathPattern) continue;
    if (rule.pattern.test(combined)) {
      return rule.entry;
    }
  }

  // 3. Fallback inteligente e contextualizado (nunca vazio)
  const ctx = getModuleContextFromPath(params.pathname);
  const displayTitle = cleanLabel || params.ariaLabel || params.titleAttr || 'Acção';
  const extraHint =
    params.titleAttr && params.titleAttr.toLowerCase() !== cleanLabel.toLowerCase()
      ? ` ${params.titleAttr}.`
      : '';
  const navHint = params.href
    ? ` Ao clicar, esta acção abre a secção correspondente (${params.href}).`
    : '';

  return {
    title: displayTitle,
    category: ctx.moduleName,
    summary: `Executa a função "${displayTitle}" dentro de ${ctx.moduleName}.`,
    details: `Este botão faz parte do módulo ${ctx.moduleName} (${ctx.moduleDesc}).${extraHint}${navHint} Clique no botão principal para executar esta acção agora.`,
  };
}
