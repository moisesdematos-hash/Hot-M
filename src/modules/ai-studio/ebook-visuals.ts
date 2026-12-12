export interface EbookChartDatum {
  label: string;
  value: number;
  color?: string;
}

export interface EbookChapterChart {
  title: string;
  subtitle?: string;
  type: 'bar' | 'line' | 'donut';
  unit?: string;
  data: EbookChartDatum[];
}

export interface EbookVisualChapter {
  number: number;
  title: string;
  focus?: string;
  content: string;
  keyTakeaways: string[];
  wordCount?: number;
  reviewedByEditor?: boolean;
  imageUrl?: string;
  imageCaption?: string;
  imageKeywords?: string;
  chart?: EbookChapterChart | null;
}

export interface EbookVisualBook {
  title: string;
  subtitle: string;
  authorName?: string;
  coverTheme?: 'ORANGE' | 'INDIGO' | 'EMERALD' | 'SLATE';
  coverImageUrl?: string;
  introduction: string;
  chapters: EbookVisualChapter[];
  quiz: Array<{
    question: string;
    options: string[];
    correctIndex: number;
  }>;
  glossary: Array<{
    term: string;
    definition: string;
  }>;
}

interface PhotoPool {
  keywords: string[];
  photos: string[];
  defaultChart: (topic: string, chapterNumber: number) => EbookChapterChart;
}

const CHART_PALETTE = ['#ea580c', '#4f46e5', '#059669', '#d97706', '#0284c7', '#7c3aed'];

/**
 * Curated high-resolution editorial photography pools (reliable Unsplash CDN URLs)
 * matched by semantic domain keywords so every e-book and chapter receives realistic,
 * subject-relevant photography.
 */
