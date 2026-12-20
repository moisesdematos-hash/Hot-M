/**
 * Base de Conhecimento Autônoma do HOT-M (Zero-AI / 100% Offline e Determinístico).
 * Contém o manual técnico, operacional e de negócios de todos os 21 módulos da plataforma.
 */

export interface KnowledgeTopic {
  id: string;
  category:
    | 'MULTICAIXA'
    | 'FINANCE'
    | 'PRODUCTS'
    | 'CONVERSION'
    | 'AFFILIATES'
    | 'HOTPLACE'
    | 'PWA'
    | 'ADMIN'
    | 'SUPPORT'
    | 'AI_STUDIO'
    | 'SAAS'
    | 'GENERAL';
  title: string;
  keywords: string[];
  intentPatterns: RegExp[];
  summary: string;
  answer: string;
  actionLinks?: Array<{ label: string; href: string }>;
  suggestedFollowUps?: string[];
}

export interface AssistantAnswer {
  topicId: string;
  title: string;
  category: string;
  content: string;
  actionLinks?: Array<{ label: string; href: string }>;
  suggestedFollowUps: string[];
  confidence: number;
}

export const HOTM_KNOWLEDGE_BASE: KnowledgeTopic[] = [
  // 1. MULTICAIXA EXPRESS & PROXYPAY
  {
    id: 'multicaixa-how-to-pay',
    category: 'MULTICAIXA',
    title: 'Como pagar com Multicaixa Express e Referência',
    keywords: ['multicaixa', 'express', 'proxypay', 'referencia', 'pagar', 'pagamento', 'atm', 'entidade', 'como pagar', 'comprovativo'],
    intentPatterns: [
      /como (pagar|funciona o pagamento)/i,
      /multicaixa/i,
      /proxypay/i,
      /refer[eê]ncia/i,
      /express/i,
      /atm/i,
      /comprovat/i,
    ],
    summary: 'Pagamentos instantâneos por Multicaixa Express e Referência ProxyPay sem envio de comprovativo.',
    answer: `O HOT-M é integrado de forma nativa com a rede **Multicaixa / ProxyPay de Angola**, oferecendo duas formas automáticas de pagamento:

1. **Multicaixa Express (Telefone):**
   - No checkout, insira o número do telefone associado à sua conta Multicaixa Express.
   - Abra o app Multicaixa Express no celular e confirme a notificação de compra em até 5 minutos.
   - A liberação do curso ou arquivo é **instantânea**!

2. **Pagamento por Referência (ATM ou Internet Banking):**
   - O sistema gera uma **Entidade** (9 dígitos) e uma **Referência** (9 dígitos) com o valor exato em Kwanzas (AOA).
   - Vá a qualquer caixa ATM ou aplicativo do seu banco (BAI Direto, BFA Net, Multicaixa Express, Atlantico Directo, etc.).
   - Selecione: *Pagamentos ➔ Pagamentos por Referência*, digite a Entidade, Referência e confirme.

> ⚡ **Zero Comprovativos Manuais:** O sistema recebe confirmação bancária via Webhook seguro em tempo real e libera seu acesso automaticamente!`,
    actionLinks: [
      { label: '🔥 Explorar Produtos no Hotplace', href: '/marketplace' },
      { label: '🛒 Testar Checkout Multicaixa', href: '/marketplace' },
    ],
    suggestedFollowUps: [
      'Quanto tempo demora para confirmar o pagamento?',
      'O que fazer se a referência expirar?',
      'Como funciona o reembolso?',
    ],
  },
  {
    id: 'payment-confirmation-time',
    category: 'MULTICAIXA',
    title: 'Tempo de confirmação de pagamento Multicaixa',
    keywords: ['tempo', 'demora', 'confirmacao', 'segundos', 'prazo', 'demorar', 'cai na hora'],
    intentPatterns: [
      /quanto tempo (demora|leva)/i,
      /tempo de confirma/i,
      /cai na hora/i,
      /quando libera/i,
    ],
    summary: 'Confirmação bancária entre 3 a 30 segundos com liberação imediata.',
    answer: `A confirmação do pagamento no HOT-M é **praticamente instantânea**:

- **Multicaixa Express:** Confirmado em **3 a 10 segundos** após você autorizar o PIN no app do banco.
- **Referência ATM:** Confirmado em **30 a 60 segundos** após a conclusão da operação no terminal ou internet banking.

Assim que o banco liquida o valor, o motor de eventos do HOT-M:
1. Registra os lançamentos no livro-razão contábil.
2. Credita a carteira do produtor e do afiliado.
3. Envia os dados de acesso para o seu e-mail e libera a aula na **Área de Membros (LMS)**.`,
    actionLinks: [
      { label: '🎓 Acessar Minha Área de Membros', href: '/library' },
    ],
    suggestedFollowUps: [
      'Como pagar com Multicaixa Express e Referência',
      'Como solicitar saque dos valores?',
    ],
  },

  // 2. FINANÇAS & SAQUES
  {
    id: 'finance-withdrawals',
    category: 'FINANCE',
    title: 'Como solicitar saque para conta bancária angolana',
    keywords: ['saque', 'sacar', 'transferir', 'dinheiro', 'levantamento', 'banco', 'iban', 'bfa', 'bai', 'carteira', 'retirar'],
    intentPatterns: [
      /como (sacar|fazer saque|levantar)/i,
      /solicitar saque/i,
      /transferir para o banco/i,
      /iban/i,
      /retirar dinheiro/i,
    ],
    summary: 'Transferência de lucros para conta bancária angolana (IBAN AO06...).',
    answer: `Você pode transferir os seus ganhos em Kwanzas diretamente para qualquer conta bancária em Angola (BAI, BFA, BIC, BCI, Standard Bank, Millennium Atlântico, etc.):

1. Acesse a aba **Finanças** (\`/dashboard/finance\`) no menu superior do painel.
2. Clique no botão **"Solicitar Saque"** (ou acesse diretamente \`/dashboard/finance/withdraw\`).
3. Cadastre o seu **IBAN angolano** (começa com \`AO06...\`) e titular da conta.
4. Escolha entre **Saque Padrão (0% taxa)** ou **⚡ Saque Express 24h (3% taxa)** e digite o valor (respeitando o Saldo Disponível).
5. Clique em **Confirmar Solicitação**.

> 🛡️ **Segurança Contábil:** O HOT-M opera com **Ledger Atómico** de partidas dobradas (*double-entry ledger*). No momento em que você solicita o saque, o valor é reservado de forma imutável na base de dados para impedir duplicidade de saldo.`,
    actionLinks: [
      { label: '💰 Ver Minha Carteira', href: '/dashboard/finance' },
      { label: '💸 Solicitar Saque Agora', href: '/dashboard/finance/withdraw' },
    ],
    suggestedFollowUps: [
      'Qual é o valor mínimo de saque?',
      'O que é Saldo Disponível vs Saldo a Liberar?',
      'Quais são as taxas da plataforma?',
    ],
  },
  {
    id: 'finance-balances-explained',
    category: 'FINANCE',
    title: 'Diferença entre Saldo Disponível, Pendente e Reservado',
    keywords: ['saldo', 'disponivel', 'pendente', 'reservado', 'bloqueado', 'garantia', 'livro razao', 'extrato'],
    intentPatterns: [
      /saldo dispon[ií]vel/i,
      /saldo pendente/i,
      /saldo reservado/i,
      /diferen[cç]a de saldo/i,
      /por que o saldo est[aá] preso/i,
    ],
    summary: 'Entenda como o HOT-M protege as finanças com saldo liberado e período de garantia.',
    answer: `No HOT-M, o seu dinheiro é classificado com transparência bancária total:

- **Saldo Disponível:** É o dinheiro 100% livre que você pode sacar para a sua conta bancária a qualquer momento.
- **Saldo a Liberar (Pendente/Garantia):** Vendas recentes que estão dentro do período de garantia do consumidor (ex: 7 dias). Assim que o prazo expira sem pedido de reembolso, o valor migra automaticamente para Saldo Disponível.
- **Saldo Reservado:** Valores de saques que você já solicitou e estão na fila de liquidação para a sua conta bancária.
- **Total Ganho:** A soma acumulada de todas as vendas brutas realizadas pelo seu perfil.`,
    actionLinks: [
      { label: '📊 Ver Extrato Completo', href: '/dashboard/finance' },
    ],
    suggestedFollowUps: [
      'Como solicitar saque para conta bancária angolana',
      'Quais são as taxas da plataforma?',
    ],
  },

  // 3. PRODUTOS & LMS (ÁREA DE MEMBROS)
  {
    id: 'products-create-new',
    category: 'PRODUCTS',
    title: 'Como cadastrar um produto digital ou curso em vídeo',
    keywords: ['cadastrar produto', 'criar produto', 'novo produto', 'curso', 'ebook', 'aula', 'publicar', 'vender curso'],
    intentPatterns: [
      /como (criar|cadastrar|publicar) (um )?(produto|curso|ebook)/i,
      /vender meu curso/i,
      /adicionar produto/i,
    ],
    summary: 'Passo a passo para publicar infoprodutos e cursos com vídeo e materiais.',
    answer: `Cadastrar e publicar o seu produto no HOT-M leva menos de 2 minutos:

1. No **Painel Geral** (\`/dashboard\`), clique em **"+ Criar Novo Produto"** (ou acesse \`/dashboard/products/new\`).
2. Preencha as informações principais:
   - **Título, Formato e Descrição** (Curso em Vídeo LMS, Arquivo Digital/E-book, Mentoria, SaaS ou Combo).
   - **Preço em Kwanzas (AOA):** Defina o valor (ex: \`25.000 Kz\` ou \`0\` para Isca Digital Gratuita).
   - **Capa (Imagem ou Vídeo Curto 8s MP4/WebM)** e **Arquivo de Entrega** (quando aplicável).
3. Escolha como finalizar diretamente no rodapé da página:
   - **🚀 Publicar Agora:** Cria e já publica no Hotplace (se tiver preço e entrega válidos).
   - **✨ Guardar e Abrir no Estúdio IA:** Cria o produto e abre no Estúdio IA para gerar eBook/Whiteboard.
   - **Salvar como Rascunho (DRAFT):** Guarda para editar depois na aba **Produtos** (\`/dashboard/products\`).

Você também encontra botões diretos **🚀 Publicar** na aba **✨ Estúdio IA** (\`/dashboard/ai-studio\`), em **Produtos** (\`/dashboard/products\`) e no **Gestor de Curso (LMS)** (\`/dashboard/products/[id]/course\`).`,
    actionLinks: [
      { label: '➕ Criar Novo Produto Agora', href: '/dashboard/products/new' },
      { label: '📦 Ver Meus Produtos', href: '/dashboard/products' },
    ],
    suggestedFollowUps: [
      'Como funciona a Área de Membros (LMS)?',
      'Como configurar Order Bump e Upsell?',
      'Como colocar meu produto no Hotplace?',
    ],
  },
  {
    id: 'lms-student-area',
    category: 'PRODUCTS',
    title: 'Como funciona a Área de Membros (LMS) para os alunos',
    keywords: ['lms', 'area de membros', 'aluno', 'assistir aula', 'video', 'player', 'progresso', 'curso online', 'materiais'],
    intentPatterns: [
      /area de membros/i,
      /como os alunos assistem/i,
      /player de v[ií]deo/i,
      /lms/i,
      /biblioteca de cursos/i,
    ],
    summary: 'Ambiente completo de aprendizado com player de aula, progresso e anexos.',
    answer: `A Área de Membros (**LMS**) do HOT-M oferece uma experiência estilo streaming moderna:

- **Acesso Automático:** Assim que o Multicaixa confirma o pagamento, o aluno recebe o acesso imediato em \`/library\`.
- **Player de Vídeo Integrado:** Aulas organizadas por módulos sequenciais, com controle de velocidade (1x, 1.5x, 2x) e marcação de aula concluída.
- **Barra de Progresso:** O aluno acompanha a porcentagem do curso concluída.
- **Downloads de Materiais:** Arquivos complementares (PDFs, planilhas Excel, slides) ficam acessíveis abaixo da aula.
- **Proteção:** Conteúdo protegido com verificação de sessão de usuário para evitar pirataria.`,
    actionLinks: [
      { label: '🎓 Ver Biblioteca de Aluno', href: '/library' },
    ],
    suggestedFollowUps: [
      'Como cadastrar um produto digital ou curso em vídeo',
      'O que é o Hotplace e como navegar nele?',
    ],
  },

  // 4. FERRAMENTAS DE CONVERSÃO (BUMPS & UPSELLS)
  {
    id: 'conversion-bump-upsell',
    category: 'CONVERSION',
    title: 'Como aumentar as vendas com Order Bump e Upsell de 1 Clique',
    keywords: ['order bump', 'upsell', 'oto', 'aumentar vendas', 'funil', 'conversao', 'ticket medio', 'checkout customizer'],
    intentPatterns: [
      /order bump/i,
      /upsell/i,
      /funil de vendas/i,
      /aumentar ticket/i,
      /oto/i,
    ],
    summary: 'Aumente o faturamento em até 40% vendendo ofertas complementares no checkout e pós-compra.',
    answer: `O HOT-M possui nativamente os dois maiores aceleradores de faturamento do mercado digital:

1. **Order Bump (No Checkout):**
   - É uma caixinha de marcação que aparece direto no checkout antes do cliente pagar.
   - Ideal para vender um produto complementar barato (ex: *"Leve também o Resumo em PDF por apenas +5.000 Kz"*).
   - O cliente adiciona com 1 clique e os valores somam-se no mesmo pagamento Multicaixa.

2. **Upsell 1-Clique / OTO (One-Time-Offer):**
   - Logo após o pagamento principal ser confirmado, o cliente é direcionado para uma página especial de oferta irresistível.
   - O cliente pode aceitar a oferta sem ter que preencher todo o cadastro novamente.

Você configura ambos na aba **Produtos** (\`/dashboard/products\`), clicando em **Funil / Order Bump** ou **Editar** no produto desejado.`,
    actionLinks: [
      { label: '📦 Gerenciar Meus Produtos', href: '/dashboard/products' },
    ],
    suggestedFollowUps: [
      'Como cadastrar um produto digital ou curso em vídeo',
      'Como funciona o Programa de Afiliados?',
    ],
  },

  // 5. AFILIADOS & CO-PRODUÇÃO
  {
    id: 'affiliates-program',
    category: 'AFFILIATES',
    title: 'Como funciona o Programa de Afiliados e Comissões',
    keywords: ['afiliado', 'afiliados', 'comissao', 'link de afiliado', 'vender como afiliado', 'coproducao', 'split'],
    intentPatterns: [
      /como funciona os afiliados/i,
      /programa de afiliados/i,
      /comiss[aã]o de afiliado/i,
      /ganhar como afiliado/i,
      /link de afiliado/i,
      /coprodu/i,
    ],
    summary: 'Recrute vendedores para seu produto ou ganhe até 70% divulgando cursos de terceiros.',
    answer: `O motor de afiliação do HOT-M é determinístico e seguro:

1. **Para Produtores:**
   - No menu **Afiliados**, você pode ativar o programa para qualquer produto seu e definir a comissão (ex: 40%, 50%, 60%).
   - Seu produto passa a aparecer no **Mercado de Afiliação** para que centenas de pessoas vendam para você.

2. **Para Afiliados:**
   - Acesse a aba **Afiliados** (\`/dashboard/affiliates\`), com visualização em **⊞ Mosaico** ou **☰ Linhas em Detalhes**.
   - Escolha o produto desejado na vitrine do **Mercado de Afiliação** e clique em **"Afiliar-se Agora"**.
   - Você recebe um link exclusivo encurtado no formato \`/r/[seu_codigo]\`.
   - Divulgue o link nas suas redes. Quando alguém compra, o sistema usa **cookies seguros de 30 dias** e credita sua comissão automaticamente no seu extrato!

3. **Co-produção:**
   - Permite dividir os lucros automaticamente com um sócio, especialista ou agência com split garantido.`,
    actionLinks: [
      { label: '🤝 Acessar Mercado de Afiliados', href: '/dashboard/affiliates' },
    ],
    suggestedFollowUps: [
      'Como solicitar saque para conta bancária angolana',
      'O que é o Hotplace e como navegar nele?',
    ],
  },

  // 6. HOTPLACE (MARKETPLACE PÚBLICO)
  {
    id: 'hotplace-overview',
    category: 'HOTPLACE',
    title: 'O que é o Hotplace e como navegar nele',
    keywords: ['hotplace', 'marketplace', 'vitrine', 'loja', 'catalogo', 'cursos angola', 'comprar curso', 'navegar'],
    intentPatterns: [
      /o que [eé] o hotplace/i,
      /marketplace/i,
      /vitrine/i,
      /cat[aá]logo/i,
      /onde comprar cursos/i,
    ],
    summary: 'A maior vitrine pública de cursos, e-books e mentorias de Angola com compra em Kwanzas.',
    answer: `O **Hotplace** (\`/hotplace\` ou \`/marketplace\`) é o catálogo público oficial do HOT-M:

- **Para Compradores e Alunos:**
  - Navegue por nichos: *Marketing & Vendas*, *Negócios & Importação*, *Finanças & BODIVA*, *Tecnologia & IA*, *Idiomas & Educação*.
  - Use a **busca em tempo real** para achar cursos pelo nome do professor ou tema.
  - Veja a temperatura estilo Hotmart (ex: \`🔥 150°\`), notas, depoimentos e o que está incluso no curso.
  - Compre diretamente com **Multicaixa Express ou Referência**.

- **Para Criadores:**
  - Ao publicar seu produto, ele ganha visibilidade instantânea na vitrine para milhares de pessoas em Angola e no exterior!`,
    actionLinks: [
      { label: '🔥 Abrir o Hotplace Agora', href: '/marketplace' },
      { label: '➕ Publicar Produto no Hotplace', href: '/dashboard/products/new' },
    ],
    suggestedFollowUps: [
      'Como pagar com Multicaixa Express e Referência',
      'Como cadastrar um produto digital ou curso em vídeo',
    ],
  },

  // 7. PWA & MODO OFFLINE
  {
    id: 'pwa-install-app',
    category: 'PWA',
    title: 'Como instalar o aplicativo HOT-M (PWA) no celular ou PC',
    keywords: ['pwa', 'aplicativo', 'app', 'instalar', 'baixar app', 'celular', 'telefone', 'android', 'iphone', 'offline'],
    intentPatterns: [
      /como (instalar|baixar) o app/i,
      /instalar no celular/i,
      /instalar no telefone/i,
      /pwa/i,
      /funciona offline/i,
    ],
    summary: 'Instale o HOT-M como app nativo sem precisar da Play Store ou App Store.',
    answer: `O HOT-M é um **PWA (Progressive Web App)** completo. Você pode instalá-lo como um app de celular ou aplicativo de desktop:

- **No Android (Google Chrome):**
  - Ao abrir o site, clique no banner **"📲 Instalar App HOT-M"** no rodapé.
  - Ou clique nos três pontinhos (\`⋮\`) no topo direito e selecione **"Instalar aplicativo"** / **"Adicionar à tela inicial"**.

- **No iPhone / iPad (Safari):**
  - Toque no botão de **Compartilhar** (ícone quadrado com uma seta para cima).
  - Role para baixo e selecione **"Adicionar à Tela de Início"**.

- **No Computador (Chrome / Edge):**
  - Clique no ícone de monitor com seta na barra de endereços ou no banner inferior.

> 📡 **Superpoder Offline:** O app funciona mesmo sem conexão à internet! Cursos e aulas já assistidas continuam salvas no seu aparelho na página \`/offline\`!`,
    actionLinks: [
      { label: '🔥 Ir para a Página Inicial', href: '/' },
      { label: '📡 Ver Tela Offline', href: '/offline' },
    ],
    suggestedFollowUps: [
      'Como funciona a Área de Membros (LMS)?',
      'Como pagar com Multicaixa Express e Referência',
    ],
  },

  // 8. PAINEL ADMIN & PERMISSÕES RBAC
  {
    id: 'admin-panel-rbac',
    category: 'ADMIN',
    title: 'Como funciona o Painel de Administração e Permissões',
    keywords: ['admin', 'administrador', 'super admin', 'paineis', 'painel admin', 'rbac', 'funcoes', 'governança'],
    intentPatterns: [
      /painel de admin/i,
      /como funciona o admin/i,
      /super admin/i,
      /permiss[oõ]es/i,
      /governan/i,
    ],
    summary: 'Controle de liquidez, auditoria de GMV e gestão de papéis de usuários.',
    answer: `O **Centro de Administração do HOT-M** (\`/dashboard/admin\`) é uma área restrita de governança da plataforma:

- **KPIs da Plataforma:** Visualização do Volume Bruto Transacionado (GMV) discriminado em Kwanza (AOA), Dólar (USD), Euro (EUR) e Real (BRL).
- **Gestão de Utilizadores:** Busca e alteração de papéis RBAC:
  - \`BUYER\`: Comprador/Aluno.
  - \`PRODUCER\`: Criador/Produtor de conteúdo.
  - \`AFFILIATE\`: Vendedor afiliado.
  - \`ADMIN\` / \`SUPER_ADMIN\`: Operações globais e gestão da plataforma.
- **Configurações Globais:** Alteração da taxa percentual da HOT-M, prazos de garantia e modo de manutenção.`,
    actionLinks: [
      { label: '🛡️ Acessar Painel de Admin', href: '/dashboard/admin' },
    ],
    suggestedFollowUps: [
      'Quais são as taxas da plataforma?',
      'Como funciona o Suporte e Disputas?',
    ],
  },

  // 9. SUPORTE & DISPUTAS
  {
    id: 'support-and-disputes',
    category: 'SUPPORT',
    title: 'Como funciona a Central de Suporte e Garantia de Reembolso',
    keywords: ['suporte', 'ajuda', 'ticket', 'duvida', 'reembolso', 'garantia', 'disputa', 'cancelar compra', 'devolucao'],
    intentPatterns: [
      /como (pedir|funciona o) reembolso/i,
      /garantia/i,
      /suporte/i,
      /abrir chamado/i,
      /disputa/i,
    ],
    summary: 'Atendimento direto, garantia incondicional de 7 dias e resolução de chamados.',
    answer: `O HOT-M protege alunos e produtores com mediação transparente:

1. **Garantia Incondicional de 7 a 14 Dias:**
   - Todos os produtos possuem garantia assegurada. Se o comprador não ficar satisfeito com o curso, pode solicitar o estorno dentro do prazo.

2. **Abertura de Chamados (Tickets):**
   - Acesse **Suporte** no painel (\`/dashboard/support\`).
   - Você pode enviar mensagens com anexos diretamente para o produtor ou time de moderação.
   - Histórico em tempo real de mensagens com status: *Aberto*, *Em Análise*, *Resolvido*.

3. **Reembolso Seguro:**
   - Ao aprovar o estorno, o saldo do produtor/afiliado é debitado automaticamente no livro-razão e o comprador é ressarcido com conciliação contábil.`,
    actionLinks: [
      { label: '🎧 Acessar Central de Suporte', href: '/dashboard/support' },
    ],
    suggestedFollowUps: [
      'Como solicitar saque para conta bancária angolana',
      'Como pagar com Multicaixa Express e Referência',
    ],
  },

  // 10. GERAL & TAXAS
  {
    id: 'general-platform-fees',
    category: 'GENERAL',
    title: 'Quais são as taxas e comissões da plataforma HOT-M',
    keywords: ['taxa', 'taxas', 'quanto custa', 'comissao plataforma', 'gratis', 'mensalidade', 'preco'],
    intentPatterns: [
      /quanto custa/i,
      /quais (s[aã]o as )?taxas/i,
      /mensalidade/i,
      /tem custo fixo/i,
      /porcentagem/i,
    ],
    summary: 'Zero mensalidade. O HOT-M só ganha uma pequena porcentagem quando você vende.',
    answer: `No HOT-M você **NÃO paga nenhuma mensalidade fixa nem taxa de adesão**:

- **Cadastro Gratuito:** Crie sua conta, cadastre cursos ilimitados e publique checkouts sem pagar nada.
- **Taxa por Venda Realizada:** Apenas quando você realiza uma venda aprovada por Multicaixa ou cartão, uma pequena taxa de intermediação (padrão de 8.5% a 9.9%) é retida automaticamente para cobrir a infraestrutura e a compensação bancária ProxyPay.
- **Você só ganha se vender:** Risco zero para o criador de conteúdo começar seu negócio digital em Angola!`,
    actionLinks: [
      { label: '🚀 Criar Conta Gratuita', href: '/auth/signup' },
      { label: '🔥 Conhecer o Hotplace', href: '/marketplace' },
    ],
    suggestedFollowUps: [
      'Como pagar com Multicaixa Express e Referência',
      'Como solicitar saque para conta bancária angolana',
      'Como cadastrar um produto digital ou curso em vídeo',
    ],
  },

  // 10. AI STUDIO & WHITEBOARD STUDIO 2.0
  {
    id: 'ai-studio-whiteboard',
    category: 'AI_STUDIO',
    title: 'Como usar o Estúdio IA e o Whiteboard Studio 2.0',
    keywords: ['ai studio', 'whiteboard', 'whiteboard 2', 'mao virtual', 'voz neural', 'mp4', '4k', 'avatar', 'heygen', 'd-id', 'animacao', 'video', 'estudio', 'roteiro'],
    intentPatterns: [
      /ai studio/i,
      /whiteboard/i,
      /m[aã]o virtual/i,
      /voz neural/i,
      /exportar mp4/i,
      /avatar/i,
      /anima[cç][aã]o/i,
      /est[uú]dio/i,
    ],
    summary: 'Whiteboard Studio 2.0 (mão virtual, 8 estilos, voz neural HD, MP4 4K), Estúdio Editorial, Hybrid Studio e Templates & Agentes.',
    answer: `O **Estúdio IA HOT-M** (aba **✨ Estúdio IA** no topo do painel ou em \`/dashboard/ai-studio\`) reúne o **Project Hub** (com alternador **⊞ Mosaico / ☰ Linhas em Detalhes** e botão direto **🚀 Publicar** para projetos ligados a produto) e 4 modos principais:

1. **✏️ Whiteboard Studio 2.0 (Destaque):** Crie vídeos animados a partir de **Ideia**, **Texto**, **Documento (PDF/DOCX/TXT)** ou **Roteiro**, com **mão virtual realista**, **8 estilos visuais**, **Timeline Multi-Faixas**, **Voz Neural HD de Estúdio** (embutida no MP4), música de fundo masterizada e **Exportação MP4 real (720p, 1080p e 4K)** + ZIP de PNGs.
2. **📘 Estúdio Editorial (eBooks + YouTube → eBook AI):** 10 temas editoriais, Editor Visual em 3 painéis, Estúdio de Capas, importação DOCX/PDF/TXT e exportação **PDF, EPUB 3 e DOCX**.
3. **🎬 Hybrid Studio & Avatar Studio:** Cursos completos com aulas profundas e botão **✏️ Whiteboard Studio 2.0** em cada aula com **🚀 Vincular MP4 à Aula**.
4. **🧩 Templates & Agentes Builder:** Pacotes Notion, CSV, Prompts e \`SKILL.md\`.`,
    actionLinks: [
      { label: '✨ Abrir Estúdio IA Agora', href: '/dashboard/ai-studio' },
      { label: '✏️ Abrir Whiteboard Studio 2.0', href: '/dashboard/ai-studio?tab=WHITEBOARD' },
      { label: '➕ Criar Novo Produto', href: '/dashboard/products/new' },
    ],
    suggestedFollowUps: [
      'Como criar um eBook a partir de um vídeo do YouTube?',
      'Como gerar Voz Neural HD e exportar MP4 no Whiteboard 2.0?',
      'Como usar o Super Agente CEO e os 11 especialistas?',
    ],
  },

  // 11. ESTÚDIO EDITORIAL DE EBOOKS & YOUTUBE → EBOOK AI
  {
    id: 'ai-studio-ebooks-visuals',
    category: 'AI_STUDIO',
    title: 'Estúdio Editorial de eBooks & YouTube → eBook AI',
    keywords: ['ebook', 'e-book', 'livro', 'pdf', 'epub', 'docx', 'youtube', 'capa', 'editorial', 'capitulo', 'kit 360', 'preparar'],
    intentPatterns: [
      /e-?book/i,
      /youtube/i,
      /est[uú]dio editorial/i,
      /epub|docx/i,
      /kit 360/i,
      /preparar produto/i,
    ],
    summary: 'Estúdio Editorial com 10 temas, Editor Visual, Estúdio de Capas, YouTube → eBook (2 modos) e exportação PDF/EPUB/DOCX.',
    answer: `O **Estúdio Editorial Inteligente HOT-M** transforma ideias, documentos ou vídeos do YouTube em publicações digitais profissionais:

- **3 Formas de Criar:** Com IA do zero, importando **DOCX / PDF / TXT / Markdown**, ou via **YouTube → eBook AI** em 2 modos (**Modo 1: Inspiração 100% Original** com aprovação obrigatória do conceito e índice; **Modo 2: Conversão Autorizada**).
- **10 Estilos Editoriais + Editor Visual 3 Painéis:** Edite capítulos, blocos, tabelas, gráficos, citações, arraste secções, use Undo/Redo e crie a capa comercial no **Estúdio de Capas**.
- **Exportação Profissional:** Exporte em **PDF vetorial nativo**, **EPUB 3** e **DOCX**, além de publicar direto no cofre privado \`digital_assets\` com **Kit de Vendas 360°**.`,
    actionLinks: [
      { label: '📘 Abrir Estúdio Editorial', href: '/dashboard/ai-studio?tab=EBOOK' },
      { label: '📦 Ir para Meus Produtos', href: '/dashboard/products' },
    ],
    suggestedFollowUps: [
      'Como usar o Whiteboard Studio 2.0?',
      'Como usar o Super Agente CEO e os 11 especialistas?',
      'Como cadastrar um SaaS ou Site na HOT-M?',
    ],
  },

  // 11B. API & IA (DEVELOPER / AGENT GATEWAY / MCP)
  {
    id: 'developer-api-agent-gateway',
    category: 'AI_STUDIO',
    title: '🔌 API & IA — Chaves API, Agent Gateway e Integração MCP',
    keywords: ['api', 'api key', 'developer', 'desenvolvedor', 'claude', 'mcp', 'agent-gateway', 'integracao', 'webhook'],
    intentPatterns: [
      /api key|agent-gateway|claude|mcp|desenvolvedor|aba api/i,
      /integrar (agente|sistema|api)/i,
    ],
    summary: 'Gere chaves API na aba API & IA (/dashboard/developer) para integrar agentes externos e MCP.',
    answer: `Na aba **🔌 API & IA** (\`/dashboard/developer\`) você integra agentes externos e automações à sua conta HOT-M:

- **Chaves API (API Keys):** Crie e revogue chaves com permissões controladas para automações externas.
- **Agent Gateway (\`/api/v1/agent-gateway\`):** Endpoint oficial para ligar o **Claude / MCP** ou outros agentes externos à operação da sua conta com segurança.
- **Webhooks de Produto:** Para receber notificações de vendas por produto, acesse a aba **Produtos** (\`/dashboard/products\`) e abra **Webhooks** no produto desejado.`,
    actionLinks: [
      { label: '🔌 Abrir API & IA', href: '/dashboard/developer' },
      { label: '🤖 Abrir Agentes IA', href: '/dashboard/agents' },
    ],
    suggestedFollowUps: [
      'Como usar o Super Agente CEO e os 11 especialistas?',
      'Como usar o Whiteboard Studio 2.0?',
    ],
  },

  // 12. 4 GATEWAYS DE PAGAMENTO (EXPRESS, REFERÊNCIA, PAYPAY, PAYPAL)
  {
    id: 'payment-gateways-all',
    category: 'MULTICAIXA',
    title: 'Quais meios de pagamento o HOT-M aceita (Express, Referência, PayPay e PayPal)',
    keywords: ['paypay', 'paypal', 'express', 'referencia', 'gateway', 'meios de pagamento', 'dolar', 'usd', 'kwanza', 'internacional'],
    intentPatterns: [
      /paypay/i,
      /paypal/i,
      /meios de pagamento|formas de pagamento|gateways/i,
      /vender (fora|internacional|em d[oó]lar)/i,
    ],
    summary: 'Checkout multi-gateway pronto para Multicaixa Express, Referência, PayPay África e PayPal.',
    answer: `O checkout do HOT-M suporta **4 meios de pagamento integrados** para vendas locais em Angola e internacionais:

1. **Multicaixa Express:** Pagamento instantâneo por telefone em Kwanzas (AOA).
2. **Referência Multicaixa (ProxyPay):** Entidade e Referência para ATM ou Internet Banking.
3. **PayPay África:** Carteira digital e QR Code móvel em Angola.
4. **PayPal (Internacional):** Receba vendas em USD/EUR de clientes na diáspora e no mundo todo.

Ao clicar em **Comprar** em qualquer produto do Hotplace, o comprador escolhe o método preferido diretamente na tela de pagamento.`,
    actionLinks: [
      { label: '🔥 Explorar Hotplace', href: '/marketplace' },
      { label: '💱 Ver Câmbio & Moedas', href: '/dashboard/finance/exchange-rates' },
    ],
    suggestedFollowUps: [
      'Como solicitar saque para conta bancária angolana',
      'Como funcionam os Combos e Iscas Gratuitas?',
    ],
  },

  // 13. COMBOS (BUNDLES) & ISCAS DIGITAIS GRATUITAS (0 KZ)
  {
    id: 'bundles-and-free-lead-magnets',
    category: 'CONVERSION',
    title: 'Como funcionam os Combos com Desconto e Iscas Gratuitas (0 Kz)',
    keywords: ['combo', 'combos', 'bundle', 'pacote', 'gratis', 'gratuito', '0 kz', 'isca', 'lead magnet', 'desconto'],
    intentPatterns: [
      /combo|pacote|bundle/i,
      /gr[aá]tis|gratuit|0\s*kz|isca/i,
    ],
    summary: 'Pacotes combinados com até 60% de economia e materiais gratuitos (0 Kz) com Upsell imediato.',
    answer: `O Hotplace agora conta com duas alavancas poderosas de conversão:

1. **📦 Combos / Pacotes (Bundles):** Reúnem vários infoprodutos com até **60% de desconto** (ex: *Combo 10 em 1 Gastronomia Mundial* e *Combo Empreendedor Digital Pro*). Filtre por **📦 Combos** no Hotplace!
2. **🎁 Iscas Digitais Gratuitas (0 Kz):** Materiais gratuitos que qualquer utilizador pode resgatar em 1 clique (**🎁 Baixar Grátis**). O acesso cai imediatamente na **Biblioteca (\`/library\`)** e exibe uma **Oferta Especial de Boas-Vindas (Upsell)** de um Combo relacionado.`,
    actionLinks: [
      { label: '🔥 Ver Combos & Grátis no Hotplace', href: '/marketplace' },
      { label: '📚 Abrir Minha Biblioteca', href: '/library' },
    ],
    suggestedFollowUps: [
      'Como funciona o Ranking e a Temperatura dos produtos?',
      'Como comercializar SaaS e Assinaturas no HOT-M?',
    ],
  },

  // 14. SAAS, ASSINATURAS & RANKING HOTMART-GRADE
  {
    id: 'saas-subscriptions-ranking',
    category: 'SAAS',
    title: 'SaaS, Assinaturas Recorrentes, Temperatura e Analytics Pro',
    keywords: ['saas', 'assinatura', 'assinaturas', 'recorrente', 'mensal', 'temperatura', 'ranking', 'blueprint', 'analytics', 'mais vendidos', 'grafico vendas'],
    intentPatterns: [
      /saas|assinatura|recorr[eê]ncia/i,
      /temperatura|blueprint|ranking|mais vendidos/i,
      /analytics|gr[aá]fico de vendas/i,
    ],
    summary: 'Venda software por assinatura recorrente e acompanhe Temperatura (0°–150°C), Ranking e gráficos por produto.',
    answer: `O HOT-M também funciona como plataforma completa de **SaaS & Assinaturas** + **Analytics Profissional**:

- **🚀 SaaS & Planos Recorrentes:** Cadastre planos mensais/anuais na aba de Assinaturas do produto; os clientes gerem tudo em **Minha Biblioteca (\`/library\`)**.
- **🔥 Ranking & Temperatura (0°–150°C):** O Hotplace exibe a posição no ranking (#1 até o último), **Temperatura**, **Blueprint %** e **Comissão de Afiliados**, com alternância entre visualização **⊞ Mosaico** e **☰ Detalhes**.
- **📈 Gráficos por Produto & Métricas:** Na aba **Produtos** (\`/dashboard/products\`), clique em **📊 Gráfico** em qualquer item para ver a curva de vendas desde a criação, ou abra a aba **Métricas** (\`/dashboard/analytics\`) para KPIs completos.`,
    actionLinks: [
      { label: '📈 Abrir Métricas', href: '/dashboard/analytics' },
      { label: '📦 Ver Produtos & Gráficos', href: '/dashboard/products' },
      { label: '🔥 Ver Ranking no Hotplace', href: '/marketplace' },
    ],
    suggestedFollowUps: [
      'Como usar o HOT-M AI Studio e o Whiteboard Studio?',
      'Como solicitar saque para conta bancária angolana',
    ],
  },

  // 15. SUPER AGENTE CEO + 11 ESPECIALISTAS + WHATSAPP 1-CLIQUE & HISTÓRICO
  {
    id: 'super-ceo-agents-12',
    category: 'AI_STUDIO',
    title: '👑 Super Agente CEO + 11 Especialistas, WhatsApp 1-Clique e Histórico',
    keywords: [
      'super agente',
      'ceo',
      'orquestrador',
      'agentes',
      'copywriter',
      'radar de nichos',
      'retencao',
      'ltv',
      'whatsapp',
      'aplicar copy',
      'historico',
    ],
    intentPatterns: [
      /super agente|ceo|orquestrador/i,
      /quantos agentes|quais agentes|centro de agentes/i,
      /copywriter|radar de nichos|reten[cç][aã]o|ltv/i,
      /whatsapp.*agente|aplicar copy/i,
    ],
    summary: 'O Centro de Agentes conta com 12 agentes reais ligados ao Supabase, liderados pelo Super Agente CEO.',
    answer: `A aba **🤖 Agentes** (\`/dashboard/agents\`) possui **12 agentes reais ligados ao seu Supabase** — com visualização configurável entre **⊞ Mosaico** e **☰ Linhas em Detalhes**:

- **👑 Super Agente CEO (Orquestrador Geral):** Recebe a sua meta (ex: *"Faturar 500.000 Kz esta semana"*), mobiliza automaticamente de 3 a 5 especialistas, cruza dados reais e gera um **Plano Executivo 360°**.
- **11 Especialistas:** **✍️ Copywriter & Ofertas**, **🔎 Radar de Nichos**, **🛡️ Retenção & LTV**, **💼 Closer 24/7**, **🔥 Recuperador Multicaixa**, **🤝 Caçador de Afiliados**, **📊 Tráfego & Ads**, **💰 CFO Precificação**, **📈 Growth**, **🎓 Tutor LMS** e **🛡️ Operações Admin**.
- **Execução em 1 Clique:** Envie qualquer script direto para **📲 WhatsApp (+244 automático)**, clique em **✍️ Aplicar Copy na Página de Vendas** ou consulte todos os planos antigos no **🗂️ Histórico de Missões Salvas**.`,
    actionLinks: [
      { label: '👑 Abrir Super Agente CEO', href: '/dashboard/agents' },
      { label: '✨ Abrir Estúdio IA', href: '/dashboard/ai-studio' },
    ],
    suggestedFollowUps: [
      'Como aparecer na 1ª página do Hotplace com vídeo de 8s?',
      'Como funciona o Saque Express 24h e os Planos PRO?',
    ],
  },

  // 16. DESTAQUE 1.ª PÁGINA HOTPLACE & VÍDEO CAPA 8S
  {
    id: 'hotplace-first-page-boost-video',
    category: 'HOTPLACE',
    title: '🔥 Destaque na 1.ª Página do Hotplace & Vídeo Capa 8s Automático',
    keywords: [
      'primeira pagina',
      '1ª pagina',
      '1a pagina',
      'destaque',
      'impulsionar',
      'patrocinado',
      'permanente',
      'video 8s',
      'autoplay',
      'capa video',
    ],
    intentPatterns: [
      /1[ªa] p[aá]gina|primeira p[aá]gina|impulsionar|patrocin/i,
      /v[ií]deo.*8s|capa.*v[ií]deo|autoplay.*hotplace/i,
    ],
    summary: 'Impulsione produtos por horas, dias, semanas ou permanente e ative vídeos capa autoplay de 8 segundos no Hotplace.',
    answer: `Destaque o seu produto no topo do **Hotplace (\`/marketplace\`)** com dois recursos de alta conversão:

1. **🚀 Impulsionamento na 1.ª Página (\`/dashboard/products/[id]/sponsor\`):**
   - Planos por **6 Horas, 24 Horas, 3 Dias, 7 Dias, 2 Semanas, 15 Dias, 30 Dias e Permanente**.
   - **Gestão justa de demanda:** máximo de **5 vagas Permanentes** no topo e **rotação justa automática** para os 6 espaços patrocinados da 1.ª página.
2. **🎬 Vídeo Capa Autoplay de 8 Segundos:**
   - Os cards do Hotplace reproduzem automaticamente vídeos curtos MP4/WebM (até 20 MB) em loop de 8s.
   - Não tem editor? Na edição do produto ou no Centro de Agentes, clique em **🎬 Gerar Vídeo Capa 8s com IA (Whiteboard 2.0)** e publique com 1 clique!`,
    actionLinks: [
      { label: '📦 Escolher Produto p/ Impulsionar', href: '/dashboard/products' },
      { label: '🔥 Ver 1ª Página do Hotplace', href: '/marketplace' },
    ],
    suggestedFollowUps: [
      'Como usar o Super Agente CEO e os 11 especialistas?',
      'Como funciona o Saque Express 24h e os Planos PRO?',
    ],
  },

  // 17. PLANOS PRO/STUDIO, CRÉDITOS IA & SAQUE EXPRESS 24H
  {
    id: 'pro-plans-express-withdrawal',
    category: 'FINANCE',
    title: '💎 Planos HOT-M PRO / Studio, Créditos IA & Saque Express 24h',
    keywords: [
      'plano pro',
      'studio',
      'creditos ia',
      'recarga',
      'billing',
      'saque express',
      'saque rapido',
      '24h',
      'taxa 3%',
      'monetizacao',
    ],
    intentPatterns: [
      /plano pro|plano studio|cr[eé]ditos ia|recarga.*cr[eé]dito/i,
      /saque express|saque 24h|saque r[aá]pido|taxa.*3%/i,
    ],
    summary: 'Assine HOT-M PRO (300 créditos) ou Studio (1.200 créditos), recarregue créditos IA com protecção anti-duplicação e receba saques em até 24h com Saque Express (3%).',
    answer: `A HOT-M oferece opções flexíveis e 100% protegidas por transacções atómicas para acelerar a sua produção com IA e o seu fluxo de caixa em Kwanzas:

1. **💎 Planos & Créditos IA (\`/dashboard/billing\`):**
   - **Starter:** **Grátis** (**30 créditos IA** iniciais para começar).
   - **HOT-M PRO:** **9.900 Kz/mês** (**300 créditos IA/mês**).
   - **HOT-M Studio & Agência:** **24.900 Kz/mês** (**1.200 créditos IA/mês** para equipas, escolas e produção em escala).
   - **Pacotes Avulsos (Top-Up):** **+50 créditos (2.500 Kz)** ou **+200 créditos (8.000 Kz)** — preservam o seu plano actual sem alterar o nível nem a mensalidade.
   - **🛡️ Protecção contra Cobrança Duplicada:** se a internet cair ou actualizar a página (F5) durante a activação, o sistema recupera a mesma transacção automaticamente sem debitar duas vezes.
   - **🔄 Devolução Automática de Créditos IA:** se o motor de IA ficar indisponível durante a geração de um capítulo, revisão editorial, template/agente ou preparação de produto, os créditos são **devolvidos automaticamente** à sua carteira.
2. **⚡ Saque Express 24h vs Saque Padrão (\`/dashboard/finance/withdraw\`):**
   - **Saque Padrão:** **0% de taxa** (liquidação em 2 a 5 dias úteis no seu IBAN \`AO06...\`).
   - **⚡ Saque Express 24h:** prioridade máxima em até 24h úteis com **taxa transparente de 3%** calculada antes de confirmar. Caso um Saque Express seja rejeitado antes da transferência bancária, **100% do valor (incluindo a taxa)** regressa ao seu Saldo Disponível.`,
    actionLinks: [
      { label: '💎 Ver Planos PRO & Créditos IA', href: '/dashboard/billing' },
      { label: '💸 Solicitar Saque Express / Padrão', href: '/dashboard/finance/withdraw' },
    ],
    suggestedFollowUps: [
      'Como usar o Super Agente CEO e os 11 especialistas?',
      'Como funciona a devolução automática de créditos IA?',
      'Como aparecer na 1ª página do Hotplace com vídeo de 8s?',
    ],
  },

  // 18. SEGURANÇA FINANCEIRA ATÓMICA, IDEMPOTÊNCIA & DEVOLUÇÃO DE CRÉDITOS IA
  {
    id: 'atomic-security-credits-compensation',
    category: 'FINANCE',
    title: '🛡️ Segurança Financeira Atómica, Protecção contra Falhas & Devolução de Créditos IA',
    keywords: [
      'devolucao',
      'compensacao',
      'perdi creditos',
      'erro ia',
      'cobranca duplicada',
      'atualizei a pagina',
      'f5',
      'idempotencia',
      'ledger atomico',
      'seguranca financeira',
    ],
    intentPatterns: [
      /devolu[cç][aã]o.*cr[eé]dito|compensa[cç][aã]o.*cr[eé]dito|perdi.*cr[eé]dito/i,
      /cobran[cç]a duplicada|duplo clique|atualizei a p[aá]gina|caiu a internet/i,
      /ledger at[oó]mico|seguran[cç]a financeira|reconcilia/i,
    ],
    summary: 'Entenda como o Ledger Atómico e o AI Core Gateway protegem o seu saldo em Kwanzas e os seus créditos IA contra falhas e duplicações.',
    answer: `A HOT-M opera com arquitectura financeira de nível bancário para proteger tanto o seu saldo em **Kwanzas (AOA)** como os seus **Créditos IA**:

1. **🔄 Devolução Automática de Créditos IA:**
   - Se o fornecedor de IA ficar indisponível durante a criação de um capítulo, revisão editorial, template/agente ou auto-preparação, o sistema **devolve automaticamente os créditos** à sua carteira.
   - Em caso de *timeout* incerto, a operação fica marcada para verificação segura (reconciliação administrativa) sem cobranças duplicadas.
2. **🛡️ Protecção contra Duplo Clique e Queda de Internet (\`/dashboard/billing\`):**
   - Todas as activações de plano e recargas utilizam chaves de idempotência persistidas no navegador: mesmo que a ligação caia ou faça **F5**, a operação é retomada sem risco de débito duplo.
3. **🏦 Ledger Atómico de Partidas Dobradas:**
   - Vendas, saques, patrocínios, reembolsos e activações de planos correm em transacções atómicas imutáveis na base de dados — é impossível o seu saldo ficar inconsistente ou negativo por cliques simultâneos.`,
    actionLinks: [
      { label: '💎 Minha Carteira & Planos IA', href: '/dashboard/billing' },
      { label: '💰 Extrato Financeiro (Kz)', href: '/dashboard/finance' },
      { label: '🎧 Suporte HOT-M', href: '/dashboard/support' },
    ],
    suggestedFollowUps: [
      'Como funciona o Saque Express 24h e os Planos PRO?',
      'Como usar o Super Agente CEO e os 11 especialistas?',
    ],
  },

  // 19. MAPA OFICIAL DAS ABAS, VISUALIZAÇÃO MOSAICO/LINHAS & PUBLICAÇÃO DIRECTA
  {
    id: 'panel-navigation-views-publish',
    category: 'GENERAL',
    title: '🧭 Mapa Oficial das Abas do Painel, Modos Mosaico/Linhas & Botão Publicar',
    keywords: [
      'abas',
      'menu',
      'navegacao',
      'onde fica',
      'mosaico',
      'linhas em detalhes',
      'modo detalhes',
      'botao publicar',
      'publicar agora',
      'publicar curso',
      'perfil',
      'notificacoes',
      'ranking',
      'recuperar vendas',
    ],
    intentPatterns: [
      /quais (s[aã]o as )?abas|onde fica|como encontro|mapa do painel/i,
      /mosaico|linhas em detalhes|modo detalhes|modo lista/i,
      /bot[aã]o publicar|onde (eu )?publico|publicar (produto|curso|projeto)/i,
    ],
    summary: 'Lista exata das abas reais do Painel HOT-M, alternância Mosaico/Linhas em Detalhes e onde publicar produtos e cursos.',
    answer: `As **abas reais do menu superior do Painel HOT-M** são:

- **Painel Geral** (\`/dashboard\`) — KPIs e atalhos (**+ Criar Novo Produto**, **Solicitar Saque**, **💬 Recuperar Vendas** em \`/dashboard/recovery\`, **🏆 Ranking & XP** em \`/dashboard/leaderboard\`, **🔔 Notificações** em \`/dashboard/notifications\`).
- **✨ Estúdio IA** (\`/dashboard/ai-studio\`) — Project Hub (**⊞ Mosaico / ☰ Linhas em Detalhes** + botão **🚀 Publicar**), Whiteboard 2.0, Estúdio Editorial, Hybrid e Templates.
- **🔥 Hotplace** (\`/marketplace\`), **Produtos** (\`/dashboard/products\`), **Finanças** (\`/dashboard/finance\`), **💎 Planos PRO** (\`/dashboard/billing\`), **Métricas** (\`/dashboard/analytics\`), **Afiliados** (\`/dashboard/affiliates\`), **🤖 Agentes** (\`/dashboard/agents\`), **🔌 API & IA** (\`/dashboard/developer\`), **Suporte** (\`/dashboard/support\`), **Perfil** (\`/dashboard/profile\`) e **🎓 Minha Biblioteca** (\`/library\`).

**Modos ⊞ Mosaico / ☰ Linhas em Detalhes:** disponíveis em **Hotplace**, **Produtos**, **🤖 Agentes**, **✨ Estúdio IA**, **Afiliados** e **Minha Biblioteca**.
**Botão 🚀 Publicar:** disponível em \`/dashboard/products/new\` (**Publicar Agora**), \`/dashboard/ai-studio\`, \`/dashboard/products\` e \`/dashboard/products/[id]/course\` (**Publicar Curso**).`,
    actionLinks: [
      { label: '🚀 Painel Geral', href: '/dashboard' },
      { label: '📦 Produtos', href: '/dashboard/products' },
      { label: '✨ Estúdio IA', href: '/dashboard/ai-studio' },
      { label: '🤖 Agentes IA', href: '/dashboard/agents' },
    ],
    suggestedFollowUps: [
      'Como cadastrar e publicar um produto novo?',
      'Como usar o Super Agente CEO e os 11 especialistas?',
      'Como funciona o Saque Express 24h e os Planos PRO?',
    ],
  },

  // 20. HOT-M ADS — PUBLICIDADE NATIVA & PATROCÍNIOS DIRECTOS B2B
  {
    id: 'hotm-ads-native-sponsorships',
    category: 'HOTPLACE',
    title: '📣 HOT-M Ads — Publicidade Nativa, Banners Patrocinados & Como Anunciar',
    keywords: [
      'publicidade',
      'anunciar',
      'anuncio',
      'anuncios',
      'banner',
      'patrocinado',
      'patrocinio',
      'hot-m ads',
      'parceiro',
      'marca',
      'empresa',
      'ctr',
    ],
    intentPatterns: [
      /publicidade|anunciar|an[uú]ncio|hot-?m ads/i,
      /banner (patrocinado|no topo)|patroc[ií]nio (directo|direto|b2b)|parceiro oficial/i,
      /aba publicidade|campanha(s)? de publicidade|ctr/i,
    ],
    summary: 'Banners patrocinados nativos no topo do Hotplace e na Biblioteca, vendidos em Kwanzas a marcas e criadores, com impressões, cliques e CTR reais.',
    answer: `O **HOT-M Ads** é o sistema oficial de **publicidade nativa** da plataforma, pensado para o mercado angolano (100% em **Kwanzas**, sem anúncios externos de terceiros):

1. **📍 Onde os anúncios aparecem:**
   - **🔥 Topo do Hotplace** (\`/marketplace\`) — banner hero rotativo de maior visibilidade.
   - **🎓 Minha Biblioteca** (\`/library\`) — banner compacto e discreto.
   - **Nunca** no Checkout nem dentro de cursos pagos (para não prejudicar as vendas).
2. **🏢 Para Marcas, Empresas e Criadores (Anunciantes):**
   - Clique em **"Anunciar na HOT-M"** no rodapé de qualquer banner ou abra um chamado na aba **Suporte** (\`/dashboard/support\`) indicando a marca, a oferta, o link e o período desejado.
   - Cada campanha recebe relatório com **impressões, cliques e CTR (%)** reais.
   - Para destacar **um produto próprio** no Hotplace, use também o **🚀 Impulsionamento na 1.ª Página** na aba **Produtos** (\`/dashboard/products\` → Impulsionar).
3. **🛡️ Para Administradores:** gerem tudo na aba **📣 Publicidade** do **Painel Admin** (\`/dashboard/admin\`): criar campanha (marca, título, oferta, link, imagem, local, tema, valor em Kz e duração em dias), pausar/activar, remover e acompanhar a receita total e o CTR médio.`,
    actionLinks: [
      { label: '📣 Anunciar na HOT-M', href: '/dashboard/support' },
      { label: '🔥 Ver Hotplace', href: '/marketplace' },
      { label: '🚀 Impulsionar Meu Produto', href: '/dashboard/products' },
    ],
    suggestedFollowUps: [
      'Como aparecer na 1ª página do Hotplace com vídeo de 8s?',
      'Quais são as abas do painel e onde fica o botão Publicar?',
      'Quais são as taxas e comissões da plataforma HOT-M?',
    ],
  },

  // 21. NOVIDADES UX 2026 — AMAZON/ALIEXPRESS DETAILS, BOLINHAS (?), CTRL+K, CARTAZ STORIES, LINK DA BIO & PLACAS
  {
    id: 'hotm-ux-2026-suite',
    category: 'GENERAL',
    title: '✨ Novidades UX 2026 — Hotplace Amazon/AliExpress, Bolinhas (?), Ctrl+K, Cartaz Stories, Link da Bio & Placas',
    keywords: [
      'novidades',
      'bolinha',
      'interrogacao',
      'ctrl+k',
      'tema escuro',
      'modo escuro',
      'economia de dados',
      'flash deals',
      'ofertas relampago',
      'favoritos',
      'lista de desejos',
      'comparador',
      'comparar',
      'cartaz',
      'stories',
      'melhorar titulo',
      'calculadora de lucro',
      'simular compra',
      'ver como cliente',
      'duplicar produto',
      'link da bio',
      'loja pessoal',
      'placas',
      'anotacoes',
      'certificado qr',
    ],
    intentPatterns: [
      /ofertas? rel[aâ]mpago|flash deals|favoritos|lista de desejos|comparar produtos|comparador/i,
      /cartaz|stories|status.*whatsapp|duplicar produto|melhorar t[ií]tulo|calculadora de lucro/i,
      /bolinha.*ajuda|interroga[cç][aã]o|ctrl\+k|modo escuro|tema claro|economia de dados/i,
      /link da bio|loja pessoal|placas? hot-?m|anota[cç][oõ]es.*aula|simular compra|ver como cliente/i,
    ],
    summary: 'Guia completo dos novos recursos de produtividade, conversão e experiência de compra estilo Amazon/AliExpress na HOT-M.',
    answer: `A HOT-M foi actualizada com um pacote completo de experiência de utilizador para Angola & CPLP:

1. **🔥 Hotplace estilo Amazon / AliExpress (\`/marketplace\`):**
   - **Vista \`☰ Detalhes\` em 3 colunas** com **Buy Box**, **Modal Ficha de Produto** (4 abas), **⚡ Ofertas Relâmpago do Dia** com cronómetro até à meia-noite, **❤️ Lista de Desejos (\`♡ Guardar\`)** e **⚖️ Comparador Lado a Lado** (até 3 produtos).
2. **📦 Meus Produtos & Edição (\`/dashboard/products\`):**
   - Botão exclusivo **\`🚀 Publicar\`**, **Pesquisa & Filtros**, **\`📋 Duplicar\`** em 1 clique e **\`📲 Partilhar\`** (WhatsApp, QR Code e **\`🎨 Baixar Cartaz Stories\`** em PNG).
   - Em **✏️ Editar Produto**: **\`✨ Melhorar Título & Descrição com IA\`**, **Checklist "Pronto para Publicar" + Score (0–100%)**, **Calculadora de Lucro Líquido (AOA)**, **\`👁️ Ver Como Cliente\`** e **\`🧪 Testar Compra (Simular)\`**.
3. **🏆 Crescimento, LMS & Controlos Rápidos:**
   - **🏪 Loja Pessoal / Link da Bio (\`/creator/[id]\`)** e **🏆 Placas de Facturação HOT-M** (100k, 500k, 1M, 5M Kz) no Painel Geral (\`/dashboard\`).
   - **🎓 Biblioteca (\`/library\`):** **Anotações Privadas por Aula** exportáveis em \`.txt\` e **Certificado PDF com QR Code** verificável.
   - **Barra Superior:** **\`🔍 Ctrl+K\`**, **\`? Ajuda ON/OFF\`** (bolinhas de explicação nos botões), **\`☀️/🌙\` Tema** e **\`📶 Eco\`** (Modo Economia de Dados 3G/4G).`,
    actionLinks: [
      { label: '🔥 Abrir Hotplace', href: '/marketplace' },
      { label: '📦 Meus Produtos', href: '/dashboard/products' },
      { label: '🚀 Painel & Placas', href: '/dashboard' },
      { label: '🎓 Minha Biblioteca', href: '/library' },
    ],
    suggestedFollowUps: [
      'Como gerar o Cartaz PNG para WhatsApp Status e Stories?',
      'Como comparar produtos e usar Favoritos no Hotplace?',
      'Como anunciar a minha marca na HOT-M (HOT-M Ads)?',
    ],
  },

  // 22. MOTOR NATIVO DE LICENÇAS SAAS (HOTM-XXXX-XXXX-XXXX)
  {
    id: 'saas-native-licenses-engine',
    category: 'PRODUCTS',
    title: 'Como funciona o Motor Nativo de Licenças SaaS (HOTM-XXXX-XXXX-XXXX)',
    keywords: [
      'licenca',
      'licencas',
      'licença',
      'licenças',
      'saas',
      'chave',
      'hotm-xxxx',
      'libertar dominios',
      'verify',
      'ativacao',
      'white-label',
    ],
    intentPatterns: [
      /licen[cç]as?\s*(saas|software|de uso)?/i,
      /chave de licen[cç]a/i,
      /como publicar um saas/i,
      /libertar dom[ií]nios/i,
      /validar licen[cç]a/i,
    ],
    summary: 'Geração e revogação automáticas de chaves HOTM-XXXX-XXXX-XXXX, gestão de domínios e API pública de validação.',
    answer: `A HOT-M inclui um **Motor Nativo de Licenças SaaS** pronto a usar sem precisar de servidor externo:

1. **Emissão Automática na Compra:**
   - Sempre que alguém compra um produto do tipo **SaaS, Site/App, Agente IA ou Assinatura**, a HOT-M gera automaticamente uma chave única **\`HOTM-XXXX-XXXX-XXXX\`**.
   - A chave aparece imediatamente na **Biblioteca do Comprador** (\`/library\`) com botão **📋 Copiar** e botão **🚀 Abrir SaaS / Acesso**.
   - Em caso de reembolso aprovado, a chave é **revogada automaticamente**.

2. **Gestão em Os Meus Produtos → 🔑 Licenças:**
   - Abra \`/dashboard/products\` e clique em **🔑 Licenças** no cartão do seu produto.
   - Pode emitir **chaves manuais** (VIP, White-Label, demonstração, validade em dias ou vitalícia), **suspender/reactivar/revogar** e usar **🔄 Libertar Domínios** em 1 clique quando um cliente mudar de domínio ou dispositivo.

3. **Validação em Tempo Real no teu SaaS (API Pública CORS):**
   - O painel **🔑 Licenças** já fornece o snippet pronto a copiar apontando para \`POST /api/v1/licenses/verify\` (que se adapta automaticamente ao domínio actual da HOT-M).`,
    actionLinks: [
      { label: '🔑 Gerir Licenças em Meus Produtos', href: '/dashboard/products' },
      { label: '➕ Publicar Novo SaaS', href: '/dashboard/products/new' },
      { label: '🎓 Ver Chaves na Biblioteca', href: '/library' },
    ],
    suggestedFollowUps: [
      'Como funciona a Central de Automações (12 Motores)?',
      'Como cadastrar e publicar um produto no Hotplace?',
      'Como configurar Webhooks no meu SaaS?',
    ],
  },

  // 23. CENTRAL DE AUTOMAÇÕES HOT-M (12 MOTORES)
  {
    id: 'automations-hub-12-engines',
    category: 'CONVERSION',
    title: 'Central de Automações HOT-M — Os 12 Motores em Piloto Automático',
    keywords: [
      'automacoes',
      'automações',
      'automatizar',
      'central de automacoes',
      'piloto automatico',
      'flash deals',
      'kit de lancamento',
      'telegram',
      'resumo semanal',
      'niveis afiliados',
      'cron',
    ],
    intentPatterns: [
      /automa[cç][oõ]es/i,
      /automatizar/i,
      /central de automa/i,
      /piloto autom[aá]tico/i,
      /kit de lan[cç]amento/i,
      /alerta.*telegram/i,
      /flash deals? agendad/i,
    ],
    summary: 'Controle os 12 motores automáticos de vendas, SaaS, IA, afiliados, cursos e publicidade num único painel.',
    answer: `A **⚡ Central de Automações HOT-M** (\`/dashboard/automations\`) reúne **12 motores automáticos** que trabalham por si:

- **#1 Recuperação de Carrinho & Multicaixa** (notifica pedidos >30 min com cupão configurável)
- **#2 Sequência Pós-Venda** (Dia 3 pedido de avaliação 5⭐ + Dia 7 Upsell automático)
- **#3 Alertas de Licenças SaaS a Expirar** (aviso 7 dias antes + marcação \`EXPIRED\`)
- **#4 Kit de Lançamento IA** (gera textos prontos para WhatsApp Status, Instagram, Facebook e Afiliados em 1 clique)
- **#5 Resumo Semanal Executivo** (receita 7d em Kz, licenças activas e 3 acções recomendadas)
- **#6 Triagem Automática de Suporte Nível 1** (responde tickets de acesso e chaves com dados reais)
- **#7 Alerta Instantâneo de Venda («Plim»)** (in-app + Bot Telegram em tempo real a cada venda)
- **#8 Promoções Relâmpago Agendadas (Flash Deals)** (activa e desactiva cupões automaticamente)
- **#9 Comissões Progressivas de Afiliados** (Bronze → Prata → Ouro)
- **#10 Incentivo 50% & Certificado 100% LMS**
- **#11 Radar de Qualidade & Anti-Abuso**
- **#12 Auto-Gestão HOT-M Ads** (pausa campanhas vencidas + ranking CTR)

💡 **ON vs Executar Agora:** Quando uma automação está **ON**, corre sozinha todos os dias às **09:00 de Angola** (e \`#7\` dispara na hora exacta de cada venda). O botão **▶ Executar Agora** permite disparar imediatamente sem esperar.`,
    actionLinks: [
      { label: '⚡ Abrir Central de Automações (12)', href: '/dashboard/automations' },
      { label: '📦 Ir para Meus Produtos', href: '/dashboard/products' },
      { label: '🚀 Painel Geral', href: '/dashboard' },
    ],
    suggestedFollowUps: [
      'Como funciona o Motor Nativo de Licenças SaaS?',
      'Como configurar o Bot Telegram para alertas de venda?',
      'Como agendar uma Promoção Relâmpago (Flash Deal)?',
    ],
  },

  // 24. POLÍTICAS OFICIAIS & REGRAS DA PLATAFORMA HOT-M
  {
    id: 'hotm-official-policies-2026',
    category: 'GENERAL',
    title: 'Regras e Políticas Oficiais da HOT-M (YouTube, Google Drive, IA, Afiliados, SaaS e Ads)',
    keywords: [
      'regras',
      'politicas',
      'políticas',
      'termos',
      'youtube',
      'google drive',
      'hospedagem',
      'auto-compra',
      'brand bidding',
      'retencao 7 dias',
      'avaliacoes',
      'uso justo ia',
    ],
    intentPatterns: [
      /regras da hot-?m/i,
      /pol[ií]ticas? (de|da) (hot-?m|hospedagem|youtube|drive|afiliados|ia|ads|saas)/i,
      /posso (usar|colocar|vender).*(youtube|google drive|ia)/i,
      /termos de uso/i,
    ],
    summary: 'Consulte as regras oficiais de hospedagem externa, uso justo de IA, conduta de afiliados, licenças SaaS, saques, anúncios e avaliações.',
    answer: `Todas as políticas oficiais da **HOT-M** estão publicadas em \`/terms\`:

1. **YouTube & Google Drive (\`/terms#hospedagem-externa\`):** Videoaulas devem estar em modo **«Não Listado» (Unlisted)** no YouTube ou Vimeo Privado. Ficheiros até **15 MB** (50 MB PRO) podem ir para o Cofre HOT-M; acima disso use Google Drive/Dropbox em modo *«Qualquer pessoa com o link pode ver»*. Links quebrados devem ser repostos em até **24h**.
2. **Uso Justo de IA (\`/terms#uso-ia\`):** O produtor é titular do que gera com IA e responsável pela revisão; proibidos spam, deepfakes sem consentimento ou plágio.
3. **Conduta de Afiliados (\`/terms#afiliados\`):** Proibida auto-compra pelo próprio link \`/r/\`, spam e *Brand Bidding* não autorizado.
4. **SaaS & Licenças (\`/terms#saas-licencas\`):** Informar validade/dispositivos, suporte em até 48h úteis e cancelamento livre de assinaturas em \`/library\`.
5. **Taxas, Retenção 7 Dias & Saques (\`/terms#taxas-saques\`):** Retenção legal de 7 dias, KYC + IBAN \`AO06\` no nome do titular, Saque Padrão ou Express 24h (3%).
6. **HOT-M Ads & Avaliações (\`/terms#publicidade-ads\` e \`/terms#avaliacoes-ranking\`):** Apenas compradores reais avaliam; proibidos anúncios enganosos ou manipulação de temperatura.`,
    actionLinks: [
      { label: '📜 Ler Termos e Políticas Completas', href: '/terms' },
      { label: '🛡️ Política de Reembolso (7 Dias)', href: '/refund-policy' },
      { label: '🎧 Suporte & Compliance', href: '/dashboard/support' },
    ],
    suggestedFollowUps: [
      'Como funciona o Motor Nativo de Licenças SaaS?',
      'Como solicitar saque para minha conta bancária?',
      'Como anunciar a minha marca na HOT-M (HOT-M Ads)?',
    ],
  },
  {
    id: 'brand-dna-ai-images',
    category: 'AI_STUDIO',
    title: 'Brand DNA 360°, Imagens Realistas IA, Mockup 3D e Auto-Ilustrar E-book',
    keywords: [
      'brand dna',
      'identidade visual',
      'imagem realista',
      'gerar capa',
      'mockup 3d',
      'ilustrar livro',
      'ilustrar ebook',
      'criativo ia',
      'seletor cultural',
      'angola africa',
    ],
    intentPatterns: [
      /brand\s*dna/i,
      /identidade visual/i,
      /gera(r|dor)?.*(imagem|imagens|capa|mockup|criativo)/i,
      /ilustrar.*(livro|e-?book|cap[ií]tulo)/i,
      /seletor cultural/i,
    ],
    summary: 'Gere capas realistas, Mockups 3D, ilustrações para todo o e-book e um Kit Brand DNA 360° completo com 5 peças coordenadas em 1 clique.',
    answer: `A **HOT-M** possui um motor multi-nuvem nativo de geração de **Imagens Realistas IA** (OpenRouter + Google Gemini + OpenAI):

1. **👑 Kit Brand DNA 360° (10 créditos IA):** Em **Editar Produto** (\`/dashboard/products\`) ou na Etapa 8 do **Estúdio de E-books** (\`/dashboard/ai-studio\`), clique em **Gerar Identidade Visual 360°** para criar em paralelo **5 peças coordenadas**: Capa 3D Oficial (aplicada automaticamente no Hotplace), Banner Hero da Página de Vendas, Capa Vertical do E-book, Criativo Instagram (1:1) e Criativo WhatsApp/Stories (4:5).
2. **🎨 Auto-Ilustrar Livro Completo:** No **Estúdio de Capas do E-book**, 1 clique gera a capa e 1 foto realista exclusiva para cada capítulo com a mesma direção de arte.
3. **📦 Capas de Produtos & Mockup 3D (2 créditos IA):** Em **Criar/Editar Produto**, marque **Mockup 3D** e escolha o estilo (*Fotorrealista*, *Editorial Luxo*, *3D Moderno* ou *Ilustração*).
4. **🇦🇴 Seletor Cultural:** Escolha entre **Angola & África**, **CPLP (PT/BR)** ou **Global** para imagens autênticas para o seu público.`,
    actionLinks: [
      { label: '✨ Abrir Estúdio IA', href: '/dashboard/ai-studio' },
      { label: '📦 Meus Produtos (Brand DNA)', href: '/dashboard/products' },
      { label: '➕ Criar Produto com Capa IA', href: '/dashboard/products/new' },
    ],
    suggestedFollowUps: [
      'Como gerar Capas Estilo Netflix para o meu curso?',
      'Quais são os 65 Templates Oficiais prontos para vender?',
      'Como funciona o HOT-M AI Cloud Híbrido para SaaS?',
    ],
  },
  {
    id: 'netflix-course-covers',
    category: 'PRODUCTS',
    title: 'Capas Estilo Netflix IA para Cursos e Área de Membros',
    keywords: ['netflix', 'capa netflix', 'thumbnail', 'miniatura', 'curso', 'area de membros', 'lms', 'episodio'],
    intentPatterns: [
      /capas?.*netflix/i,
      /estilo netflix/i,
      /thumbnail.*(curso|aula)/i,
      /miniaturas?.*(curso|aula)/i,
    ],
    summary: 'Gere miniaturas cinematográficas 16:9 estilo Netflix para todas as aulas do seu curso em 1 clique.',
    answer: `Transforme o seu curso numa experiência cinematográfica estilo **Netflix / MasterClass**:

- **Em 1 clique para o curso todo:** Abra **Meus Produtos** (\`/dashboard/products\`) → **Gestão do Curso (LMS)**, escolha a identidade cultural (**🇦🇴 Angola & África**, **🌍 CPLP** ou **🌐 Global**) e clique em **🎬 Capas Netflix IA** no topo.
- **Aula individual:** Ao clicar em **Editar** numa aula, também pode gerar uma capa exclusiva (2 créditos IA).
- **Na Área de Membros (\`/library\`):** As capas aparecem automaticamente como **poster do vídeo**, **banner cinematográfico do episódio** e **miniaturas na grade lateral**!`,
    actionLinks: [
      { label: '📦 Gerir Cursos em Produtos', href: '/dashboard/products' },
      { label: '🎓 Ver Área de Membros', href: '/library' },
    ],
    suggestedFollowUps: [
      'Como funciona o Brand DNA 360° e Mockup 3D?',
      'Como publicar um curso no Hotplace?',
    ],
  },
  {
    id: 'official-65-templates',
    category: 'AI_STUDIO',
    title: '65 Templates Oficiais Prontos para Vender (0 Créditos)',
    keywords: ['65 templates', 'templates oficiais', 'template', 'modelos prontos', 'web design', 'desenvolvimento de software', 'inteligencia artificial'],
    intentPatterns: [
      /65 templates/i,
      /templates? oficiais/i,
      /modelos? prontos?/i,
      /templates? de (ia|software|e-?books?|web design)/i,
    ],
    summary: 'Carregue gratuitamente 65 templates profissionais prontos para personalizar e vender em 4 categorias.',
    answer: `No **Estúdio IA** (\`/dashboard/ai-studio\`) → aba **Templates & Agentes**, a HOT-M disponibiliza **65 Templates Oficiais** com carregamento instantâneo (**0 créditos IA**):

- **🤖 Inteligência Artificial (20 templates):** Master Prompt Universal, Agentes Autónomos, AI Business Assistant, Vendas, Marketing, Pesquisa e Multiagentes.
- **💻 Desenvolvimento de Software (15 templates):** Master Prompts Antigravity/Codex, SaaS Escalável, Next.js + Supabase, Autenticação, RBAC, AI Gateway e CI/CD.
- **📚 E-books (15 templates):** Negócios, Educativo, Tecnologia & IA, Receitas, Workbook Interativo, Storytelling e E-book Comercial.
- **🎨 Web Design (15 templates):** Landing Page SaaS, Loja Virtual, Plataforma de Cursos, Fintech, CRM e Design System.`,
    actionLinks: [
      { label: '✨ Abrir Estúdio IA (Templates)', href: '/dashboard/ai-studio' },
    ],
    suggestedFollowUps: [
      'Como funciona o Brand DNA 360° para criar capas?',
      'Como publicar um produto no Hotplace?',
    ],
  },
  {
    id: 'hotm-ai-cloud-hybrid',
    category: 'SAAS',
    title: 'HOT-M AI Cloud Híbrido (IA Nativa para Produtos SaaS)',
    keywords: ['ai cloud', 'ia hibrida', 'modelo hibrido', 'saas ia', 'chat api', 'eco pro', 'cache ia', 'groq gemini openrouter'],
    intentPatterns: [
      /ai\s*cloud/i,
      /ia h[ií]brid/i,
      /ia para.*(saas|produtos)/i,
      /nuvens? de ia/i,
      /failover/i,
    ],
    summary: 'Forneça IA pronta para os seus produtos SaaS usando a chave HOTM-XXXX do cliente, com 4 modos de cobrança e failover multi-nuvem.',
    answer: `Com o **HOT-M AI Cloud Híbrido**, produtores de SaaS não precisam gerir servidores nem chaves de IA complexas:

- **Endpoint pronto:** \`POST /api/v1/ai-cloud/chat\` autenticado pela própria licença \`HOTM-XXXX-XXXX-XXXX\` do comprador.
- **4 Modos de Cobrança** configuráveis em **Produtos → 🔑 Licenças SaaS**: **HYBRID** (quota mensal incluída), **PRODUCER** (produtor custeia), **BUYER** (cliente paga) e **BYOK** (cliente usa chave própria).
- **Economia Inteligente:** Roteamento \`tier: "eco"\` (padrão ~10x mais barato) vs \`tier: "pro"\` + **cache automático de 5 minutos** (custo zero em perguntas repetidas).
- **Failover Multi-Nuvem:** Groq (Principal) → Google Gemini (Backup 1) → OpenRouter (Backup 2) → OpenAI (Backup 3), monitorizado em tempo real no **Painel Admin** (\`/dashboard/admin\`).`,
    actionLinks: [
      { label: '🔑 Licenças SaaS & AI Cloud', href: '/dashboard/products' },
      { label: '🔌 API & Desenvolvedores', href: '/dashboard/developer' },
    ],
    suggestedFollowUps: [
      'Como funciona o Motor Nativo de Licenças SaaS?',
      'Como usar o Brand DNA 360° e Imagens Realistas IA?',
    ],
  },
];

