'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';

interface CommandItem {
  id: string;
  label: string;
  subtitle: string;
  href: string;
  category: string;
  keywords: string;
}

const STATIC_COMMANDS: CommandItem[] = [
  { id: 'dash', label: '🚀 Painel Geral', subtitle: 'Resumo financeiro e atalhos', href: '/dashboard', category: 'Navegação', keywords: 'painel dashboard inicio' },
  { id: 'new-prod', label: '➕ Criar e Publicar Novo Produto', subtitle: 'Cadastrar curso, e-book, SaaS ou combo', href: '/dashboard/products/new', category: 'Acção Rápida', keywords: 'criar produto publicar novo curso ebook' },
  { id: 'products', label: '📦 Meus Produtos & SaaS', subtitle: 'Gerir, publicar, duplicar e partilhar produtos', href: '/dashboard/products', category: 'Navegação', keywords: 'produtos meus publicar editar duplicar' },
  { id: 'ai-studio', label: '✨ Estúdio IA (Project Hub)', subtitle: 'Whiteboard 2.0, eBooks, YouTube → eBook', href: '/dashboard/ai-studio', category: 'Criação IA', keywords: 'estudio ia whiteboard ebook video' },
  { id: 'agents', label: '🤖 Centro de Agentes IA (12)', subtitle: 'Super Agente CEO + 11 especialistas', href: '/dashboard/agents', category: 'Criação IA', keywords: 'agentes super ceo copywriter cfo' },
  { id: 'hotplace', label: '🔥 Hotplace (Vitrine Pública)', subtitle: 'Explorar produtos, combos e iscas grátis', href: '/marketplace', category: 'Navegação', keywords: 'hotplace marketplace loja vitrine' },
  { id: 'finance', label: '💰 Finanças & Carteira (AOA)', subtitle: 'Saldo disponível, pendente e extrato Ledger', href: '/dashboard/finance', category: 'Financeiro', keywords: 'financas carteira saldo extrato kwanza' },
  { id: 'withdraw', label: '💸 Solicitar Saque (Padrão / Express 24h)', subtitle: 'Transferir Kwanzas para IBAN AO06', href: '/dashboard/finance/withdraw', category: 'Financeiro', keywords: 'saque sacar retirar banco iban express' },
  { id: 'billing', label: '💎 Planos PRO / Studio & Créditos IA', subtitle: 'PRO 9.900 Kz, Studio 24.900 Kz e Top-Ups', href: '/dashboard/billing', category: 'Financeiro', keywords: 'planos pro studio creditos recarga billing' },
  { id: 'analytics', label: '📈 Métricas & Analytics Pro', subtitle: 'Gráficos de vendas e conversão', href: '/dashboard/analytics', category: 'Gestão', keywords: 'metricas analytics graficos vendas' },
  { id: 'affiliates', label: '🤝 Programa de Afiliados', subtitle: 'Mercado de afiliação e links /r/', href: '/dashboard/affiliates', category: 'Crescimento', keywords: 'afiliados comissao links' },
  { id: 'automations', label: '⚡ Central de Automações (12 Motores)', subtitle: 'Recuperação, Flash Deals, Licenças, IA, Afiliados e Ads', href: '/dashboard/automations', category: 'Crescimento', keywords: 'automacoes flash deals telegram ia relatorio licencas afiliados' },
  { id: 'recovery', label: '💬 Recuperar Vendas', subtitle: 'Carrinhos abandonados e referências pendentes', href: '/dashboard/recovery', category: 'Crescimento', keywords: 'recuperacao vendas carrinhos whatsapp' },
  { id: 'library', label: '🎓 Minha Biblioteca (LMS)', subtitle: 'Cursos e downloads adquiridos', href: '/library', category: 'Aluno', keywords: 'biblioteca lms cursos aulas downloads' },
  { id: 'leaderboard', label: '🏆 Ranking & XP', subtitle: 'Classificação e metas dos produtores', href: '/dashboard/leaderboard', category: 'Crescimento', keywords: 'ranking xp leaderboard' },
  { id: 'developer', label: '🔌 API & IA (Desenvolvedor)', subtitle: 'Chaves API e Agent Gateway MCP', href: '/dashboard/developer', category: 'Técnico', keywords: 'api developer mcp chaves' },
  { id: 'support', label: '🎧 Suporte & Anunciar na HOT-M', subtitle: 'Chamados, reembolsos e HOT-M Ads', href: '/dashboard/support', category: 'Suporte', keywords: 'suporte ajuda ticket anunciar publicidade' },
  { id: 'admin', label: '🛡️ Painel Admin & Publicidade', subtitle: 'Telemetria, HOT-M Ads, saques e auditoria', href: '/dashboard/admin', category: 'Admin', keywords: 'admin publicidade ads auditoria saques' },
  { id: 'profile', label: '👤 Meu Perfil', subtitle: 'Dados da conta e segurança', href: '/dashboard/profile', category: 'Conta', keywords: 'perfil conta configuracoes' },
];