const PHOTO_POOLS: PhotoPool[] = [
  {
    keywords: [
      'receita', 'culinária', 'gastronomia', 'cozinha', 'prato', 'comida', 'refeição',
      'angola', 'portugal', 'rússia', 'russia', 'china', 'brasil', 'cabo verde', 'usa',
      'áfrica do sul', 'moçambique', 'inglaterra', 'muamba', 'bacalhau', 'feijoada', 'cachupa', 'chef',
    ],
    photos: [
      'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1556910103-1c02745aae4d?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1495521821757-a1efb6729352?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1547592180-85f173990554?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=1200&auto=format&fit=crop&q=85',
    ],
    defaultChart: (topic, chapterNumber) =>
      chapterNumber % 2 === 1
        ? {
            title: `Equilíbrio de Preparo e Sabor — ${topic.slice(0, 42)}`,
            subtitle: 'Distribuição média de tempo e foco na cozinha profissional (%)',
            type: 'donut',
            unit: '%',
            data: [
              { label: 'Mise en place & Temperos', value: 30 },
              { label: 'Cocção & Ponto Exato', value: 40 },
              { label: 'Seleção de Ingredientes', value: 20 },
              { label: 'Empratamento Final', value: 10 },
            ],
          }
        : {
            title: 'Tempo Médio de Preparação por Categoria (min)',
            subtitle: 'Comparativo prático para planeamento de refeições',
            type: 'bar',
            unit: ' min',
            data: [
              { label: 'Entradas & Petiscos', value: 20 },
              { label: 'Pratos Rápidos', value: 35 },
              { label: 'Pratos Tradicionais', value: 65 },
              { label: 'Assados & Festas', value: 90 },
            ],
          },
  },
  {
    keywords: [
      'finança', 'financas', 'investimento', 'kwanza', 'dinheiro', 'banco', 'multicaixa',
      'poupança', 'riqueza', 'imposto', 'contabilidade', 'fraude', 'anti-fraude', 'economia', 'bolsa',
    ],
    photos: [
      'https://images.unsplash.com/photo-1579621970563-ebec7560ff3e?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1554224155-6726b3ff858f?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1563013544-824ae1b704d3?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1559526324-4b87b5e36e44?w=1200&auto=format&fit=crop&q=85',
    ],
    defaultChart: (_topic, chapterNumber) =>
      chapterNumber % 2 === 1
        ? {
            title: 'Distribuição Financeira Recomendada (Regra 50/30/20)',
            subtitle: 'Alocação saudável de rendimento mensal (%)',
            type: 'donut',
            unit: '%',
            data: [
              { label: 'Custos Essenciais', value: 50 },
              { label: 'Estilo de Vida', value: 30 },
              { label: 'Reserva & Investimento', value: 20 },
            ],
          }
        : {
            title: 'Evolução Patrimonial com Aportes Mensais Disciplinados',
            subtitle: 'Projeção ilustrativa de crescimento composto (Índice Base 100)',
            type: 'line',
            unit: ' pts',
            data: [
              { label: 'Mês 1', value: 100 },
              { label: 'Mês 3', value: 128 },
              { label: 'Mês 6', value: 165 },
              { label: 'Mês 9', value: 212 },
              { label: 'Mês 12', value: 275 },
            ],
          },
  },
  {
    keywords: [
      'ia', 'inteligência artificial', 'prompt', 'chatgpt', 'automação', 'saas', 'software',
      'programação', 'tecnologia', 'dados', 'python', 'app', 'digital', 'código', 'segurança',
    ],
    photos: [
      'https://images.unsplash.com/photo-1677442136019-21780ecad995?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1555949963-ff9fe0c870eb?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1518770660439-4636190af475?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1504384308090-c894fdcc538d?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1531482615713-2afd69097998?w=1200&auto=format&fit=crop&q=85',
    ],
    defaultChart: (_topic, chapterNumber) =>
      chapterNumber % 2 === 1
        ? {
            title: 'Ganho de Produtividade com Automação & IA (%)',
            subtitle: 'Redução média de tempo operacional por processo',
            type: 'bar',
            unit: '%',
            data: [
              { label: 'Atendimento', value: 68 },
              { label: 'Criação de Conteúdo', value: 75 },
              { label: 'Análise de Dados', value: 82 },
              { label: 'Relatórios', value: 90 },
            ],
          }
        : {
            title: 'Curva de Adoção e Retorno (ROI) em 6 Meses',
            subtitle: 'Eficiência acumulada após implementação estruturada',
            type: 'line',
            unit: '%',
            data: [
              { label: 'Mês 1', value: 18 },
              { label: 'Mês 2', value: 35 },
              { label: 'Mês 3', value: 58 },
              { label: 'Mês 4', value: 76 },
              { label: 'Mês 6', value: 94 },
            ],
          },
  },
  {
    keywords: [
      'tráfego', 'vendas', 'marketing', 'whatsapp', 'anúncio', 'anuncios', 'funil', 'copy',
      'afiliado', 'negócio', 'negocios', 'empreendedor', 'empresa', 'cliente', 'loja', 'e-commerce', 'importação',
    ],
    photos: [
      'https://images.unsplash.com/photo-1552664730-d307ca884978?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1533750349088-cd871a92f312?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1542744173-8e7e53415bb0?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1556761175-b413da4baf72?w=1200&auto=format&fit=crop&q=85',
    ],
    defaultChart: (_topic, chapterNumber) =>
      chapterNumber % 2 === 1
        ? {
            title: 'Taxa de Conversão por Etapa do Funil Comercial (%)',
            subtitle: 'Benchmark de performance em campanhas digitais',
            type: 'bar',
            unit: '%',
            data: [
              { label: 'Visitantes', value: 100 },
              { label: 'Leads Qualificados', value: 32 },
              { label: 'Checkout Iniciado', value: 14 },
              { label: 'Vendas Pagas', value: 8 },
            ],
          }
        : {
            title: 'Crescimento de Faturação com Otimização Contínua',
            subtitle: 'Evolução de receita trimestral (Índice Base 100)',
            type: 'line',
            unit: ' pts',
            data: [
              { label: 'Trim 1', value: 100 },
              { label: 'Trim 2', value: 145 },
              { label: 'Trim 3', value: 210 },
              { label: 'Trim 4', value: 305 },
            ],
          },
  },
  {
    keywords: [
      'saúde', 'saude', 'fitness', 'treino', 'emagrec', 'nutrição', 'dieta', 'bem-estar',
      'mente', 'ansiedade', 'sono', 'médic', 'exercício', 'corpo',
    ],
    photos: [
      'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1490645935967-10de6ba17061?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1505576399279-565b52d4ac71?w=1200&auto=format&fit=crop&q=85',
    ],
    defaultChart: (_topic, chapterNumber) =>
      chapterNumber % 2 === 1
        ? {
            title: 'Pilares de Resultados Sustentáveis em Saúde (%)',
            subtitle: 'Peso relativo de cada hábito no resultado final',
            type: 'donut',
            unit: '%',
            data: [
              { label: 'Alimentação Equilibrada', value: 45 },
              { label: 'Treino Consistente', value: 30 },
              { label: 'Sono & Recuperação', value: 15 },
              { label: 'Hidratação & Gestão de Stress', value: 10 },
            ],
          }
        : {
            title: 'Evolução de Energia & Disposição em 8 Semanas',
            subtitle: 'Pontuação média de bem-estar relatada (0 a 100)',
            type: 'line',
            unit: ' pts',
            data: [
              { label: 'Sem 1', value: 42 },
              { label: 'Sem 2', value: 55 },
              { label: 'Sem 4', value: 71 },
              { label: 'Sem 6', value: 84 },
              { label: 'Sem 8', value: 93 },
            ],
          },
  },
  {
    keywords: [
      'bolsa', 'estudo', 'universidade', 'inglês', 'idioma', 'carreira', 'currículo',
      'entrevista', 'educação', 'curso', 'professor', 'concurso', 'livro', 'leitura',
    ],
    photos: [
      'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1513258496099-48168024aec0?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1522202176988-66273c2fd55f?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1456513080510-7bf3a84b82f8?w=1200&auto=format&fit=crop&q=85',
    ],
    defaultChart: (_topic, chapterNumber) =>
      chapterNumber % 2 === 1
        ? {
            title: 'Critérios de Aprovação e Destaque Académico (%)',
            subtitle: 'Distribuição média de peso nas avaliações',
            type: 'bar',
            unit: '%',
            data: [
              { label: 'Domínio Técnico', value: 35 },
              { label: 'Carta / Projeto', value: 30 },
              { label: 'Prática & Portfólio', value: 20 },
              { label: 'Entrevista', value: 15 },
            ],
          }
        : {
            title: 'Curva de Retenção de Conhecimento com Prática Ativa',
            subtitle: 'Retenção comparativa por método de estudo (%)',
            type: 'bar',
            unit: '%',
            data: [
              { label: 'Leitura Passiva', value: 20 },
              { label: 'Resumos Visuais', value: 50 },
              { label: 'Exercícios Práticos', value: 75 },
              { label: 'Ensinar / Aplicar', value: 90 },
            ],
          },
  },
];

