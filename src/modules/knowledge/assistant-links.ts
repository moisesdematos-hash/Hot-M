/**
 * Resolve menções inline de rotas (`/dashboard/...`), botões e módulos da HOT-M
 * dentro das respostas do Assistente HOT-M para links clicáveis seguros (sem 404).
 */

export interface AssistantActionLink {
  label: string;
  href: string;
}

const MODULE_RULES: Array<{ pattern: RegExp; href: string; label: string }> = [
  {
    pattern: /super agente|centro de agentes|agentes?( de)? ia|copywriter|radar de nichos|reten[cç][aã]o/i,
    href: '/dashboard/agents',
    label: '👑 Centro de Agentes',
  },
  {
    pattern:
      /est[uú]dio ia|ai studio|whiteboard|est[uú]dio editorial|youtube\s*[→>-]+\s*e-?book|hybrid studio|avatar studio|templates?\s*&\s*agentes|v[ií]deo capa 8s/i,
    href: '/dashboard/ai-studio',
    label: '✨ Estúdio IA',
  },
  {
    pattern: /criar( novo)? produto|novo produto|cadastrar( um)? (produto|saas|curso|site)/i,
    href: '/dashboard/products/new',
    label: '➕ Criar Produto',
  },
  {
    pattern: /meus produtos|preparar em 1 clique|impulsionar|impulsionamento|1[ªa]\s*p[aá]gina|remover da loja/i,
    href: '/dashboard/products',
    label: '📦 Meus Produtos',
  },
  {
    pattern: /planos? pro|hot-m pro|hot-m studio|cr[eé]ditos? ia|recarga de cr[eé]ditos|billing/i,
    href: '/dashboard/billing',
    label: '💎 Planos PRO & Créditos',
  },
  {
    pattern: /saque express|saque padr[aã]o|solicitar saque|saques?\b/i,
    href: '/dashboard/finance/withdraw',
    label: '💸 Saques',
  },
  {
    pattern: /carteira|finan[cç]as|saldo dispon[ií]vel|extrato/i,
    href: '/dashboard/finance',
    label: '💰 Finanças & Carteira',
  },
  {
    pattern: /hotplace|marketplace|combos?\/?bundles?|iscas? digitais?/i,
    href: '/marketplace',
    label: '🔥 Hotplace',
  },
  {
    pattern: /analytics pro|analytics|gr[aá]ficos? de vendas/i,
    href: '/dashboard/analytics',
    label: '📈 Analytics Pro',
  },
  {
    pattern: /afiliados?|programa de afiliados/i,
    href: '/dashboard/affiliates',
    label: '🤝 Afiliados',
  },
  {
    pattern: /minha biblioteca|biblioteca|área de membros|area de membros|\blms\b/i,
    href: '/library',
    label: '🎓 Minha Biblioteca',
  },
  {
    pattern: /recupera[cç][aã]o de vendas|carrinhos? abandonados?/i,
    href: '/dashboard/recovery',
    label: '🔄 Recuperação',
  },
  {
    pattern: /suporte|chamado de suporte/i,
    href: '/dashboard/support',
    label: '🎧 Suporte',
  },
  {
    pattern: /desenvolvedor|api key|agent-gateway|claude\s*\/\s*mcp/i,
    href: '/dashboard/developer',
    label: '🔌 API & MCP',
  },
  {
    pattern: /login com google|fazer login|entrar na conta/i,
    href: '/auth/login',
    label: '🔐 Entrar / Login',
  },
  {
    pattern: /^painel( geral| do produtor)?$|^dashboard$/i,
    href: '/dashboard',
    label: '🚀 Painel Geral',
  },
];

const SAFE_STATIC_ROUTE_PREFIXES = [
  '/dashboard',
  '/marketplace',
  '/hotplace',
  '/library',
  '/auth',
  '/terms',
  '/privacy',
  '/refund-policy',
];

/**
 * Converte uma rota (ex: `/dashboard/agents` ou `/dashboard/products/[id]/sponsor`)
 * ou nome de botão/módulo (ex: `Super Agente CEO`, `Saque Express 24h`) em um href seguro.
 */
export function resolveHotmMentionHref(rawText: string): string | null {
  const cleaned = rawText
    .trim()
    .replace(/^[^\p{L}\p{N}/]+/u, '')
    .replace(/[`'"*.,;:!?)}\]]+$/g, '')
    .trim();
  if (!cleaned) return null;

  // 1. Rota explícita começando com "/"
  if (cleaned.startsWith('/')) {
    const safeRoute = cleaned.replace(/[^A-Za-z0-9/_[\]-]+$/g, '');
    if (!safeRoute || !/^\/[A-Za-z0-9/_[\]-]*$/.test(safeRoute)) return null;

    // Nunca transformar rotas de API ou placeholders dinâmicos em link quebrado (404)
    if (safeRoute.startsWith('/api/')) {
      return '/dashboard/developer';
    }
    if (safeRoute.includes('[')) {
      if (safeRoute.includes('ai-studio')) return '/dashboard/ai-studio';
      if (safeRoute.startsWith('/dashboard/products')) return '/dashboard/products';
      if (safeRoute.startsWith('/p/')) return '/marketplace';
      if (safeRoute.startsWith('/library')) return '/library';
      return '/dashboard';
    }
    if (SAFE_STATIC_ROUTE_PREFIXES.some((prefix) => safeRoute === prefix || safeRoute.startsWith(`${prefix}/`))) {
      return safeRoute;
    }
    return null;
  }

  // 2. Nome de módulo, botão ou funcionalidade conhecida
  for (const rule of MODULE_RULES) {
    if (rule.pattern.test(cleaned)) {
      return rule.href;
    }
  }

  return null;
}

/**
 * Extrai automaticamente até 4 links de ação rápida relevantes mencionados no texto do assistente.
 */
export function extractAutoActionLinks(
  text: string,
  existingLinks: AssistantActionLink[] = []
): AssistantActionLink[] {
  const seen = new Set<string>(existingLinks.map((l) => l.href));
  const merged: AssistantActionLink[] = [...existingLinks];

  for (const rule of MODULE_RULES) {
    if (merged.length >= 4) break;
    if (!seen.has(rule.href) && rule.pattern.test(text)) {
      seen.add(rule.href);
      merged.push({ label: rule.label, href: rule.href });
    }
  }

  return merged.slice(0, 4);
}
