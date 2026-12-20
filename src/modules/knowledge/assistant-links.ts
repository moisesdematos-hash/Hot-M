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
    pattern: /super agente|centro de agentes|agentes?( de)? ia|aba agentes|copywriter|radar de nichos|reten[cç][aã]o/i,
    href: '/dashboard/agents',
    label: '🤖 Agentes IA',
  },
  {
    pattern:
      /est[uú]dio ia|ai studio|project hub|whiteboard|est[uú]dio editorial|youtube\s*[→>-]+\s*e-?book|hybrid studio|avatar studio|templates?\s*&\s*agentes|65 templates|v[ií]deo capa 8s|auto-?ilustrar|ilustrar livro|imagens? realistas?/i,
    href: '/dashboard/ai-studio',
    label: '✨ Estúdio IA',
  },
  {
    pattern: /criar( novo)? produto|novo produto|publicar agora|cadastrar( um)? (produto|saas|curso|site)/i,
    href: '/dashboard/products/new',
    label: '➕ Criar Produto',
  },
  {
    pattern: /meus produtos|aba produtos|publicar curso|preparar em 1 clique|impulsionar|impulsionamento|1[ªa]\s*p[aá]gina|remover da loja|order bump|upsell|cupons?|pixels?|webhooks?|co-?produ[cç][aã]o|duplicar produto|cartaz stories|melhorar t[ií]tulo|calculadora de lucro|simular compra|brand\s*dna|identidade visual 360|mockup 3d|capas?.*netflix/i,
    href: '/dashboard/products',
    label: '📦 Produtos',
  },
  {
    pattern: /planos? pro|hot-m pro|hot-m studio|cr[eé]ditos? ia|recarga de cr[eé]ditos|top-?up|billing/i,
    href: '/dashboard/billing',
    label: '💎 Planos PRO',
  },
  {
    pattern: /saque express|saque padr[aã]o|solicitar saque|saques?\b/i,
    href: '/dashboard/finance/withdraw',
    label: '💸 Solicitar Saque',
  },
  {
    pattern: /c[aâ]mbio|taxas? de c[aâ]mbio|moedas?\b/i,
    href: '/dashboard/finance/exchange-rates',
    label: '💱 Câmbio & Moedas',
  },
  {
    pattern: /aba finan[cç]as|finan[cç]as|carteira|saldo dispon[ií]vel|extrato|ledger/i,
    href: '/dashboard/finance',
    label: '💰 Finanças',
  },
  {
    pattern: /hotplace|marketplace|combos?\/?bundles?|iscas? digitais?|ofertas? rel[aâ]mpago|flash deals|favoritos|lista de desejos|comparador|economia de dados/i,
    href: '/marketplace',
    label: '🔥 Hotplace',
  },
  {
    pattern: /aba m[eé]tricas|m[eé]tricas|analytics pro|analytics|gr[aá]ficos? de vendas/i,
    href: '/dashboard/analytics',
    label: '📈 Métricas',
  },
  {
    pattern: /aba afiliados|afiliados?|programa de afiliados|mercado de afilia[cç][aã]o/i,
    href: '/dashboard/affiliates',
    label: '🤝 Afiliados',
  },
  {
    pattern: /minha biblioteca|biblioteca|área de membros|area de membros|\blms\b|anota[cç][oõ]es.*aula|certificado pdf/i,
    href: '/library',
    label: '🎓 Minha Biblioteca',
  },
  {
    pattern: /central de automa[cç][oõ]es|automa[cç][oõ]es|piloto autom[aá]tico|executar todas agora|kit de lan[cç]amento|resumo semanal|alerta de venda|telegram/i,
    href: '/dashboard/automations',
    label: '⚡ Automações (12)',
  },
  {
    pattern: /licen[cç]as?\s*saas|chave de licen[cç]a|motor de licen[cç]as|libertar dom[ií]nios|hotm-xxxx/i,
    href: '/dashboard/products',
    label: '🔑 Licenças SaaS',
  },
  {
    pattern: /recuperar vendas|recupera[cç][aã]o de vendas|carrinhos? abandonados?/i,
    href: '/dashboard/recovery',
    label: '💬 Recuperar Vendas',
  },
  {
    pattern: /ranking\s*&\s*xp|leaderboard|xp do produtor/i,
    href: '/dashboard/leaderboard',
    label: '🏆 Ranking & XP',
  },
  {
    pattern: /notifica[cç][oõ]es/i,
    href: '/dashboard/notifications',
    label: '🔔 Notificações',
  },
  {
    pattern: /aba perfil|meu perfil|perfil da conta|dados da conta/i,
    href: '/dashboard/profile',
    label: '👤 Perfil',
  },
  {
    pattern: /aba suporte|suporte|chamado de suporte|reembolso|disputa/i,
    href: '/dashboard/support',
    label: '🎧 Suporte',
  },
  {
    pattern: /aba publicidade|gerir campanhas|campanhas de publicidade/i,
    href: '/dashboard/admin',
    label: '📣 Admin → Publicidade',
  },
  {
    pattern: /anunciar na hot-?m|hot-?m ads|publicidade|banner patrocinado|patroc[ií]nio directo|anunciar a minha marca/i,
    href: '/dashboard/support',
    label: '📣 Anunciar na HOT-M',
  },
  {
    pattern: /aba admin|painel( de)? admin|super admin/i,
    href: '/dashboard/admin',
    label: '🛡️ Admin',
  },
  {
    pattern: /api\s*&\s*ia|desenvolvedor|api key|agent-gateway|claude\s*\/\s*mcp/i,
    href: '/dashboard/developer',
    label: '🔌 API & IA',
  },
  {
    pattern: /login com google|fazer login|entrar na conta/i,
    href: '/auth/login',
    label: '🔐 Entrar / Login',
  },
  {
    pattern: /^painel( geral| do produtor)?$|^dashboard$|placas? hot-?m|link da bio|minha loja/i,
    href: '/dashboard',
    label: '🚀 Painel Geral',
  },
];

