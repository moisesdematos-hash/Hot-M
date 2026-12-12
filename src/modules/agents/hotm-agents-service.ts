import type { SupabaseClient } from '@supabase/supabase-js';
import { callGroqChatWithFailover } from '@/core/ai/groq-client';

export type HotmAgentId = 'CLOSER_AGENT' | 'GROWTH_AGENT' | 'TUTOR_AGENT' | 'ADMIN_OPS_AGENT';

export interface AgentSkillTrace {
  skill: string;
  status: 'OK' | 'SKIPPED' | 'ERROR';
  summary: string;
}

export interface HotmAgentDefinition {
  id: HotmAgentId;
  name: string;
  emoji: string;
  role: string;
  description: string;
  adminOnly?: boolean;
  skills: string[];
  samplePrompts: string[];
}

export const HOTM_AGENTS_CATALOG: HotmAgentDefinition[] = [
  {
    id: 'CLOSER_AGENT',
    name: 'Agente Closer de Vendas 24/7',
    emoji: '💼',
    role: 'Vendas, Objeções & Cupons Relâmpago',
    description:
      'Consulta o seu catálogo real, cria argumentos de fechamento sob medida e pode gerar cupons de desconto reais para acelerar vendas no WhatsApp.',
    skills: ['search_creator_products', 'create_flash_coupon', 'build_whatsapp_closing_script'],
    samplePrompts: [
      'Crie um roteiro de fechamento no WhatsApp para o meu produto principal com foco em Multicaixa Express.',
      'Quais são os meus produtos com melhor potencial de combo e upsell hoje?',
      'Como responder a um cliente que diz que o preço está alto?',
    ],
  },
  {
    id: 'GROWTH_AGENT',
    name: 'Agente de Crescimento & Analytics',
    emoji: '📈',
    role: 'Conversão, Carrinhos Abandonados & ROI',
    description:
      'Lê as suas vendas reais, pedidos pendentes e produtos sem vendas para montar um plano de ação imediato com links diretos.',
    skills: ['read_creator_sales_metrics', 'scan_pending_orders', 'audit_catalog_readiness'],
    samplePrompts: [
      'Analise os meus números reais e diga os 3 passos mais rápidos para faturar esta semana.',
      'Quais dos meus produtos ainda não têm arquivo digital vinculado para entrega automática?',
      'Monte uma campanha de 7 dias usando Iscas Gratuitas + Combos no Hotplace.',
    ],
  },
  {
    id: 'TUTOR_AGENT',
    name: 'Agente Tutor & Retenção LMS',
    emoji: '🎓',
    role: 'Cursos, Engajamento & Certificação',
    description:
      'Inspeciona os seus cursos e aulas reais no LMS, propõe quizzes de retenção e ajuda a elevar a taxa de conclusão dos alunos.',
    skills: ['inspect_lms_courses', 'generate_retention_quiz', 'design_student_onboarding'],
    samplePrompts: [
      'Audite a estrutura atual dos meus cursos e sugira melhorias de retenção.',
      'Crie um questionário prático de 5 perguntas para aumentar o engajamento dos alunos.',
      'Escreva uma mensagem de boas-vindas automática para novos alunos na Área de Membros.',
    ],
  },
  {
    id: 'ADMIN_OPS_AGENT',
    name: 'Agente Operacional Admin',
    emoji: '🛡️',
    role: 'Liquidez, Saques, Reembolsos & Suporte',
    description:
      'Exclusivo para Administradores: audita em tempo real saques pendentes, reembolsos, tickets abertos e saúde global da HOT-M.',
    adminOnly: true,
    skills: ['audit_pending_withdrawals', 'audit_open_support_tickets', 'platform_health_snapshot'],
    samplePrompts: [
      'Faça um relatório executivo diário da operação da HOT-M agora.',
      'Existem saques pendentes, reembolsos ou chamados de suporte urgentes?',
      'Qual é o estado atual do catálogo, utilizadores e saúde financeira da plataforma?',
    ],
  },
];