const FALLBACK_PHOTOS = [
  'https://images.unsplash.com/photo-1499750310107-5fef28a66643?w=1200&auto=format&fit=crop&q=85',
  'https://images.unsplash.com/photo-1522071820081-009f0129c71c?w=1200&auto=format&fit=crop&q=85',
  'https://images.unsplash.com/photo-1519389950473-47ba0277781c?w=1200&auto=format&fit=crop&q=85',
  'https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?w=1200&auto=format&fit=crop&q=85',
  'https://images.unsplash.com/photo-1507679799987-c73779587ccf?w=1200&auto=format&fit=crop&q=85',
  'https://images.unsplash.com/photo-1553877522-43269d4ea984?w=1200&auto=format&fit=crop&q=85',
];

function findMatchingPool(text: string): PhotoPool | null {
  const normalized = text.toLowerCase();
  let bestPool: PhotoPool | null = null;
  let bestScore = 0;

  for (const pool of PHOTO_POOLS) {
    let score = 0;
    for (const kw of pool.keywords) {
      if (normalized.includes(kw)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestPool = pool;
    }
  }
  return bestPool;
}

interface DishPhotoGroup {
  keywords: string[];
  photos: string[];
}

/**
 * Fine-grained culinary dish photography pools (verified Unsplash food photography)
 * matched against the specific chapter/dish title + keywords so burgers, BBQ, seafood,
 * stews, pasta/noodles, chicken, breakfast, salads, and desserts each get matching photos.
 */
const CULINARY_DISH_POOLS: DishPhotoGroup[] = [
  {
    keywords: [
      'hambúrguer', 'hamburguer', 'burger', 'cheeseburger', 'sanduíche', 'sanduiche',
      'sandwich', 'hot dog', 'cachorro', 'sliders', 'wrap', 'taco', 'burrito',
    ],
    photos: [
      'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1550547660-d9450f859349?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1553979459-d2229ba7433b?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1528735602780-2552fd46c7af?w=1200&auto=format&fit=crop&q=85',
    ],
  },
  {
    keywords: [
      'churrasco', 'bbq', 'barbecue', 'costela', 'ribs', 'bife', 'steak', 'picanha',
      'braai', 'grelhad', 'carne', 'assado', 'roast', 'brisket', 'porco', 'vaca', 'cabrito',
    ],
    photos: [
      'https://images.unsplash.com/photo-1544025162-d76694265947?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1529193591184-b1d58069ecdd?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1558030006-450675393462?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=1200&auto=format&fit=crop&q=85',
    ],
  },
  {
    keywords: [
      'frango', 'galinha', 'muamba', 'piri-piri', 'piripiri', 'wings', 'asas', 'peru',
      'pato', 'aves', 'chicken', 'strogonoff', 'stroganoff',
    ],
    photos: [
      'https://images.unsplash.com/photo-1598103442097-8b74394b95c6?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1532550907401-a500c9a57435?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1562967914-608f82629710?w=1200&auto=format&fit=crop&q=85',
    ],
  },
  {
    keywords: [
      'peixe', 'bacalhau', 'marisco', 'camarão', 'camarao', 'polvo', 'salmão', 'salmao',
      'fish', 'chips', 'caldeirada', 'moqueca', 'lagosta', 'atum', 'sardinha', 'lula', 'seafood',
    ],
    photos: [
      'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1534604973900-c43ab4c2e0ab?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1565680018434-b513d5e5fd47?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1579631542720-3a87824fff86?w=1200&auto=format&fit=crop&q=85',
    ],
  },
  {
    keywords: [
      'sopa', 'caldo', 'calulu', 'borscht', 'feijoada', 'cachupa', 'ensopado', 'guisado',
      'stew', 'chili', 'gumbo', 'cozido', 'funge', 'matapa', 'moamba', 'feijão', 'feijao', 'curry',
    ],
    photos: [
      'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1603105037880-880cd4edfb0d?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1534939561126-855b8675edd7?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1547592180-85f173990554?w=1200&auto=format&fit=crop&q=85',
    ],
  },
  {
    keywords: [
      'massa', 'mac', 'pasta', 'espaguete', 'lasanha', 'noodle', 'ramen', 'wok',
      'dim sum', 'dumpling', 'pelmeni', 'gyoza', 'arroz chau', 'frito', 'yakisoba', 'pizza', 'risoto',
    ],
    photos: [
      'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1563245372-f21724e3856d?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1551183053-bf91a1d81141?w=1200&auto=format&fit=crop&q=85',
    ],
  },
  {
    keywords: [
      'sobremesa', 'doce', 'bolo', 'tarte', 'torta', 'pie', 'pastel', 'nata', 'pudim',
      'brigadeiro', 'brownie', 'cookie', 'cheesecake', 'gelado', 'sorvete', 'chocolate',
      'scone', 'pavlov', 'mousse', 'doces', 'confeitaria', 'pastelaria', 'apple pie',
    ],
    photos: [
      'https://images.unsplash.com/photo-1551024601-bec78aea704b?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1565958011703-44f9829ba187?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1535920527002-b35e96722eb9?w=1200&auto=format&fit=crop&q=85',
    ],
  },
  {
    keywords: [
      'pequeno-almoço', 'pequeno almoco', 'café da manhã', 'cafe da manha', 'brunch',
      'panqueca', 'pancake', 'waffle', 'blini', 'pão', 'pao', 'ovos', 'omelete',
      'torrada', 'bacon', 'english breakfast', 'muffin', 'croissant',
    ],
    photos: [
      'https://images.unsplash.com/photo-1567620905732-2d1ec7ab7445?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1525351484163-7529414344d8?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1533089860892-a7c6f0a88666?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=1200&auto=format&fit=crop&q=85',
    ],
  },
  {
    keywords: [
      'salada', 'legume', 'vegetal', 'vegetariano', 'acompanhamento', 'batata',
      'puré', 'pure', 'farofa', 'arroz', 'mandioca', 'entrada', 'petisco', 'tapas',
    ],
    photos: [
      'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1518013431117-eb1465fa5752?w=1200&auto=format&fit=crop&q=85',
    ],
  },
  {
    keywords: [
      'bebida', 'sumo', 'suco', 'chá', 'cha', 'café', 'cafe', 'cocktail', 'caipirinha',
      'kissangua', 'batido', 'smoothie', 'vinho', 'drink',
    ],
    photos: [
      'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1544145945-f90425340c7e?w=1200&auto=format&fit=crop&q=85',
      'https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=1200&auto=format&fit=crop&q=85',
    ],
  },
];

function simpleStringHash(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

function findMatchingDishPool(text: string): DishPhotoGroup | null {
  const normalized = text.toLowerCase();
  let bestGroup: DishPhotoGroup | null = null;
  let bestScore = 0;

  for (const group of CULINARY_DISH_POOLS) {
    let score = 0;
    for (const kw of group.keywords) {
      if (normalized.includes(kw)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestGroup = group;
    }
  }
  return bestGroup;
}

/**
 * Returns a realistic, subject-matched photographic URL for a book cover or chapter.
 * For culinary books, matches the specific dish/category first (burgers, BBQ, seafood,
 * stews, pasta, desserts, breakfast, salads, drinks) and seeds rotation by title hash
 * so different dishes and different books never repeat the exact same image.
 */
export function resolveRealisticEbookImage(
  topicOrTitle: string,
  chapterIndex = 0,
  extraKeywords = ''
): string {
  const chapterSpecificText = `${extraKeywords} ${topicOrTitle}`.trim();
  const dishGroup = findMatchingDishPool(chapterSpecificText);
  if (dishGroup) {
    const seed = simpleStringHash(`${topicOrTitle}:${extraKeywords}`);
    const idx = (seed + Math.abs(chapterIndex)) % dishGroup.photos.length;
    return dishGroup.photos[idx]!;
  }

  const combined = `${topicOrTitle} ${extraKeywords}`.trim();
  const pool = findMatchingPool(combined);
  const list = pool ? pool.photos : FALLBACK_PHOTOS;
  const seed = simpleStringHash(topicOrTitle || 'hotm');
  const safeIndex = (seed + Math.abs(chapterIndex)) % list.length;
  return list[safeIndex]!;
}

/**
 * Returns alternative realistic photos for the same topic/dish so the producer can swap chapter images in 1 click.
 */
export function getTopicPhotoAlternatives(topicOrTitle: string): string[] {
  const dishGroup = findMatchingDishPool(topicOrTitle);
  const pool = findMatchingPool(topicOrTitle);
  if (dishGroup) {
    const combined = [...dishGroup.photos, ...(pool?.photos || [])];
    return Array.from(new Set(combined));
  }
  return pool ? pool.photos : FALLBACK_PHOTOS;
}

/**
 * Builds a realistic, domain-matched chart for chapters where visual data reinforces comprehension.
 * By default, attaches a chart on strategic chapters (~half of chapters: 1, 2, 4, 6, ...).
 */
export function buildFallbackChapterChart(
  topic: string,
  chapterTitle: string,
  chapterNumber: number
): EbookChapterChart | null {
  // Include charts on strategic chapters ("por vezes gráficos" — not blindly on every single page)
  if (chapterNumber > 2 && chapterNumber % 2 === 1) {
    return null;
  }

  const pool = findMatchingPool(`${topic} ${chapterTitle}`);
  if (pool) {
    return pool.defaultChart(topic, chapterNumber);
  }

  return {
    title: `Indicadores de Evolução — ${chapterTitle.slice(0, 44)}`,
    subtitle: 'Progresso prático esperado ao aplicar a metodologia (%)',
    type: chapterNumber % 2 === 1 ? 'bar' : 'line',
    unit: '%',
    data: [
      { label: 'Diagnóstico', value: 25 },
      { label: 'Estruturação', value: 52 },
      { label: 'Execução', value: 78 },
      { label: 'Escala', value: 95 },
    ],
  };
}

export function normalizeChart(raw: unknown): EbookChapterChart | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const title = typeof obj.title === 'string' ? obj.title.trim() : '';
  const rawData = Array.isArray(obj.data) ? obj.data : [];
  const data: EbookChartDatum[] = [];
  for (let idx = 0; idx < rawData.length && data.length < 6; idx++) {
    const item = rawData[idx];
    if (!item || typeof item !== 'object') continue;
    const d = item as Record<string, unknown>;
    const label = typeof d.label === 'string' ? d.label.trim() : '';
    const value = Number(d.value);
    if (!label || !Number.isFinite(value) || value < 0) continue;
    data.push({
      label: label.slice(0, 28),
      value: Math.round(value * 100) / 100,
      color: typeof d.color === 'string' ? d.color : CHART_PALETTE[idx % CHART_PALETTE.length],
    });
  }

  if (!title || data.length < 2) return null;
  const rawType = obj.type;
  const type: 'bar' | 'line' | 'donut' =
    rawType === 'line' || rawType === 'donut' ? rawType : 'bar';

  return {
    title: title.slice(0, 90),
    subtitle: typeof obj.subtitle === 'string' ? obj.subtitle.trim().slice(0, 120) : undefined,
    type,
    unit: typeof obj.unit === 'string' ? obj.unit.slice(0, 12) : '',
    data,
  };
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Renders a crisp, print-ready publication-grade SVG chart string (Bar, Line or Donut)
 * usable both in React (dangerouslySetInnerHTML) and standalone HTML/PDF exports.
 */
export function renderChartSvgString(chart: EbookChapterChart): string {
  const unit = chart.unit || '';
  const data = chart.data.slice(0, 6);
  const maxVal = Math.max(...data.map((d) => d.value), 1);

  if (chart.type === 'donut') {
    const total = data.reduce((sum, d) => sum + d.value, 0) || 1;
    const cx = 130;
    const cy = 115;
    const r = 74;
    const circumference = 2 * Math.PI * r;
    let offset = 0;

    const slices = data
      .map((d, idx) => {
        const pct = d.value / total;
        const dash = pct * circumference;
        const color = d.color || CHART_PALETTE[idx % CHART_PALETTE.length]!;
        const circle = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${color}" stroke-width="28" stroke-dasharray="${dash.toFixed(2)} ${circumference.toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})" />`;
        offset += dash;
        return circle;
      })
      .join('');

    const legend = data
      .map((d, idx) => {
        const color = d.color || CHART_PALETTE[idx % CHART_PALETTE.length]!;
        const y = 44 + idx * 30;
        const pct = Math.round((d.value / total) * 100);
        return `
          <rect x="255" y="${y - 11}" width="12" height="12" rx="3" fill="${color}" />
          <text x="275" y="${y}" font-size="12" font-weight="600" fill="#1e293b">${escapeXml(d.label)}</text>
          <text x="585" y="${y}" font-size="12" font-weight="800" text-anchor="end" fill="#0f172a">${d.value}${escapeXml(unit)} (${pct}%)</text>
        `;
      })
      .join('');

    return `<svg viewBox="0 0 600 230" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escapeXml(chart.title)}">
      <rect width="600" height="230" rx="12" fill="#f8fafc" />
      ${slices}
      <circle cx="${cx}" cy="${cy}" r="48" fill="#ffffff" />
      <text x="${cx}" y="${cy - 4}" text-anchor="middle" font-size="11" font-weight="700" fill="#64748b">TOTAL</text>
      <text x="${cx}" y="${cy + 16}" text-anchor="middle" font-size="16" font-weight="900" fill="#0f172a">${Math.round(total)}${escapeXml(unit)}</text>
      ${legend}
    </svg>`;
  }

  if (chart.type === 'line') {
    const padL = 52;
    const padR = 28;
    const padT = 26;
    const padB = 42;
    const w = 600 - padL - padR;
    const h = 230 - padT - padB;
    const stepX = data.length > 1 ? w / (data.length - 1) : w;

    const points = data.map((d, idx) => {
      const x = padL + idx * stepX;
      const y = padT + h - (d.value / maxVal) * h;
      return { x, y, ...d };
    });

    const polyline = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const area = `${padL},${padT + h} ${polyline} ${(padL + (points.length - 1) * stepX).toFixed(1)},${padT + h}`;

    const gridLines = [0, 0.25, 0.5, 0.75, 1]
      .map((ratio) => {
        const y = padT + h - ratio * h;
        const val = Math.round(maxVal * ratio);
        return `
          <line x1="${padL}" y1="${y.toFixed(1)}" x2="${600 - padR}" y2="${y.toFixed(1)}" stroke="#e2e8f0" stroke-dasharray="3 3" />
          <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="10" fill="#64748b">${val}</text>
        `;
      })
      .join('');

    const dots = points
      .map(
        (p) => `
        <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="5" fill="#ea580c" stroke="#ffffff" stroke-width="2" />
        <text x="${p.x.toFixed(1)}" y="${(p.y - 10).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="800" fill="#0f172a">${p.value}${escapeXml(unit)}</text>
        <text x="${p.x.toFixed(1)}" y="${padT + h + 20}" text-anchor="middle" font-size="11" font-weight="600" fill="#475569">${escapeXml(p.label)}</text>
      `
      )
      .join('');

    return `<svg viewBox="0 0 600 230" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escapeXml(chart.title)}">
      <defs>
        <linearGradient id="hotmAreaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#ea580c" stop-opacity="0.28" />
          <stop offset="100%" stop-color="#ea580c" stop-opacity="0.02" />
        </linearGradient>
      </defs>
      <rect width="600" height="230" rx="12" fill="#f8fafc" />
      ${gridLines}
      <polygon points="${area}" fill="url(#hotmAreaGrad)" />
      <polyline points="${polyline}" fill="none" stroke="#ea580c" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
      ${dots}
    </svg>`;
  }

  // Default: Horizontal Bar Chart (ultra-clean for long Portuguese labels)
  const rowH = 34;
  const svgH = Math.max(160, 26 + data.length * rowH);
  const labelW = 190;
  const barMaxW = 310;

  const bars = data
    .map((d, idx) => {
      const y = 18 + idx * rowH;
      const barW = Math.max(8, (d.value / maxVal) * barMaxW);
      const color = d.color || CHART_PALETTE[idx % CHART_PALETTE.length]!;
      return `
        <text x="${labelW - 10}" y="${y + 16}" text-anchor="end" font-size="12" font-weight="600" fill="#1e293b">${escapeXml(d.label)}</text>
        <rect x="${labelW}" y="${y + 3}" width="${barMaxW}" height="18" rx="6" fill="#e2e8f0" />
        <rect x="${labelW}" y="${y + 3}" width="${barW.toFixed(1)}" height="18" rx="6" fill="${color}" />
        <text x="${(labelW + barW + 8).toFixed(1)}" y="${y + 16}" font-size="12" font-weight="800" fill="#0f172a">${d.value}${escapeXml(unit)}</text>
      `;
    })
    .join('');

  return `<svg viewBox="0 0 600 ${svgH}" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escapeXml(chart.title)}">
    <rect width="600" height="${svgH}" rx="12" fill="#f8fafc" />
    ${bars}
  </svg>`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderInlineMarkdownHtml(text: string): string {
  const escaped = escapeHtml(text);
  return escaped
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/__(.+?)__/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\n]+?)\*(?!\*)/g, '$1<em>$2</em>')
    .replace(/`([^`\n]+?)`/g, '<code style="background:#f1f5f9;padding:1px 5px;border-radius:4px;font-size:0.9em;">$1</code>');
}

function renderChapterMarkdownHtml(content: string): string {
  const lines = content.split('\n');
  const out: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i]!.trim();
    if (!line) {
      i++;
      continue;
    }

    // Horizontal rule
    if (/^[-*_]{3,}$/.test(line)) {
      out.push('<hr style="border:none;border-top:1px solid #e2e8f0;margin:18px 0;" />');
      i++;
      continue;
    }

    // Markdown table
    if (line.startsWith('|') && line.endsWith('|')) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i]!.trim().startsWith('|') && lines[i]!.trim().endsWith('|')) {
        tableLines.push(lines[i]!.trim());
        i++;
      }
      const rows = tableLines
        .filter((l) => !/^\|[\s:-]+\|$/.test(l.replace(/\|/g, '|')))
        .filter((l) => l.replace(/[\s|:-]/g, '').length > 0)
        .map((l) => l.slice(1, -1).split('|').map((c) => c.trim()));
      if (rows.length > 0) {
        const header = rows[0]!;
        const body = rows.slice(1);
        out.push(
          `<div class="table-wrap"><table><thead><tr>${header
            .map((c) => `<th>${renderInlineMarkdownHtml(c)}</th>`)
            .join('')}</tr></thead><tbody>${body
            .map((r) => `<tr>${r.map((c) => `<td>${renderInlineMarkdownHtml(c)}</td>`).join('')}</tr>`)
            .join('')}</tbody></table></div>`
        );
      }
      continue;
    }

    // Unordered bullet list (- item, * item, • item)
    if (/^([-*•])\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^([-*•])\s+/.test(lines[i]!.trim())) {
        items.push(lines[i]!.trim().replace(/^([-*•])\s+/, ''));
        i++;
      }
      out.push(
        `<ul style="margin:10px 0 14px 20px;padding:0;line-height:1.7;">${items
          .map((item) => `<li style="margin:4px 0;">${renderInlineMarkdownHtml(item)}</li>`)
          .join('')}</ul>`
      );
      continue;
    }

    // Ordered numbered list (1. step, 2) step)
    if (/^\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i]!.trim())) {
        items.push(lines[i]!.trim().replace(/^\d+[.)]\s+/, ''));
        i++;
      }
      out.push(
        `<ol style="margin:10px 0 14px 22px;padding:0;line-height:1.75;">${items
          .map((item) => `<li style="margin:6px 0;">${renderInlineMarkdownHtml(item)}</li>`)
          .join('')}</ol>`
      );
      continue;
    }

    if (line.startsWith('#### ')) {
      out.push(`<h4 style="margin-top:16px;font-size:14px;">${renderInlineMarkdownHtml(line.slice(5))}</h4>`);
      i++;
      continue;
    }
    if (line.startsWith('### ')) {
      out.push(`<h4>${renderInlineMarkdownHtml(line.slice(4))}</h4>`);
      i++;
      continue;
    }
    if (line.startsWith('## ')) {
      out.push(`<h3>${renderInlineMarkdownHtml(line.slice(3))}</h3>`);
      i++;
      continue;
    }
    if (line.startsWith('# ')) {
      out.push(`<h3>${renderInlineMarkdownHtml(line.slice(2))}</h3>`);
      i++;
      continue;
    }
    if (line.startsWith('>')) {
      out.push(`<div class="callout">${renderInlineMarkdownHtml(line.replace(/^>\s*/, ''))}</div>`);
      i++;
      continue;
    }
    out.push(`<p>${renderInlineMarkdownHtml(line)}</p>`);
    i++;
  }

  return out.join('\n');
}

/**
 * Unified, publication-grade HTML/PDF renderer for HOT-M E-books
 * featuring realistic cover & chapter photography, SVG data charts, tables and callouts.
 */
export function renderPublishedEbookHtml(ebook: EbookVisualBook): string {
  const coverColors: Record<string, string> = {
    ORANGE: 'linear-gradient(135deg, rgba(234,88,12,0.88), rgba(15,23,42,0.92))',
    INDIGO: 'linear-gradient(135deg, rgba(67,56,202,0.88), rgba(15,23,42,0.92))',
    EMERALD: 'linear-gradient(135deg, rgba(4,120,87,0.88), rgba(15,23,42,0.92))',
    SLATE: 'linear-gradient(135deg, rgba(30,41,59,0.88), rgba(2,6,23,0.94))',
  };

  const coverImage = ebook.coverImageUrl || resolveRealisticEbookImage(ebook.title, 0);

  const chaptersHtml = ebook.chapters
    .map((ch) => {
      const chImage = ch.imageUrl || resolveRealisticEbookImage(`${ebook.title} ${ch.title}`, ch.number);
      const chCaption = ch.imageCaption || `Figura ${ch.number}.1 — Ilustração editorial: ${ch.title}`;
      const chChart = ch.chart !== undefined ? ch.chart : buildFallbackChapterChart(ebook.title, ch.title, ch.number);

      const chartHtml = chChart
        ? `<figure class="chart-box">
            <div class="chart-head">
              <span class="chart-tag">📊 GRÁFICO ANALÍTICO</span>
              <strong>${escapeHtml(chChart.title)}</strong>
              ${chChart.subtitle ? `<p class="chart-sub">${escapeHtml(chChart.subtitle)}</p>` : ''}
            </div>
            ${renderChartSvgString(chChart)}
          </figure>`
        : '';

      return `
      <section class="chapter" id="cap-${ch.number}">
        <span class="badge">CAPÍTULO ${ch.number}</span>
        <h2>${escapeHtml(ch.title)}</h2>
        <figure class="chapter-photo">
          <img src="${escapeHtml(chImage)}" alt="${escapeHtml(ch.title)}" loading="eager" decoding="sync" />
          <figcaption>${escapeHtml(chCaption)}</figcaption>
        </figure>
        ${chartHtml}
        ${renderChapterMarkdownHtml(ch.content)}
        ${
          ch.keyTakeaways.length > 0
            ? `<div class="takeaways"><strong>✅ Resumo Executivo:</strong><ul>${ch.keyTakeaways
                .map((k) => `<li>${escapeHtml(k)}</li>`)
                .join('')}</ul></div>`
            : ''
        }
      </section>`;
    })
    .join('\n');

  const quizHtml =
    ebook.quiz.length > 0
      ? `<section class="chapter"><h2>📝 Questionário de Avaliação &amp; Gabarito</h2>${ebook.quiz
          .map(
            (q, i) =>
              `<div class="quiz-box"><p><strong>${i + 1}. ${escapeHtml(q.question)}</strong></p><ul>${q.options
                .map(
                  (o, oi) =>
                    `<li class="${oi === q.correctIndex ? 'correct' : ''}">${String.fromCharCode(65 + oi)}) ${escapeHtml(o)}${
                      oi === q.correctIndex ? ' ✓' : ''
                    }</li>`
                )
                .join('')}</ul></div>`
          )
          .join('')}</section>`
      : '';

  const glossaryHtml =
    ebook.glossary.length > 0
      ? `<section class="chapter"><h2>📖 Glossário Essencial</h2><div class="glossary">${ebook.glossary
          .map((g) => `<div class="g-item"><strong>${escapeHtml(g.term)}</strong><p>${escapeHtml(g.definition)}</p></div>`)
          .join('')}</div></section>`
      : '';

  return `<!DOCTYPE html>