/**
 * Motor de Busca Inteligente Offline / Local do HOT-M.
 * Serve como motor instantâneo e fallback automático quando o utilizador está offline.
 */
export function searchKnowledgeBase(query: string): AssistantAnswer {
  const normalized = query.toLowerCase().trim();

  if (!normalized) {
    return {
      topicId: 'welcome',
      title: 'Olá! Sou o Assistente Inteligente HOT-M ✨',
      category: 'GENERAL',
      content: `Olá! Sou o **Assistente Oficial HOT-M 2026**. Conheço todas as novidades da plataforma: **👑 Brand DNA 360° & Imagens Realistas IA** (Capas 3D, Auto-Ilustrar E-book, Seletor Cultural 🇦🇴 Angola/CPLP/Global e Criativos de Anúncios), **🎬 Capas Estilo Netflix IA** nos cursos, **📚 65 Templates Oficiais Prontos**, **☁️ HOT-M AI Cloud Híbrido** para SaaS, **🎨 Whiteboard 2.0 (258 ilustrações)**, **🔥 Hotplace**, **📦 Meus Produtos**, **🤖 12 Agentes IA** e **📣 HOT-M Ads**.

Como posso ajudar hoje? Escolha um atalho ou escreva a sua dúvida!`,
      actionLinks: [
        { label: '✨ Estúdio IA', href: '/dashboard/ai-studio' },
        { label: '📦 Meus Produtos', href: '/dashboard/products' },
        { label: '🔥 Hotplace', href: '/marketplace' },
        { label: '🤖 Agentes IA', href: '/dashboard/agents' },
      ],
      suggestedFollowUps: [
        'Como funciona o Brand DNA 360° e Imagens Realistas IA?',
        'Como gerar Capas Estilo Netflix para o meu curso?',
        'Quais são os 65 Templates Oficiais prontos para vender?',
        'Como funciona o HOT-M AI Cloud Híbrido para SaaS?',
      ],
      confidence: 1.0,
    };
  }

  // Pontuar cada tópico na base
  const scoredTopics = HOTM_KNOWLEDGE_BASE.map((topic) => {
    let score = 0;

    // 1. Verificação de Regex de intenção (peso 40)
    for (const pattern of topic.intentPatterns) {
      if (pattern.test(normalized)) {
        score += 40;
      }
    }

    // 2. Verificação de palavras-chave (peso 15 cada)
    const queryTokens = normalized.split(/\s+/).filter((w) => w.length > 2);
    for (const token of queryTokens) {
      if (topic.title.toLowerCase().includes(token)) {
        score += 25;
      }
      for (const kw of topic.keywords) {
        if (kw.includes(token) || token.includes(kw)) {
          score += 15;
        }
      }
    }

    return { topic, score };
  });

  scoredTopics.sort((a, b) => b.score - a.score);
  const bestMatch = scoredTopics[0];

  // Se encontrou boa correspondência (score >= 25)
  if (bestMatch && bestMatch.score >= 25) {
    return {
      topicId: bestMatch.topic.id,
      title: bestMatch.topic.title,
      category: bestMatch.topic.category,
      content: bestMatch.topic.answer,
      actionLinks: bestMatch.topic.actionLinks,
      suggestedFollowUps: bestMatch.topic.suggestedFollowUps || [
        'Como pagar com Multicaixa Express?',
        'Como solicitar saque para minha conta?',
      ],
      confidence: Math.min(1.0, bestMatch.score / 60),
    };
  }

  // Fallback inteligente caso a pergunta seja atípica
  return {
    topicId: 'fallback',
    title: 'Posso ajudar com os principais módulos do HOT-M',
    category: 'GENERAL',
    content: `Não encontrei uma resposta exata para "${query}", mas aqui está o que você pode fazer no HOT-M:

1. **Pagamentos:** Saiba como pagar ou receber com Multicaixa Express e Referência bancária.
2. **Produtos & Cursos:** Como cadastrar e-books, módulos de vídeo e Área de Membros.
3. **Financeiro & Saques:** Como acompanhar seu saldo em Kwanzas e transferir para contas bancárias em Angola (BFA, BAI, BIC, etc.).
4. **Vendas & Afiliados:** Configuração de comissões, links exclusivos e Order Bumps.
5. **Hotplace & PWA:** Como navegar na vitrine ou instalar o app no seu smartphone.`,
    actionLinks: [
      { label: '🔥 Acessar Catálogo Hotplace', href: '/marketplace' },
      { label: '🚀 Ir para o Painel Geral', href: '/dashboard' },
      { label: '🎧 Abrir Chamado de Suporte', href: '/dashboard/support' },
    ],
    suggestedFollowUps: [
      'Como pagar com Multicaixa Express?',
      'Como cadastrar um curso em vídeo?',
      'Como solicitar saque para minha conta bancária?',
      'O que é o Hotplace?',
    ],
    confidence: 0.3,
  };
}
