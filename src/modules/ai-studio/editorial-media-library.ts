import type { EbookChapterChart } from './ebook-visuals';

export type EditorialMediaCategory =
  | 'NEGOCIOS'
  | 'FINANCAS'
  | 'TECNOLOGIA'
  | 'MARKETING'
  | 'CULINARIA'
  | 'SAUDE'
  | 'EDUCACAO'
  | 'LUXO_MODA'
  | 'NATUREZA_AGRO'
  | 'VIAGEM_CULTURA'
  | 'CRIATIVIDADE'
  | 'ESPIRITUALIDADE';

export interface EditorialPhotoCategoryGroup {
  id: EditorialMediaCategory;
  label: string;
  emoji: string;
  photos: string[];
}

const U = (id: string) =>
  `https://images.unsplash.com/photo-${id}?w=1200&auto=format&fit=crop&q=85`;

export const EDITORIAL_PHOTO_CATEGORIES: EditorialPhotoCategoryGroup[] = [
  {
    id: 'NEGOCIOS',
    label: 'Negócios & Liderança',
    emoji: '💼',
    photos: [
      U('1499750310107-5fef28a66643'),
      U('1522071820081-009f0129c71c'),
      U('1519389950473-47ba0277781c'),
      U('1454165804606-c3d57bc86b40'),
      U('1507679799987-c73779587ccf'),
      U('1553877522-43269d4ea984'),
      U('1556761175-b413da4baf72'),
      U('1542744173-8e7e53415bb0'),
      U('1600880292203-757bb62b4baf'),
      U('1521737711867-e3b97375f902'),
      U('1573496359142-b8d87734a5a2'),
      U('1557804506-669a67965ba0'),
    ],
  },
  {
    id: 'FINANCAS',
    label: 'Finanças & Riqueza',
    emoji: '💰',
    photos: [
      U('1579621970563-ebec7560ff3e'),
      U('1554224155-6726b3ff858f'),
      U('1611974789855-9c2a0a7236a3'),
      U('1563013544-824ae1b704d3'),
      U('1460925895917-afdab827c52f'),
      U('1559526324-4b87b5e36e44'),
      U('1526304640581-d334cdbbf45e'),
      U('1590283603385-17ffb3a7f29f'),
      U('1565514020179-026b92b84bb6'),
      U('1633158829585-23ba8f7c8caf'),
      U('1518186285589-2f7649de83e0'),
      U('1553729459-efe14ef6055d'),
    ],
  },
  {
    id: 'TECNOLOGIA',
    label: 'IA & Tecnologia',
    emoji: '🤖',
    photos: [
      U('1677442136019-21780ecad995'),
      U('1555949963-ff9fe0c870eb'),
      U('1518770660439-4636190af475'),
      U('1551288049-bebda4e38f71'),
      U('1504384308090-c894fdcc538d'),
      U('1531482615713-2afd69097998'),
      U('1526374965328-7f61d4dc18c5'),
      U('1488590528505-98d2b5aba04b'),
      U('1550751827-4bd374c3f58b'),
      U('1519389950473-47ba0277781c'),
      U('1581091226825-a6a2a5aee158'),
      U('1485827404703-89b55fcc595e'),
    ],
  },
  {
    id: 'MARKETING',
    label: 'Marketing & Vendas',
    emoji: '📈',
    photos: [
      U('1552664730-d307ca884978'),
      U('1533750349088-cd871a92f312'),
      U('1556742049-0cfed4f6a45d'),
      U('1557838923-2985c318be48'),
      U('1432888498266-38ffec3eaf0a'),
      U('1563986768609-322da13575f3'),
      U('1551434678-e076c223a692'),
      U('1522202176988-66273c2fd55f'),
      U('1611162617474-5b21e879e113'),
      U('1516321318423-f06f85e504b3'),
      U('1556740758-90de374c12ad'),
      U('1556745757-8d76bdb6984b'),
    ],
  },
  {
    id: 'CULINARIA',
    label: 'Culinária & Gastronomia',
    emoji: '🍳',
    photos: [
      U('1504674900247-0877df9cc836'),
      U('1556910103-1c02745aae4d'),
      U('1546069901-ba9599a7e63c'),
      U('1555939594-58d7cb561ad1'),
      U('1414235077428-338989a2e8c0'),
      U('1495521821757-a1efb6729352'),
      U('1547592180-85f173990554'),
      U('1512621776951-a57141f2eefd'),
      U('1568901346375-23c9450c58cd'),
      U('1550547660-d9450f859349'),
      U('1476224203421-9ac39bcb3327'),
      U('1482049016688-2d3e1b311543'),
      U('1498837167922-ddd27525d352'),
      U('1565299624946-b28f40a0ae38'),
      U('1567620905732-2d1ec7ab7445'),
      U('1540189549336-e6e99c3679fe'),
    ],
  },
  {
    id: 'SAUDE',
    label: 'Saúde & Fitness',
    emoji: '🩺',
    photos: [
      U('1517836357463-d25dfeac3438'),
      U('1490645935967-10de6ba17061'),
      U('1544367567-0f2fcb009e0b'),
      U('1571019613454-1cb2f99b2d8b'),
      U('1505576399279-565b52d4ac71'),
      U('1534438327276-14e5300c3a48'),
      U('1576091160550-2173dba999ef'),
      U('1506126613408-eca07ce68773'),
      U('1518611012118-696072aa579a'),
      U('1559757148-5c350d0d3c56'),
      U('1511688878353-3a2f5be94cd7'),
      U('1540420773420-3366772f4999'),
    ],
  },
  {
    id: 'EDUCACAO',
    label: 'Educação & Carreira',
    emoji: '🎓',
    photos: [
      U('1523050854058-8df90110c9f1'),
      U('1434030216411-0b793f4b4173'),
      U('1513258496099-48168024aec0'),
      U('1456513080510-7bf3a84b82f8'),
      U('1503676260728-1c00da094a0b'),
      U('1524178232363-1fb2b075b655'),
      U('1427504494785-3a9ca7044f45'),
      U('1497633762265-9d179a990aa6'),
      U('1517486808906-6ca8b3f04846'),
      U('1523240795612-9a054b0db644'),
      U('1509062522246-3755977927d7'),
      U('1516979187457-637abb4f9353'),
    ],
  },
  {
    id: 'LUXO_MODA',
    label: 'Luxo & Arquitetura',
    emoji: '👑',
    photos: [
      U('1600585154340-be6161a56a0c'),
      U('1600607687939-ce8a6c25118c'),
      U('1512917774080-9991f1c4c750'),
      U('1441986300917-64674bd600d8'),
      U('1490481651871-ab68de25d43d'),
      U('1523275335684-37898b6baf30'),
      U('1503387762-592deb58ef4e'),
      U('1486406146926-c627a92ad1ab'),
      U('1522335789203-aabd1fc54bc9'),
      U('1560448204-e02f11c3d0e2'),
      U('1515886657613-9f3515b0c78f'),
      U('1542314831-068cd1dbfeeb'),
    ],
  },
  {
    id: 'NATUREZA_AGRO',
    label: 'Agro, Energia & Natureza',
    emoji: '🌱',
    photos: [
      U('1500382017468-9049fed747ef'),
      U('1464226184884-fa280b87c399'),
      U('1509391366360-2e959784a276'),
      U('1473341304170-971dccb5ac1e'),
      U('1441974231531-c6227db76b6e'),
      U('1470071459604-3b5ec3a7fe05'),
      U('1501854140801-50d01698950b'),
      U('1530836369250-ef72a3f5cda8'),
      U('1523348837708-15d4a09cfac2'),
      U('1466692476868-aef1dfb1e735'),
      U('1497435334941-8c899ee9e8e9'),
      U('1472214103451-9374bd1c798e'),
    ],
  },
  {
    id: 'VIAGEM_CULTURA',
    label: 'Viagens & Cidades',
    emoji: '🌍',
    photos: [
      U('1488646953014-85cb44e25828'),
      U('1469854523086-cc02fe5d8800'),
      U('1476514525535-07fb3b4ae5f1'),
      U('1507525428034-b723cf961d3e'),
      U('1449824913935-59a10b8d2000'),
      U('1477959858617-67f85cf4f1df'),
      U('1516026672322-bc52d61a55d5'),
      U('1523805009345-7448845a9e53'),
      U('1502602898657-3e91760cbb34'),
      U('1513635269975-59663e0ac1ad'),
      U('1436491865332-7a61a109cc05'),
      U('1500530855697-b586d89ba3ee'),
    ],
  },
  {
    id: 'CRIATIVIDADE',
    label: 'Design, Arte & Estúdio',
    emoji: '🎨',
    photos: [
      U('1513364776144-60967b0f800f'),
      U('1561070791-2526d30994b5'),
      U('1558655146-9f40138edfeb'),
      U('1542744094-3a31f272c490'),
      U('1492691527719-9d1e07e534b4'),
      U('1511671782779-c97d3d27a1d4'),
      U('1508700115892-45ecd05ae2ad'),
      U('1524995997946-a1c2e315a42f'),
      U('1455390582262-044cdead277a'),
      U('1516035069371-29a1b244cc32'),
      U('1522542550221-31fd19575a2d'),
      U('1507238691740-187a5b1d37b8'),
    ],
  },
  {
    id: 'ESPIRITUALIDADE',
    label: 'Mente, Fé & Propósito',
    emoji: '🕊️',
    photos: [
      U('1507525428034-b723cf961d3e'),
      U('1499209974431-9dddcece7f88'),
      U('1508672019048-805c876b67e2'),
      U('1470252649378-9c29740c9fa8'),
      U('1490730141103-6cac27aaab94'),
      U('1504052434569-70ad5836ab65'),
      U('1519834785169-98be25ec3f84'),
      U('1493612276216-ee3925520721'),
      U('1518241353330-0f7941c2d9b5'),
      U('1469474968028-56623f02e42e'),
      U('1506744038136-46273834b3fb'),
      U('1447752875215-b2761acb3c5d'),
    ],
  },
];