export interface RunAgentInput {
  supabase: SupabaseClient;
  userId: string;
  roles: string[];
  agentId: HotmAgentId;
  prompt: string;
  couponAction?: {
    productId: string;
    code: string;
    discountPercent: number;
  };
}

export interface RunAgentOutput {
  agentId: HotmAgentId;
  reply: string;
  mode: 'GROQ_AI' | 'SKILL_SUMMARY_FALLBACK';
  skillsExecuted: AgentSkillTrace[];
  actionResult?: {
    type: string;
    detail: string;
  };
}

export class HotmAgentsService {
  static async runAgent(input: RunAgentInput): Promise<RunAgentOutput> {
    const isAdmin = input.roles.some((r) => r === 'ADMIN' || r === 'SUPER_ADMIN');
    if (input.agentId === 'ADMIN_OPS_AGENT' && !isAdmin) {
      throw new Error('FORBIDDEN: O Agente Operacional é exclusivo para Administradores HOT-M.');
    }

    const skillsExecuted: AgentSkillTrace[] = [];
    const contextFacts: string[] = [];
    let actionResult: RunAgentOutput['actionResult'];

    // =========================================================================
    // 1. EXECUTAR SKILLS REAIS DE ACORDO COM O AGENTE SELECIONADO
    // =========================================================================
    if (input.agentId === 'CLOSER_AGENT') {
      // Skill 1: search_creator_products
      const { data: products } = await input.supabase
        .from('products')
        .select('id, title, slug, status, product_type, offers(prices(amount_minor, currency))')
        .eq('creator_id', input.userId)
        .order('created_at', { ascending: false })
        .limit(12);

      const list = products || [];
      skillsExecuted.push({
        skill: 'search_creator_products',
        status: 'OK',
        summary: `${list.length} produto(s) do produtor consultados no Supabase`,
      });

      if (list.length > 0) {
        const lines = list.map((p) => {
          const offers = (p.offers as Array<{ prices?: Array<{ amount_minor: number; currency: string }> }>) || [];
          const aoa = offers.flatMap((o) => o.prices || []).find((pr) => pr.currency === 'AOA');
          const priceKz = aoa ? `${(Number(aoa.amount_minor) / 100).toLocaleString('pt-AO')} Kz` : 'Preço n/d';
          return `- "${p.title}" (${p.product_type}, ${p.status}, ${priceKz}, link: /p/${p.slug})`;
        });
        contextFacts.push(`PRODUTOS REAIS DO PRODUTOR:\n${lines.join('\n')}`);
      } else {
        contextFacts.push('PRODUTOS REAIS DO PRODUTOR: Nenhum produto cadastrado ainda.');
      }

      // Skill 2 (Opcional / Ação Direta): create_flash_coupon
      if (input.couponAction) {
        const cleanCode = input.couponAction.code
          .toUpperCase()
          .replace(/[^A-Z0-9_-]/g, '')
          .slice(0, 20);
        const pct = Math.min(80, Math.max(5, Math.floor(input.couponAction.discountPercent)));

        const { data: owned } = await input.supabase
          .from('products')
          .select('id, title')
          .eq('id', input.couponAction.productId)
          .eq('creator_id', input.userId)
          .maybeSingle();

        if (owned && cleanCode.length >= 3) {
          const { error: couponErr } = await input.supabase.from('coupons').insert({
            product_id: owned.id,
            creator_id: input.userId,
            code: cleanCode,
            discount_type: 'PERCENTAGE',
            discount_value: pct,
            is_active: true,
          });

          if (!couponErr) {
            skillsExecuted.push({
              skill: 'create_flash_coupon',
              status: 'OK',
              summary: `Cupom real ${cleanCode} (${pct}% OFF) criado para "${owned.title}"`,
            });
            actionResult = {
              type: 'COUPON_CREATED',
              detail: `Cupom ${cleanCode} (${pct}% OFF) ativado no produto "${owned.title}"!`,
            };
            contextFacts.push(`AÇÃO EXECUTADA: Cupom real "${cleanCode}" de ${pct}% criado para "${owned.title}".`);
          } else {
            skillsExecuted.push({
              skill: 'create_flash_coupon',
              status: 'ERROR',
              summary: `Não foi possível criar o cupom (${couponErr.message})`,
            });
          }
        }
      }
    } else if (input.agentId === 'GROWTH_AGENT') {
      // Skill 1: audit_catalog_readiness
      const { data: products } = await input.supabase
        .from('products')
        .select('id, title, slug, status, product_type, asset_file_url')
        .eq('creator_id', input.userId)
        .limit(50);

      const list = products || [];
      const published = list.filter((p) => p.status === 'PUBLISHED');
      const missingAsset = published.filter((p) => p.product_type === 'DIGITAL_DOWNLOAD' && !p.asset_file_url);

      skillsExecuted.push({
        skill: 'audit_catalog_readiness',
        status: 'OK',
        summary: `${published.length} publicados • ${missingAsset.length} e-books sem arquivo vinculado`,
      });

      // Skill 2: read_creator_sales_metrics + scan_pending_orders
      const productIds = list.map((p) => p.id);
      let paidCount = 0;
      let pendingCount = 0;
      let revenueMinor = 0;

      if (productIds.length > 0) {
        const { data: items } = await input.supabase
          .from('order_items')
          .select('unit_amount_minor, quantity, orders!inner(status)')
          .in('product_id', productIds)
          .limit(300);

        for (const row of items || []) {
          const ord = Array.isArray(row.orders) ? row.orders[0] : row.orders;
          if (!ord) continue;
          if (ord.status === 'PAID') {
            paidCount += Number(row.quantity || 1);
            revenueMinor += Number(row.unit_amount_minor || 0) * Number(row.quantity || 1);
          } else if (ord.status === 'PENDING' || ord.status === 'AWAITING_PAYMENT') {
            pendingCount += 1;
          }
        }
      }

      skillsExecuted.push({
        skill: 'read_creator_sales_metrics',
        status: 'OK',
        summary: `${paidCount} vendas pagas • ${(revenueMinor / 100).toLocaleString('pt-AO')} Kz`,
      });
      skillsExecuted.push({
        skill: 'scan_pending_orders',
        status: 'OK',
        summary: `${pendingCount} pedidos pendentes / carrinhos recuperáveis`,
      });

      contextFacts.push(
        `MÉTRICAS REAIS DO PRODUTOR:
- Total de produtos: ${list.length} (${published.length} publicados)
- E-books/Downloads sem arquivo anexado (prontos para botão ⚡ Preparar): ${missingAsset.length} ${
          missingAsset.length > 0 ? `(ex: ${missingAsset.slice(0, 4).map((m) => m.title).join(', ')})` : ''
        }
- Vendas pagas: ${paidCount} | Faturação acumulada: ${(revenueMinor / 100).toLocaleString('pt-AO')} Kz
- Pedidos pendentes / carrinhos abandonados: ${pendingCount}`
      );
    } else if (input.agentId === 'TUTOR_AGENT') {
      const { data: courses } = await input.supabase
        .from('products')
        .select('id, title, slug, product_type, status')
        .eq('creator_id', input.userId)
        .eq('product_type', 'COURSE')
        .limit(15);

      const courseList = courses || [];
      skillsExecuted.push({
        skill: 'inspect_lms_courses',
        status: 'OK',
        summary: `${courseList.length} curso(s) LMS encontrados`,
      });

      contextFacts.push(
        courseList.length > 0
          ? `CURSOS DO PRODUTOR NO LMS:\n${courseList.map((c) => `- "${c.title}" (${c.status})`).join('\n')}`
          : 'CURSOS DO PRODUTOR NO LMS: Nenhum curso em vídeo cadastrado ainda.'
      );
    } else if (input.agentId === 'ADMIN_OPS_AGENT') {
      const [usersRes, prodRes, wdRes, refRes, tickRes] = await Promise.all([
        input.supabase.from('user_profiles').select('id', { count: 'exact', head: true }),
        input.supabase.from('products').select('id', { count: 'exact', head: true }).eq('status', 'PUBLISHED'),
        input.supabase.from('withdrawals').select('id', { count: 'exact', head: true }).eq('status', 'PENDING'),
        input.supabase.from('refunds').select('id', { count: 'exact', head: true }).eq('status', 'PENDING'),
        input.supabase.from('support_tickets').select('id', { count: 'exact', head: true }).in('status', ['OPEN', 'IN_PROGRESS']),
      ]);

      skillsExecuted.push({
        skill: 'platform_health_snapshot',
        status: 'OK',
        summary: `${usersRes.count ?? 0} utilizadores • ${prodRes.count ?? 0} produtos publicados`,
      });
      skillsExecuted.push({
        skill: 'audit_pending_withdrawals',
        status: 'OK',
        summary: `${wdRes.count ?? 0} saques pendentes • ${refRes.count ?? 0} reembolsos pendentes`,
      });
      skillsExecuted.push({
        skill: 'audit_open_support_tickets',
        status: 'OK',
        summary: `${tickRes.count ?? 0} chamados de suporte abertos`,
      });

      contextFacts.push(
        `SNAPSHOT OPERACIONAL REAL DA HOT-M:
- Utilizadores registados: ${usersRes.count ?? 0}
- Produtos publicados no Hotplace: ${prodRes.count ?? 0}
- Saques pendentes de aprovação: ${wdRes.count ?? 0}
- Reembolsos pendentes: ${refRes.count ?? 0}
- Tickets de suporte abertos: ${tickRes.count ?? 0}`
      );
    }

    // =========================================================================
    // 2. SÍNTESE ESTRATÉGICA COM GROQ IA (FAILOVER AUTOMÁTICO)
    // =========================================================================
    const agentMeta = HOTM_AGENTS_CATALOG.find((a) => a.id === input.agentId)!;

    const groqRes = await callGroqChatWithFailover({
      temperature: 0.5,
      maxTokens: 1100,
      messages: [
        {
          role: 'system',
          content: `Você é o **${agentMeta.name}** (${agentMeta.role}) dentro da plataforma **HOT-M** (Angola & CPLP).
Você acabou de executar as suas Skills reais no banco de dados Supabase. Baseie TODA a sua resposta estritamente nos DADOS REAIS fornecidos abaixo (nunca invente números fictícios).
Responda em Português claro, direto, executivo e acionável, usando tópicos curtos e indicando os botões/rotas reais da HOT-M quando útil.`,
        },
        {
          role: 'user',
          content: `DADOS REAIS OBTIDOS PELAS SKILLS:\n${contextFacts.join('\n\n')}\n\nPEDIDO DO UTILIZADOR:\n${input.prompt}`,
        },
      ],
    });

    if (groqRes?.content?.trim()) {
      return {
        agentId: input.agentId,
        reply: groqRes.content.trim(),
        mode: 'GROQ_AI',
        skillsExecuted,
        actionResult,
      };
    }

    // Deterministic fallback grounded strictly in real Skill outputs
    return {
      agentId: input.agentId,
      reply: `**Resumo Direto das Skills Executadas (${agentMeta.name}):**\n\n${contextFacts.join('\n\n')}\n\n> Próximo passo recomendado: utilize os dados reais acima diretamente no seu painel HOT-M.`,
      mode: 'SKILL_SUMMARY_FALLBACK',
      skillsExecuted,
      actionResult,
    };
  }
}