/**
 * Allowlist estrita de rotas reais existentes no Next.js App Router do HOT-M.
 * Nenhuma rota inventada pela IA (ex.: `/dashboard/lms`) pode virar link 404.
 */
const VALID_STATIC_ROUTES = new Set<string>([
  '/',
  '/marketplace',
  '/hotplace',
  '/library',
  '/offline',
  '/auth/login',
  '/auth/signup',
  '/auth/recover',
  '/terms',
  '/privacy',
  '/refund-policy',
  '/dashboard',
  '/dashboard/admin',
  '/dashboard/affiliates',
  '/dashboard/agents',
  '/dashboard/ai-studio',
  '/dashboard/analytics',
  '/dashboard/automations',
  '/dashboard/billing',
  '/dashboard/developer',
  '/dashboard/finance',
  '/dashboard/finance/exchange-rates',
  '/dashboard/finance/withdraw',
  '/dashboard/leaderboard',
  '/dashboard/notifications',
  '/dashboard/products',
  '/dashboard/products/new',
  '/dashboard/profile',
  '/dashboard/recovery',
  '/dashboard/support',
]);

const HALLUCINATED_ROUTE_ALIASES: Array<{ pattern: RegExp; target: string }> = [
  { pattern: /^\/dashboard\/(lms|courses?|cursos?|library|biblioteca|members|alunos?)/i, target: '/library' },
  { pattern: /^\/dashboard\/(credits?|cr[eé]ditos?|plans?|planos?|pricing|subscriptions?|assinaturas?)/i, target: '/dashboard/billing' },
  { pattern: /^\/dashboard\/(withdraw(als?)?|payouts?|saques?)/i, target: '/dashboard/finance/withdraw' },
  { pattern: /^\/dashboard\/(exchange(-rates)?|c[aâ]mbio|currencies?|moedas?)/i, target: '/dashboard/finance/exchange-rates' },
  { pattern: /^\/dashboard\/(wallet|carteira|sales|orders|vendas|pedidos|revenue|ledger|extrato|pagamentos?)/i, target: '/dashboard/finance' },
  { pattern: /^\/dashboard\/(metrics?|m[eé]tricas?|reports?|relat[oó]rios?)/i, target: '/dashboard/analytics' },
  { pattern: /^\/dashboard\/(super-?agents?|ia-?agents?|agentes?)/i, target: '/dashboard/agents' },
  { pattern: /^\/dashboard\/(ebooks?|whiteboard|studio|ai|templates?|avatars?|marketing|projects?|project-hub)/i, target: '/dashboard/ai-studio' },
  { pattern: /^\/dashboard\/(publish|publicar|new-?product|novo-?produto)/i, target: '/dashboard/products/new' },
  { pattern: /^\/dashboard\/(sponsor|boost|ads|coupons?|cupons?|funnel|funil|pixels?|webhooks?|sales-pages?|produtos?)/i, target: '/dashboard/products' },
  { pattern: /^\/dashboard\/(settings?|config(uracoes|ura[cç][oõ]es)?|account|conta|perfil)/i, target: '/dashboard/profile' },
  { pattern: /^\/dashboard\/(agent-gateway|api|mcp|dev|desenvolvedor)/i, target: '/dashboard/developer' },
  { pattern: /^\/dashboard\/(ranking|xp|gamification)/i, target: '/dashboard/leaderboard' },
  { pattern: /^\/dashboard\/(tickets?|help|ajuda|suporte|disputes?|disputas?|refunds?|reembolsos?)/i, target: '/dashboard/support' },
  { pattern: /^\/dashboard\/(automations?|automa[cç][oõ]es?|workflows?|cron|flash-?deals?)/i, target: '/dashboard/automations' },
  { pattern: /^\/dashboard\/(licenses?|licen[cç]as?)/i, target: '/dashboard/products' },
  { pattern: /^\/dashboard\/(carts?|abandoned|carrinhos?|recupera[cç][aã]o)/i, target: '/dashboard/recovery' },
];