<html lang="pt">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(ebook.title)} — HOT-M Editorial</title>
  <style>
    body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; color: #0f172a; background: #f8fafc; margin: 0; line-height: 1.72; }
    .toolbar { position: sticky; top: 0; z-index: 20; background: #0f172a; color: #fff; padding: 12px 24px; display: flex; justify-content: space-between; align-items: center; }
    .toolbar button { background: #ea580c; color: #fff; border: none; border-radius: 8px; padding: 8px 16px; font-weight: 700; cursor: pointer; }
    .book { max-width: 840px; margin: 24px auto; background: #fff; box-shadow: 0 20px 50px rgba(0,0,0,0.08); border-radius: 16px; overflow: hidden; }
    .cover { position: relative; background-image: ${coverColors[ebook.coverTheme || 'ORANGE']}, url('${escapeHtml(coverImage)}'); background-size: cover; background-position: center; color: #fff; padding: 64px 48px; min-height: 480px; display: flex; flex-direction: column; justify-content: space-between; page-break-after: always; }
    .cover h1 { font-size: 38px; line-height: 1.15; margin: 16px 0; text-shadow: 0 2px 14px rgba(0,0,0,0.35); }
    .toc, .chapter { padding: 48px; border-top: 1px solid #e2e8f0; }
    .chapter { page-break-before: always; }
    .badge { font-size: 11px; font-weight: 800; color: #ea580c; letter-spacing: 1px; }
    h2 { font-size: 26px; margin: 6px 0 20px; }
    h3 { font-size: 18px; margin-top: 26px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
    .chapter-photo { max-width: 400px; margin: 16px auto 20px; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; background: #f8fafc; page-break-inside: avoid; }
    .chapter-photo img { display: block; width: 100%; height: 150px; object-fit: cover; }
    .chapter-photo figcaption { padding: 7px 12px; font-size: 11px; color: #475569; font-style: italic; text-align: center; background: #f8fafc; border-top: 1px solid #e2e8f0; }
    .chart-box { max-width: 420px; margin: 18px auto; padding: 14px; border-radius: 12px; border: 1px solid #cbd5e1; background: #ffffff; page-break-inside: avoid; }
    .chart-head { margin-bottom: 8px; }
    .chart-tag { display: inline-block; font-size: 9px; font-weight: 800; color: #4f46e5; letter-spacing: 0.8px; margin-bottom: 2px; }
    .chart-head strong { display: block; font-size: 13px; color: #0f172a; }
    .chart-sub { margin: 2px 0 0; font-size: 11px; color: #64748b; }
    .table-wrap { overflow-x: auto; margin: 18px 0; border-radius: 10px; border: 1px solid #e2e8f0; page-break-inside: avoid; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th { background: #0f172a; color: #fff; text-align: left; padding: 10px 12px; }
    td { padding: 9px 12px; border-top: 1px solid #e2e8f0; }
    tr:nth-child(even) td { background: #f8fafc; }
    .callout { background: #fffbeb; border-left: 4px solid #f59e0b; padding: 14px 16px; margin: 16px 0; border-radius: 0 8px 8px 0; font-weight: 500; page-break-inside: avoid; }
    .takeaways, .quiz-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin-top: 20px; page-break-inside: avoid; }
    .correct { color: #047857; font-weight: 700; }
    .glossary { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; }
    .g-item { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px; }
    @media print { .toolbar { display: none; } .book { box-shadow: none; margin: 0; max-width: 100%; border-radius: 0; } body { background: #fff; } }
  </style>
</head>
<body>
  <div class="toolbar">
    <span>📘 ${escapeHtml(ebook.title)} — Edição Oficial HOT-M</span>
    <button onclick="window.print()">🖨️ Baixar / Imprimir PDF</button>
  </div>
  <article class="book">
    <header class="cover">
      <div><strong>HOT-M EDITORIAL EDITION</strong></div>
      <div>
        <h1>${escapeHtml(ebook.title)}</h1>
        <p>${escapeHtml(ebook.subtitle || '')}</p>
      </div>
      <div>Autor: <strong>${escapeHtml(ebook.authorName || 'HOT-M Academy')}</strong></div>
    </header>
    <section class="toc">
      <h2>📑 Sumário</h2>
      <p>${escapeHtml(ebook.introduction || '')}</p>
      <ol>${ebook.chapters.map((c) => `<li><a href="#cap-${c.number}">${escapeHtml(c.title)}</a></li>`).join('')}</ol>
    </section>
    ${chaptersHtml}
    ${quizHtml}
    ${glossaryHtml}
  </article>
</body>
</html>`;
}
