/**
 * Infers coherent default audience / tone for an AI Studio project from its title,
 * so that non-business topics (recipes, health, languages, etc.) are not mixed
 * with business/sales defaults like "Empreendedores" or payment methods.
 */
export interface TopicDefaults {
  category:
    | 'CULINARIA'
    | 'SAUDE'
    | 'IDIOMAS'
    | 'EDUCACAO'
    | 'RELIGIAO'
    | 'FAMILIA'
    | 'TECNOLOGIA'
    | 'FINANCAS'
    | 'NEGOCIOS'
    | 'GERAL';
  targetAudience: string;
  tone: string;
  isBusinessTopic: boolean;
}

const RULES: Array<{ category: TopicDefaults['category']; pattern: RegExp; audience: string; tone: string; business: boolean }> = [
  {
    category: 'CULINARIA',
    pattern: /receita|culin[aá]ria|cozinha|gastronomia|prato|refei[cç][aã]o|doces?|bolos?|pastelaria|churrasco|chef/i,
    audience: 'Amantes de culinária, famílias e cozinheiros caseiros',
    tone: 'Conversacional e Motivacional',
    business: false,
  },
  {
    category: 'SAUDE',
    pattern: /sa[uú]de|fitness|treino|emagrec|dieta|nutri[cç][aã]o|bem-estar|yoga|medita[cç][aã]o|gravidez|beleza|pele/i,
    audience: 'Pessoas que querem cuidar da saúde e do bem-estar',
    tone: 'Didático, técnico e prático',
    business: false,
  },
  {
    category: 'IDIOMAS',
    pattern: /ingl[eê]s|franc[eê]s|espanhol|mandarim|idioma|l[ií]ngua|gram[aá]tica|conversa[cç][aã]o/i,
    audience: 'Estudantes e profissionais que querem aprender um novo idioma',
    tone: 'Didático, técnico e prático',
    business: false,
  },
  {
    category: 'RELIGIAO',
    pattern: /b[ií]blia|\bf[eé]\b|ora[cç][aã]o|espiritual|igreja|devocional/i,
    audience: 'Leitores interessados em crescimento espiritual',
    tone: 'Conversacional e Motivacional',
    business: false,
  },
  {
    category: 'FAMILIA',
    pattern: /filhos|parentalidade|casamento|relacionamento|beb[eê]|maternidade|paternidade/i,
    audience: 'Pais, casais e famílias',
    tone: 'Conversacional e Motivacional',
    business: false,
  },
  {
    category: 'EDUCACAO',
    pattern: /bolsas? de estudo|exame|vestibular|universidade|estudar|concurso|matem[aá]tica|f[ií]sica|qu[ií]mica/i,
    audience: 'Estudantes do ensino médio e universitário',
    tone: 'Didático, técnico e prático',
    business: false,
  },
  {
    category: 'TECNOLOGIA',
    pattern: /programa[cç][aã]o|python|javascript|excel|intelig[eê]ncia artificial|\bia\b|software|dados|cyber|redes/i,
    audience: 'Estudantes e profissionais de tecnologia',
    tone: 'Didático, técnico e prático',
    business: false,
  },
  {
    category: 'FINANCAS',
    pattern: /finan[cç]as|investimento|poupan[cç]a|dinheiro|or[cç]amento|d[ií]vidas|bolsa de valores|cripto/i,
    audience: 'Pessoas e famílias que querem organizar as suas finanças',
    tone: 'Profissional e Executivo',
    business: true,
  },
  {
    category: 'NEGOCIOS',
    pattern: /vendas|marketing|tr[aá]fego|neg[oó]cio|empreend|empresa|loja|afiliad|lucro|clientes|startup|saas|multicaixa/i,
    audience: 'Empreendedores e alunos em Angola',
    tone: 'Didático, técnico e prático',
    business: true,
  },
];

export function inferTopicDefaults(title?: string | null): TopicDefaults {
  const text = String(title || '');
  for (const rule of RULES) {
    if (rule.pattern.test(text)) {
      return {
        category: rule.category,
        targetAudience: rule.audience,
        tone: rule.tone,
        isBusinessTopic: rule.business,
      };
    }
  }
  return {
    category: 'GERAL',
    targetAudience: 'Leitores interessados no tema',
    tone: 'Didático, técnico e prático',
    isBusinessTopic: false,
  };
}

/** Strict instruction appended to every e-book/course prompt to keep the content on-topic. */
export function buildThemeFidelityRule(topic: string): string {
  const defaults = inferTopicDefaults(topic);
  const base = `FIDELIDADE AO TEMA (OBRIGATÓRIO): todo o conteúdo, exemplos, tabelas, gráficos, estudos de caso e exercícios devem ser 100% sobre "${topic}".`;
  if (defaults.isBusinessTopic) return base;
  return `${base} Este NÃO é um tema de negócios: é PROIBIDO introduzir vendas, marketing, empreendedorismo, lucro, métodos de pagamento (Multicaixa, PayPay, PayPal, Pix, MB Way), WhatsApp Business ou funis — a menos que o próprio tema o peça. Use o mercado local apenas para idioma, ingredientes/produtos disponíveis, unidades e referências culturais.`;
}