/**
 * Converte uma rota (ex: `/dashboard/agents` ou `/dashboard/products/[id]/sponsor`)
 * ou nome de botão/módulo (ex: `Super Agente CEO`, `Saque Express 24h`) em um href seguro (ZERO 404).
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
    const [rawPath] = cleaned.split(/[?#]/);
    const safeRoute = (rawPath || '').replace(/[^A-Za-z0-9/_[\]-]+$/g, '').replace(/\/+$/, '') || '/';
    if (!/^\/[A-Za-z0-9/_[\]-]*$/.test(safeRoute)) return null;

    // Nunca transformar rotas de API ou placeholders dinâmicos em link quebrado (404)
    if (safeRoute.startsWith('/api/')) {
      return '/dashboard/developer';
    }
    if (safeRoute.includes('[')) {
      if (safeRoute.includes('ai-studio')) return '/dashboard/ai-studio';
      if (safeRoute.startsWith('/dashboard/products')) return '/dashboard/products';
      if (safeRoute.startsWith('/dashboard/support')) return '/dashboard/support';
      if (safeRoute.startsWith('/p/')) return '/marketplace';
      if (safeRoute.startsWith('/library')) return '/library';
      return '/dashboard';
    }
    if (VALID_STATIC_ROUTES.has(safeRoute)) {
      return safeRoute;
    }
    for (const alias of HALLUCINATED_ROUTE_ALIASES) {
      if (alias.pattern.test(safeRoute)) {
        return alias.target;
      }
    }
    // Rota desconhecida não existente no App Router -> nunca gerar link 404!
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
 * Valida uma lista de actionLinks garantindo que todos os hrefs apontam para rotas reais (ZERO 404).
 * Preserva query strings válidas (ex.: `/dashboard/ai-studio?tab=WHITEBOARD`) quando a rota base é válida.
 */
export function sanitizeActionLinks(
  links: AssistantActionLink[] = []
): AssistantActionLink[] {
  const safe: AssistantActionLink[] = [];
  const seen = new Set<string>();

  for (const link of links) {
    if (!link?.href) continue;
    const [basePath, query] = link.href.split('?');
    const resolvedBase = resolveHotmMentionHref(basePath || '');
    if (!resolvedBase) continue;
    const finalHref =
      query && resolvedBase === basePath ? `${resolvedBase}?${query}` : resolvedBase;
    if (seen.has(finalHref)) continue;
    seen.add(finalHref);
    safe.push({ label: link.label, href: finalHref });
  }

  return safe;
}

/**
 * Extrai automaticamente até 4 links de ação rápida relevantes mencionados no texto do assistente.
 */
export function extractAutoActionLinks(
  text: string,
  existingLinks: AssistantActionLink[] = []
): AssistantActionLink[] {
  const safeExisting = sanitizeActionLinks(existingLinks);
  const seen = new Set<string>(safeExisting.map((l) => l.href));
  const merged: AssistantActionLink[] = [...safeExisting];

  for (const rule of MODULE_RULES) {
    if (merged.length >= 4) break;
    if (!seen.has(rule.href) && rule.pattern.test(text)) {
      seen.add(rule.href);
      merged.push({ label: rule.label, href: rule.href });
    }
  }

  return merged.slice(0, 4);
}