export const OPEN_COMMAND_PALETTE_EVENT = 'hotm:open-command-palette';

export function GlobalCommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [productCommands, setProductCommands] = useState<CommandItem[]>([]);
  const [loadedProducts, setLoadedProducts] = useState(false);
  const [canViewAdmin, setCanViewAdmin] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    const onCustomOpen = () => setOpen(true);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener(OPEN_COMMAND_PALETTE_EVENT, onCustomOpen);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener(OPEN_COMMAND_PALETTE_EVENT, onCustomOpen);
    };
  }, []);

  useEffect(() => {
    if (!open || loadedProducts) return;
    setLoadedProducts(true);
    fetch('/api/v1/auth/session')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const roles: string[] = Array.isArray(data?.user?.roles) ? data.user.roles : [];
        setCanViewAdmin(
          roles.some((r) => r === 'ADMIN' || r === 'SUPER_ADMIN' || r === 'FINANCE')
        );
      })
      .catch(() => {});
    fetch('/api/v1/products?mine=1')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.products && Array.isArray(data.products)) {
          const items: CommandItem[] = data.products.slice(0, 30).map((p: { id: string; title?: string; status?: string; slug?: string }) => ({
            id: `prod-${p.id}`,
            label: `✏️ ${p.title || 'Produto sem título'}`,
            subtitle: `Estado: ${p.status || 'DRAFT'} • Editar, Preço & Publicar`,
            href: `/dashboard/products/${p.id}/edit`,
            category: 'Meus Produtos',
            keywords: `${p.title || ''} ${p.slug || ''} ${p.status || ''} produto`,
          }));
          setProductCommands(items);
        }
      })
      .catch(() => {});
  }, [open, loadedProducts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const visibleStatic = canViewAdmin
      ? STATIC_COMMANDS
      : STATIC_COMMANDS.filter((item) => item.category !== 'Admin');
    const all = [...visibleStatic, ...productCommands];
    if (!q) return all.slice(0, 14);
    return all
      .filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          item.keywords.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q)
      )
      .slice(0, 14);
  }, [query, productCommands, canViewAdmin]);

  if (!open) return null;

  return (
    <div
      data-hotm-help-ui="true"
      role="dialog"
      aria-modal="true"
      aria-label="Pesquisa Rápida HOT-M (Ctrl+K)"
      onClick={() => setOpen(false)}
      className="fixed inset-0 z-[80] bg-slate-950/65 backdrop-blur-xs flex items-start justify-center pt-[10vh] px-4 print:hidden"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <span className="text-lg">🔍</span>
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Pesquisar aba, acção ou produto... (ex: Publicar, Saque, Estúdio IA)"
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
          />
          <kbd className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono text-slate-500">
            ESC
          </kbd>
        </div>

        <div className="max-h-[55vh] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Nenhum resultado encontrado para &ldquo;{query}&rdquo;.
            </div>
          ) : (
            filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setOpen(false);
                  setQuery('');
                  router.push(item.href);
                }}
                className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-orange-50 dark:hover:bg-slate-800/80 transition"
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {item.label}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {item.subtitle}
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-500 shrink-0">
                  {item.category}
                </span>
              </button>
            ))
          )}
        </div>

        <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-950/70 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500">
          <span>Atalho universal: Ctrl+K (ou ⌘K)</span>
          <span>Clique para abrir</span>
        </div>
      </div>
    </div>
  );
}