export const ALL_EDITORIAL_PHOTOS: string[] = Array.from(
  new Set(EDITORIAL_PHOTO_CATEGORIES.flatMap((c) => c.photos))
);

export interface EditorialChartPreset {
  id: string;
  category: string;
  emoji: string;
  label: string;
  chart: EbookChapterChart;
}

export const EDITORIAL_CHART_PRESETS: EditorialChartPreset[] = [
  // FINANÇAS
  {
    id: 'fin_50_30_20',
    category: 'Finanças',
    emoji: '💰',
    label: 'Regra 50/30/20 (Orçamento)',
    chart: {
      title: 'Distribuição Financeira Inteligente (Regra 50/30/20)',
      subtitle: 'Alocação recomendada do rendimento mensal (%)',
      type: 'donut',
      unit: '%',
      data: [
        { label: 'Necessidades', value: 50 },
        { label: 'Estilo de Vida', value: 30 },
        { label: 'Investimentos', value: 20 },
      ],
    },
  },
  {
    id: 'fin_juros_compostos',
    category: 'Finanças',
    emoji: '📈',
    label: 'Crescimento Patrimonial (12m)',
    chart: {
      title: 'Evolução Patrimonial com Aportes Mensais',
      subtitle: 'Crescimento composto em Kwanzas (Índice Base 100)',
      type: 'line',
      unit: ' pts',
      data: [
        { label: 'Mês 1', value: 100 },
        { label: 'Mês 3', value: 132 },
        { label: 'Mês 6', value: 178 },
        { label: 'Mês 9', value: 235 },
        { label: 'Mês 12', value: 310 },
      ],
    },
  },
  {
    id: 'fin_bodiva_carteira',
    category: 'Finanças',
    emoji: '🏦',
    label: 'Carteira BODIVA & Diversificação',
    chart: {
      title: 'Alocação de Carteira Conservadora em Angola',
      subtitle: 'Distribuição sugerida por classe de ativo (%)',
      type: 'donut',
      unit: '%',
      data: [
        { label: 'Obrigações Tesouro', value: 45 },
        { label: 'Reserva Liquidez', value: 25 },
        { label: 'Negócio Digital', value: 20 },
        { label: 'Moeda Forte', value: 10 },
      ],
    },
  },
  {
    id: 'fin_margem_digital',
    category: 'Finanças',
    emoji: '💎',
    label: 'Margem: Digital vs Físico',
    chart: {
      title: 'Comparativo de Margem Líquida por Modelo (%)',
      subtitle: 'Lucro retido após custos operacionais médios',
      type: 'bar',
      unit: '%',
      data: [
        { label: 'Infoproduto / E-book', value: 86 },
        { label: 'Curso Online LMS', value: 82 },
        { label: 'Software SaaS', value: 78 },
        { label: 'Comércio Físico', value: 24 },
      ],
    },
  },

  // MARKETING & VENDAS
  {
    id: 'mkt_funil',
    category: 'Marketing',
    emoji: '🎯',
    label: 'Funil de Conversão Digital',
    chart: {
      title: 'Taxa de Conversão por Etapa do Funil (%)',
      subtitle: 'Benchmark de campanhas de alta performance',
      type: 'bar',
      unit: '%',
      data: [
        { label: 'Visitantes', value: 100 },
        { label: 'Leads WhatsApp', value: 34 },
        { label: 'Checkout', value: 16 },
        { label: 'Vendas Pagas', value: 9 },
      ],
    },
  },
  {
    id: 'mkt_canais',
    category: 'Marketing',
    emoji: '📣',
    label: 'Origem de Vendas por Canal',
    chart: {
      title: 'Participação de Vendas por Canal de Tráfego (%)',
      subtitle: 'Mix equilibrado de aquisição orgânica e paga',
      type: 'donut',
      unit: '%',
      data: [
        { label: 'WhatsApp & Status', value: 38 },
        { label: 'Instagram / Reels', value: 28 },
        { label: 'Afiliados & Hotplace', value: 22 },
        { label: 'Anúncios Pagos', value: 12 },
      ],
    },
  },
  {
    id: 'mkt_order_bump',
    category: 'Marketing',
    emoji: '⚡',
    label: 'Impacto do Order Bump no Ticket',
    chart: {
      title: 'Evolução do Ticket Médio com Funil Completo (Kz)',
      subtitle: 'Comparativo de receita média por comprador',
      type: 'bar',
      unit: ' Kz',
      data: [
        { label: 'Produto Único', value: 10000 },
        { label: '+ Order Bump', value: 13500 },
        { label: '+ Upsell 1-Clique', value: 18500 },
        { label: '+ Recorrência', value: 26000 },
      ],
    },
  },
  {
    id: 'mkt_faturacao_trim',
    category: 'Marketing',
    emoji: '🚀',
    label: 'Escala de Faturação Trimestral',
    chart: {
      title: 'Crescimento de Receita Trimestral (Índice Base 100)',
      subtitle: 'Efeito composto de afiliados + recuperação de vendas',
      type: 'line',
      unit: ' pts',
      data: [
        { label: 'Trim 1', value: 100 },
        { label: 'Trim 2', value: 155 },
        { label: 'Trim 3', value: 240 },
        { label: 'Trim 4', value: 365 },
      ],
    },
  },

  // IA & TECNOLOGIA
  {
    id: 'ia_produtividade',
    category: 'IA & Tech',
    emoji: '🤖',
    label: 'Ganho de Produtividade com IA',
    chart: {
      title: 'Redução de Tempo Operacional com IA (%)',
      subtitle: 'Economia média medida por tarefa digital',
      type: 'bar',
      unit: '%',
      data: [
        { label: 'Escrita & E-books', value: 78 },
        { label: 'Design & Capas', value: 85 },
        { label: 'Atendimento 24h', value: 72 },
        { label: 'Relatórios & Dados', value: 91 },
      ],
    },
  },
  {
    id: 'ia_roi_6m',
    category: 'IA & Tech',
    emoji: '⚡',
    label: 'Curva de Adoção & ROI de IA',
    chart: {
      title: 'Curva de Eficiência Acumulada em 6 Meses (%)',
      subtitle: 'Impacto após automatizar produção e vendas',
      type: 'line',
      unit: '%',
      data: [
        { label: 'Mês 1', value: 22 },
        { label: 'Mês 2', value: 41 },
        { label: 'Mês 3', value: 63 },
        { label: 'Mês 4', value: 81 },
        { label: 'Mês 6', value: 95 },
      ],
    },
  },
  {
    id: 'ia_horas_semana',
    category: 'IA & Tech',
    emoji: '⏱️',
    label: 'Horas Poupadas por Semana',
    chart: {
      title: 'Horas Semanais Libertadas pela Automação (h)',
      subtitle: 'Tempo recuperado para estratégia e novos produtos',
      type: 'bar',
      unit: 'h',
      data: [
        { label: 'Criação Conteúdo', value: 8 },
        { label: 'Design & Criativos', value: 6 },
        { label: 'Suporte & FAQ', value: 5 },
        { label: 'Pagamentos & Entrega', value: 7 },
      ],
    },
  },

  // SAAS & NEGÓCIOS
  {
    id: 'saas_mrr',
    category: 'SaaS & Negócios',
    emoji: '🔑',
    label: 'Crescimento de MRR (Assinaturas)',
    chart: {
      title: 'Receita Mensal Recorrente — MRR (Mil Kz)',
      subtitle: 'Projeção de 20 a 120 assinantes ativos',
      type: 'line',
      unit: 'k Kz',
      data: [
        { label: 'Mês 1', value: 200 },
        { label: 'Mês 3', value: 450 },
        { label: 'Mês 6', value: 820 },
        { label: 'Mês 9', value: 1150 },
        { label: 'Mês 12', value: 1500 },
      ],
    },
  },
  {
    id: 'saas_retencao',
    category: 'SaaS & Negócios',
    emoji: '🛡️',
    label: 'Retenção de Clientes (LTV)',
    chart: {
      title: 'Distribuição de Receita: Novos vs Recorrentes (%)',
      subtitle: 'Base saudável de negócios digitais escaláveis',
      type: 'donut',
      unit: '%',
      data: [
        { label: 'Renovações & Upsells', value: 62 },
        { label: 'Novos Clientes', value: 28 },
        { label: 'Indicações', value: 10 },
      ],
    },
  },
  {
    id: 'biz_tempo_lider',
    category: 'SaaS & Negócios',
    emoji: '👑',
    label: 'Alocação de Tempo do Fundador',
    chart: {
      title: 'Agenda Ideal do Empreendedor Digital (%)',
      subtitle: 'Foco em atividades de alta alavancagem',
      type: 'donut',
      unit: '%',
      data: [
        { label: 'Produto & Oferta', value: 35 },
        { label: 'Marketing & Vendas', value: 40 },
        { label: 'Comunidade & Suporte', value: 15 },
        { label: 'Gestão Financeira', value: 10 },
      ],
    },
  },

  // EDUCAÇÃO & CARREIRA
  {
    id: 'edu_retencao',
    category: 'Educação',
    emoji: '🎓',
    label: 'Pirâmide de Retenção de Estudo',
    chart: {
      title: 'Retenção de Conhecimento por Método (%)',
      subtitle: 'Porque exercícios práticos superam leitura passiva',
      type: 'bar',
      unit: '%',
      data: [
        { label: 'Leitura Passiva', value: 20 },
        { label: 'Vídeo + Notas', value: 50 },
        { label: 'Prática Guiada', value: 75 },
        { label: 'Aplicar & Ensinar', value: 90 },
      ],
    },
  },
  {
    id: 'edu_aprovacao',
    category: 'Educação',
    emoji: '🏆',
    label: 'Critérios de Aprovação & Bolsas',
    chart: {
      title: 'Peso dos Critérios em Seleções & Bolsas (%)',
      subtitle: 'Onde concentrar o preparo do candidato',
      type: 'donut',
      unit: '%',
      data: [
        { label: 'Domínio Técnico', value: 35 },
        { label: 'Carta & Projeto', value: 30 },
        { label: 'Portfólio Prático', value: 20 },
        { label: 'Entrevista', value: 15 },
      ],
    },
  },
  {
    id: 'edu_fluencia',
    category: 'Educação',
    emoji: '🗣️',
    label: 'Evolução de Fluência em 6 Meses',
    chart: {
      title: 'Progresso de Competência com Prática Diária (%)',
      subtitle: 'Evolução com 30 minutos estruturados por dia',
      type: 'line',
      unit: '%',
      data: [
        { label: 'Mês 1', value: 15 },
        { label: 'Mês 2', value: 32 },
        { label: 'Mês 4', value: 64 },
        { label: 'Mês 6', value: 88 },
      ],
    },
  },

  // SAÚDE & FITNESS
  {
    id: 'sau_pilares',
    category: 'Saúde',
    emoji: '🩺',
    label: '4 Pilares da Saúde Sustentável',
    chart: {
      title: 'Peso de Cada Hábito no Resultado Físico (%)',
      subtitle: 'Equilíbrio prático para transformação real',
      type: 'donut',
      unit: '%',
      data: [
        { label: 'Alimentação', value: 45 },
        { label: 'Treino Consistente', value: 30 },
        { label: 'Sono & Recuperação', value: 15 },
        { label: 'Hidratação & Mente', value: 10 },
      ],
    },
  },
  {
    id: 'sau_energia_8s',
    category: 'Saúde',
    emoji: '⚡',
    label: 'Evolução de Energia (8 Semanas)',
    chart: {
      title: 'Nível Médio de Energia & Disposição (0–100)',
      subtitle: 'Progresso relatado após adotar rotina saudável',
      type: 'line',
      unit: ' pts',
      data: [
        { label: 'Sem 1', value: 42 },
        { label: 'Sem 2', value: 56 },
        { label: 'Sem 4', value: 72 },
        { label: 'Sem 6', value: 85 },
        { label: 'Sem 8', value: 94 },
      ],
    },
  },
  {
    id: 'sau_macros',
    category: 'Saúde',
    emoji: '🥗',
    label: 'Distribuição de Macronutrientes',
    chart: {
      title: 'Equilíbrio de Macronutrientes no Prato (%)',
      subtitle: 'Referência balanceada para energia e saciedade',
      type: 'donut',
      unit: '%',
      data: [
        { label: 'Carboidratos Limpos', value: 40 },
        { label: 'Proteínas Magras', value: 35 },
        { label: 'Gorduras Boas', value: 25 },
      ],
    },
  },

  // CULINÁRIA & GASTRONOMIA
  {
    id: 'cul_tempo',
    category: 'Culinária',
    emoji: '🍳',
    label: 'Tempo de Preparo por Categoria',
    chart: {
      title: 'Tempo Médio de Preparação na Cozinha (min)',
      subtitle: 'Planeamento prático de cardápio semanal',
      type: 'bar',
      unit: ' min',
      data: [
        { label: 'Entradas', value: 15 },
        { label: 'Pratos Rápidos', value: 30 },
        { label: 'Tradicionais', value: 65 },
        { label: 'Assados & Festas', value: 95 },
      ],
    },
  },
  {
    id: 'cul_sabor',
    category: 'Culinária',
    emoji: '🌶️',
    label: 'Equilíbrio Profissional de Cozinha',
    chart: {
      title: 'Fatores de Excelência num Prato Memorável (%)',
      subtitle: 'Onde o chef concentra a atenção',
      type: 'donut',
      unit: '%',
      data: [
        { label: 'Ponto & Cocção', value: 40 },
        { label: 'Temperos & Base', value: 30 },
        { label: 'Ingredientes Frescos', value: 20 },
        { label: 'Empratamento', value: 10 },
      ],
    },
  },
  {
    id: 'cul_lucro',
    category: 'Culinária',
    emoji: '💵',
    label: 'Custo vs Lucro em Gastronomia',
    chart: {
      title: 'Estrutura de Preço na Venda de Marmitas & Doces (%)',
      subtitle: 'Base saudável para negócios de alimentação',
      type: 'donut',
      unit: '%',
      data: [
        { label: 'Ingredientes (CMV)', value: 35 },
        { label: 'Embalagem & Gás', value: 15 },
        { label: 'Lucro Líquido', value: 50 },
      ],
    },
  },
  {
    id: 'geral_okr',
    category: 'SaaS & Negócios',
    emoji: '📊',
    label: 'Progresso de Metas (30 Dias)',
    chart: {
      title: 'Execução do Plano de 30 Dias por Semana (%)',
      subtitle: 'Marcos concluídos da ideia à escala',
      type: 'bar',
      unit: '%',
      data: [
        { label: 'Sem 1: Produto', value: 25 },
        { label: 'Sem 2: Lançamento', value: 55 },
        { label: 'Sem 3: Afiliados', value: 80 },
        { label: 'Sem 4: Escala', value: 100 },
      ],
    },
  },
];

export const EDITORIAL_CHART_CATEGORIES: string[] = Array.from(
  new Set(EDITORIAL_CHART_PRESETS.map((p) => p.category))
);
