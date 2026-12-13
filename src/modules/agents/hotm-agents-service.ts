import type { SupabaseClient } from '@supabase/supabase-js';
import { callGroqChatWithFailover } from '@/core/ai/groq-client';
import { AffiliateService } from '@/modules/affiliates/affiliate-service';
import { LedgerService } from '@/modules/ledger/ledger-service';

export type HotmAgentId =
  | 'SUPER_CEO_AGENT'
  | 'CLOSER_AGENT'
  | 'RECOVERY_AGENT'
  | 'AFFILIATE_SCOUT_AGENT'
  | 'TRAFFIC_ADS_AGENT'
  | 'CFO_PRICING_AGENT'
  | 'GROWTH_AGENT'
  | 'TUTOR_AGENT'
  | 'ADMIN_OPS_AGENT';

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
    id: 'SUPER_CEO_AGENT',
    name: 'Super Agente CEO (Orquestrador Geral)',
    emoji: '👑',
    role: 'Comando Geral • Coordena os 8 Agentes Especialistas',
    description:
      'Recebe o seu objetivo de negócio, mobiliza automaticamente os agentes especialistas certos (CFO, Tráfego, Recuperação, Closer, Growth, Afiliados e Tutor), cruza os dados reais do Supabase e entrega um Plano Executivo 360° pronto a executar.',
    skills: [
      'orchestrate_specialist_fleet',
      'cross_audit_revenue_and_margins',
      'synthesize_executive_war_plan',
    ],
    samplePrompts: [
      'Quero faturar 500.000 Kz esta semana — mobilize os agentes e monte o plano de guerra completo.',
      'Faça uma auditoria 360° da minha operação HOT-M: catálogo, margens, carrinhos pendentes e tráfego.',
      'Prepare um plano de lançamento relâmpago combinando Closer, Recuperação Multicaixa, Afiliados e Tráfego Pago.',
    ],
  },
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
    id: 'RECOVERY_AGENT',
    name: 'Agente Recuperador Multicaixa',
    emoji: '🔥',
    role: 'Resgate de Referências & Express Pendentes',
    description:
      'Lista pedidos reais pendentes/expirados no Multicaixa Express ou Referência, pode criar cupom de resgate e gera mensagens 1-a-1 para fechar hoje.',
    skills: ['list_unpaid_multicaixa_orders', 'create_recovery_coupon', 'build_whatsapp_recovery_playbook'],
    samplePrompts: [
      'Liste os pedidos pendentes/não pagos nos meus produtos e monte o plano de resgate imediato.',
      'Escreva 3 mensagens curtas de WhatsApp para clientes que geraram Referência Multicaixa e não pagaram.',
      'Monte uma sequência de recuperação de 24h com urgência ética e link direto de pagamento.',
    ],
  },
  {
    id: 'AFFILIATE_SCOUT_AGENT',
    name: 'Agente Caçador de Afiliados',
    emoji: '🤝',
    role: 'Descoberta de Comissões & Links /r/CODIGO',
    description:
      'Pesquisa os programas de afiliados mais lucrativos no HotPlace, afilia-se em 1 clique gerando o seu link /r/CODIGO e cria os textos prontos para divulgar.',
    skills: ['scan_top_affiliate_programs', 'read_my_affiliate_links', 'auto_join_affiliate_program'],
    samplePrompts: [
      'Quais são os 5 produtos com maior comissão em Kwanzas para eu divulgar hoje?',
      'Mostre os meus links de afiliado ativos e escreva posts de WhatsApp e Reels prontos a publicar.',
      'Monte um plano para faturar 100.000 Kz em comissões como afiliado esta semana.',
    ],
  },
  {
    id: 'TRAFFIC_ADS_AGENT',
    name: 'Agente Gestor de Tráfego & Pixels',
    emoji: '🎯',
    role: 'Meta/TikTok Ads, Pixels & ROAS em Kwanzas',
    description:
      'Audita quais produtos já têm Pixel ativo e Página /p/[slug] publicada, calcula CPA máximo seguro e gera pacotes de anúncios para Angola e CPLP.',
    skills: ['audit_pixels_and_sales_pages', 'calculate_roas_cpa_targets', 'generate_angola_ads_pack'],
    samplePrompts: [
      'Audite se os meus produtos já têm Pixel e Página de Vendas prontos para receber tráfego pago.',
      'Calcule quanto devo investir por dia e qual o CPA máximo seguro para os meus produtos.',
      'Crie 3 roteiros de anúncios em vídeo (Reels/TikTok) focados em compra rápida via Multicaixa Express.',
    ],
  },
  {
    id: 'CFO_PRICING_AGENT',
    name: 'Agente CFO de Precificação & Margem',
    emoji: '💰',
    role: 'Lucro Líquido, Splits, Bumps & Combos',
    description:
      'Consulta saldo real na carteira e audita quanto sobra líquido em cada produto após taxa da plataforma, afiliados e cupons, sugerindo Order Bumps.',
    skills: ['read_wallet_balances', 'audit_net_margins_after_splits', 'recommend_bumps_and_bundles'],
    samplePrompts: [
      'Audite a margem líquida real de cada um dos meus produtos descontando taxas, afiliados e cupons.',
      'Tenho algum produto em risco de margem baixa se juntar cupom + comissão de afiliado?',
      'Sugira preços ideais e Order Bumps em Kwanzas para aumentar o meu lucro líquido por venda.',
    ],
  },
  {
    id: 'GROWTH_AGENT',
    name: 'Agente de Crescimento & Analytics',
    emoji: '📈',
    role: 'Conversão, Catálogo & ROI Global',
    description:
      'Lê as suas vendas reais, pedidos pendentes e produtos sem entrega anexada para montar um plano de ação imediato com links diretos.',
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
  affiliateAction?: {
    programId: string;
  };
}

export interface MobilizedSubAgent {
  id: HotmAgentId;
  name: string;
  emoji: string;
  role: string;
}

export interface RunAgentOutput {
  agentId: HotmAgentId;
  reply: string;
  mode: 'GROQ_AI' | 'SKILL_SUMMARY_FALLBACK';
  skillsExecuted: AgentSkillTrace[];
  subAgentsMobilized?: MobilizedSubAgent[];
  actionResult?: {
    type: string;
    detail: string;
  };
}

/**
 * Seleciona automaticamente de 3 a 5 agentes especialistas para o Super Agente CEO
 * com base na intenção do pedido. Nunca mobiliza ADMIN_OPS_AGENT para não-admins.
 */
export function selectCeoSubAgents(prompt: string, isAdmin: boolean): HotmAgentId[] {
  const lower = prompt.toLowerCase();
  const selected: HotmAgentId[] = ['GROWTH_AGENT', 'CFO_PRICING_AGENT'];

  const addIf = (id: HotmAgentId, condition: boolean) => {
    if (condition && !selected.includes(id)) {
      selected.push(id);
    }
  };

  const isBroadMission =
    /360|auditoria|completo|guerra|fatur|lançament|lancament|escalar|crescer|plano/.test(lower);

  if (isAdmin) {
    addIf(
      'ADMIN_OPS_AGENT',
      /admin|plataforma|saque|reembols|ticket|suporte|operaç|operac|saúde|saude|360|auditoria/.test(
        lower
      )
    );
  }

  addIf(
    'RECOVERY_AGENT',
    isBroadMission || /recuper|multicaixa|pendent|aband|resgat|carrinho/.test(lower)
  );
  addIf(
    'TRAFFIC_ADS_AGENT',
    isBroadMission || /tráfego|trafego|ads|meta|tiktok|pixel|roas|cpa|anúncio|anuncio/.test(lower)
  );
  addIf(
    'CLOSER_AGENT',
    isBroadMission || /vend|closer|whatsapp|cupom|objeç|objec|combo|upsell|oferta/.test(lower)
  );
  addIf('AFFILIATE_SCOUT_AGENT', /afiliad|comiss|parceir|indica/.test(lower));
  addIf('TUTOR_AGENT', /curso|aula|aluno|lms|tutor|módulo|modulo|retenç|retenc/.test(lower));

  // Garante sempre uma equipa mínima de 3 especialistas
  if (selected.length < 3) addIf('CLOSER_AGENT', true);
  if (selected.length < 4) addIf('RECOVERY_AGENT', true);

  return selected.slice(0, 5);
}

async function executeFlashCouponSkill(params: {
  supabase: SupabaseClient;
  userId: string;
  skillName: string;
  couponAction: NonNullable<RunAgentInput['couponAction']>;
}): Promise<{
  trace: AgentSkillTrace;
  actionResult?: RunAgentOutput['actionResult'];
  fact?: string;
}> {
  const cleanCode = params.couponAction.code
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 20);
  const pct = Math.min(80, Math.max(5, Math.floor(params.couponAction.discountPercent)));

  const { data: owned } = await params.supabase
    .from('products')
    .select('id, title')
    .eq('id', params.couponAction.productId)
    .eq('creator_id', params.userId)
    .maybeSingle();

  if (!owned || cleanCode.length < 3) {
    return {
      trace: {
        skill: params.skillName,
        status: 'SKIPPED',
        summary: 'Produto não pertence ao produtor ou código inválido',
      },
    };
  }

  const { error: couponErr } = await params.supabase.from('coupons').insert({
    product_id: owned.id,
    creator_id: params.userId,
    code: cleanCode,
    discount_type: 'PERCENTAGE',
    discount_value: pct,
    is_active: true,
  });

  if (couponErr) {
    return {
      trace: {
        skill: params.skillName,
        status: 'ERROR',
        summary: `Não foi possível criar o cupom (${couponErr.message})`,
      },
    };
  }

  return {
    trace: {
      skill: params.skillName,
      status: 'OK',
      summary: `Cupom real ${cleanCode} (${pct}% OFF) criado para "${owned.title}"`,
    },
    actionResult: {
      type: 'COUPON_CREATED',
      detail: `Cupom ${cleanCode} (${pct}% OFF) ativado no produto "${owned.title}"!`,
    },
    fact: `AÇÃO EXECUTADA: Cupom real "${cleanCode}" de ${pct}% criado para "${owned.title}".`,
  };
}

export class HotmAgentsService {
  static async runAgent(input: RunAgentInput): Promise<RunAgentOutput> {
    const isAdmin = input.roles.some((r) => r === 'ADMIN' || r === 'SUPER_ADMIN');
    if (input.agentId === 'ADMIN_OPS_AGENT' && !isAdmin) {
      throw new Error('FORBIDDEN: O Agente Operacional é exclusivo para Administradores HOT-M.');
    }

    if (input.agentId === 'SUPER_CEO_AGENT') {
      return HotmAgentsService.runSuperCeoAgent(input, isAdmin);
    }

    const { skillsExecuted, contextFacts, actionResult } =
      await HotmAgentsService.executeSpecialistSkills(input);

    // =========================================================================
    // 2. SÍNTESE ESTRATÉGICA COM IA (FAILOVER AUTOMÁTICO)
    // =========================================================================
    const agentMeta = HOTM_AGENTS_CATALOG.find((a) => a.id === input.agentId)!;

    const groqRes = await callGroqChatWithFailover({
      temperature: 0.5,
      maxTokens: 1300,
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

    return {
      agentId: input.agentId,
      reply: `**Resumo Direto das Skills Executadas (${agentMeta.name}):**\n\n${contextFacts.join('\n\n')}\n\n> Próximo passo recomendado: utilize os dados reais acima diretamente no seu painel HOT-M.`,
      mode: 'SKILL_SUMMARY_FALLBACK',
      skillsExecuted,
      actionResult,
    };
  }

  private static async runSuperCeoAgent(
    input: RunAgentInput,
    isAdmin: boolean
  ): Promise<RunAgentOutput> {
    const targetIds = selectCeoSubAgents(input.prompt, isAdmin);
    const subAgentsMobilized: MobilizedSubAgent[] = targetIds
      .map((id) => HOTM_AGENTS_CATALOG.find((a) => a.id === id))
      .filter((a): a is HotmAgentDefinition => Boolean(a))
      .map((a) => ({
        id: a.id,
        name: a.name,
        emoji: a.emoji,
        role: a.role,
      }));

    const skillsExecuted: AgentSkillTrace[] = [
      {
        skill: 'orchestrate_specialist_fleet',
        status: 'OK',
        summary: `${subAgentsMobilized.length} especialistas mobilizados: ${subAgentsMobilized
          .map((s) => `${s.emoji} ${s.name.replace(/^Agente\s+/i, '')}`)
          .join(', ')}`,
      },
    ];

    const settled = await Promise.allSettled(
      targetIds.map(async (subId) => {
        const subMeta = HOTM_AGENTS_CATALOG.find((a) => a.id === subId)!;
        const collected = await HotmAgentsService.executeSpecialistSkills({
          ...input,
          agentId: subId,
          // Evita ações mutáveis duplicadas sem confirmação explícita na orquestração
          couponAction: undefined,
          affiliateAction: undefined,
        });
        return { subMeta, collected };
      })
    );

    const dossiers: string[] = [];
    for (const outcome of settled) {
      if (outcome.status === 'fulfilled') {
        const { subMeta, collected } = outcome.value;
        for (const trace of collected.skillsExecuted) {
          skillsExecuted.push({
            skill: `${subMeta.emoji} ${trace.skill}`,
            status: trace.status,
            summary: trace.summary,
          });
        }
        dossiers.push(
          `=== DOSSIÊ ${subMeta.emoji} ${subMeta.name.toUpperCase()} (${subMeta.role}) ===\n${collected.contextFacts.join('\n')}`
        );
      } else {
        skillsExecuted.push({
          skill: 'specialist_dispatch',
          status: 'ERROR',
          summary:
            outcome.reason instanceof Error
              ? outcome.reason.message
              : 'Falha ao consultar agente especialista',
        });
      }
    }

    skillsExecuted.push({
      skill: 'synthesize_executive_war_plan',
      status: 'OK',
      summary: `Consolidação executiva de ${dossiers.length} dossiê(s) reais do Supabase`,
    });

    const groqRes = await callGroqChatWithFailover({
      temperature: 0.45,
      maxTokens: 1800,
      messages: [
        {
          role: 'system',
          content: `Você é o **👑 Super Agente CEO (Orquestrador Geral)** da plataforma **HOT-M** (Angola & CPLP).
Você acabou de mobilizar automaticamente uma força-tarefa de agentes especialistas reais que consultaram o banco de dados Supabase do produtor.
Sua missão é entregar um **Plano Executivo 360°** estruturado em 4 blocos objetivos:
1. **Diagnóstico Executivo (Números Reais)** — o que os agentes encontraram no catálogo, carteira, margens, pedidos pendentes e tráfego.
2. **Gargalos Críticos & Dinheiro na Mesa** — oportunidades imediatas de faturamento (ex: carrinhos Multicaixa pendentes, e-books sem arquivo, margens apertadas, falta de pixel ou boost no Hotplace).
3. **Plano de Ação 72 Horas (Passo a Passo)** — ações concretas ordenadas por impacto financeiro, indicando os botões/rotas reais da HOT-M (/dashboard/products, /dashboard/agents, /dashboard/finance/withdraw, /dashboard/billing, /dashboard/products/[id]/sponsor).
4. **Delegação por Especialista** — 1 comando direto para cada agente mobilizado executar a seguir.

REGRAS: Baseie-se estritamente nos DADOS REAIS dos dossiês abaixo. Nunca invente valores ou vendas fictícias. Responda em Português claro, executivo e focado em Kwanzas (Kz).`,
        },
        {
          role: 'user',
          content: `DOSSIÊS REAIS DOS AGENTES MOBILIZADOS:\n\n${dossiers.join('\n\n')}\n\nOBJETIVO DO PRODUTOR:\n${input.prompt}`,
        },
      ],
    });

    if (groqRes?.content?.trim()) {
      return {
        agentId: 'SUPER_CEO_AGENT',
        reply: groqRes.content.trim(),
        mode: 'GROQ_AI',
        skillsExecuted,
        subAgentsMobilized,
      };
    }

    return {
      agentId: 'SUPER_CEO_AGENT',
      reply: `**👑 Plano Executivo 360° — Super Agente CEO (Resumo Consolidado das Skills)**\n\n**Equipa Mobilizada:** ${subAgentsMobilized
        .map((s) => `${s.emoji} ${s.name}`)
        .join(' • ')}\n\n${dossiers.join(
        '\n\n'
      )}\n\n> **Próximo Passo CEO:** Execute primeiro a recuperação de pedidos pendentes no **Agente Recuperador**, proteja as margens sinalizadas pelo **CFO** e ative tráfego/boost no **Hotplace** para os produtos publicados.`,
      mode: 'SKILL_SUMMARY_FALLBACK',
      skillsExecuted,
      subAgentsMobilized,
    };
  }

  private static async executeSpecialistSkills(input: RunAgentInput): Promise<{
    skillsExecuted: AgentSkillTrace[];
    contextFacts: string[];
    actionResult?: RunAgentOutput['actionResult'];
  }> {
    const skillsExecuted: AgentSkillTrace[] = [];
    const contextFacts: string[] = [];
    let actionResult: RunAgentOutput['actionResult'];

    // =========================================================================
    // 1. EXECUTAR SKILLS REAIS DE ACORDO COM O AGENTE SELECIONADO
    // =========================================================================
    if (input.agentId === 'CLOSER_AGENT') {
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

      if (input.couponAction) {
        const couponOut = await executeFlashCouponSkill({
          supabase: input.supabase,
          userId: input.userId,
          skillName: 'create_flash_coupon',
          couponAction: input.couponAction,
        });
        skillsExecuted.push(couponOut.trace);
        if (couponOut.actionResult) actionResult = couponOut.actionResult;
        if (couponOut.fact) contextFacts.push(couponOut.fact);
      }
    } else if (input.agentId === 'RECOVERY_AGENT') {
      const { data: products } = await input.supabase
        .from('products')
        .select('id, title, slug')
        .eq('creator_id', input.userId)
        .limit(50);

      const prodList = products || [];
      const prodMap = new Map(prodList.map((p) => [p.id, p]));
      const productIds = prodList.map((p) => p.id);

      let pendingOrdersCount = 0;
      let recoverableMinor = 0;
      const pendingDetails: string[] = [];

      if (productIds.length > 0) {
        const { data: items } = await input.supabase
          .from('order_items')
          .select('product_id, unit_amount_minor, quantity, orders!inner(id, status, created_at)')
          .in('product_id', productIds)
          .limit(200);

        for (const row of items || []) {
          const ord = (Array.isArray(row.orders) ? row.orders[0] : row.orders) as
            | { id?: string; status?: string; created_at?: string }
            | undefined;
          if (!ord) continue;
          if (['PENDING', 'AWAITING_PAYMENT', 'EXPIRED'].includes(String(ord.status || ''))) {
            pendingOrdersCount += 1;
            const amountMinor = Number(row.unit_amount_minor || 0) * Number(row.quantity || 1);
            recoverableMinor += amountMinor;
            const prod = prodMap.get(String(row.product_id || ''));
            if (pendingDetails.length < 10) {
              pendingDetails.push(
                `- Pedido ${ord.id ? ord.id.slice(0, 8) : 'n/d'} • Produto: "${prod?.title || 'Produto'}" • Valor: ${(
                  amountMinor / 100
                ).toLocaleString('pt-AO')} Kz • Estado: ${ord.status} • Link direto: ${
                  ord.id ? `/pay/${ord.id}` : `/checkout/direct?product=${row.product_id}`
                }`
              );
            }
          }
        }
      }

      skillsExecuted.push({
        skill: 'list_unpaid_multicaixa_orders',
        status: 'OK',
        summary: `${pendingOrdersCount} pedido(s) recuperáveis • ${(recoverableMinor / 100).toLocaleString('pt-AO')} Kz em aberto`,
      });

      contextFacts.push(
        `RECUPERAÇÃO DE PAGAMENTOS MULTICAIXA / CHECKOUT:
- Produtos monitorizados: ${prodList.length}
- Pedidos pendentes / referências não pagas: ${pendingOrdersCount}
- Receita potencial recuperável imediatamente: ${(recoverableMinor / 100).toLocaleString('pt-AO')} Kz
${pendingDetails.length > 0 ? `Lista dos pedidos mais recentes:\n${pendingDetails.join('\n')}` : 'Nenhum pedido pendente retido neste instante — prepare scripts preventivos para os seus produtos publicados.'}`
      );

      if (input.couponAction) {
        const couponOut = await executeFlashCouponSkill({
          supabase: input.supabase,
          userId: input.userId,
          skillName: 'create_recovery_coupon',
          couponAction: input.couponAction,
        });
        skillsExecuted.push(couponOut.trace);
        if (couponOut.actionResult) actionResult = couponOut.actionResult;
        if (couponOut.fact) contextFacts.push(couponOut.fact);
      }
    } else if (input.agentId === 'AFFILIATE_SCOUT_AGENT') {
      const [{ data: programs }, { data: myLinks }] = await Promise.all([
        input.supabase
          .from('affiliate_programs')
          .select(
            'id, product_id, commission_percentage, cookie_duration_days, is_active, products(id, title, slug, creator_id, offers(prices(amount_minor, currency)))'
          )
          .eq('is_active', true)
          .limit(20),
        input.supabase
          .from('affiliate_links')
          .select('id, code, program_id')
          .eq('affiliate_id', input.userId)
          .limit(25),
      ]);

      const progList = programs || [];
      const linkList = myLinks || [];

      skillsExecuted.push({
        skill: 'scan_top_affiliate_programs',
        status: 'OK',
        summary: `${progList.length} programa(s) de afiliados ativos analisados no HotPlace`,
      });
      skillsExecuted.push({
        skill: 'read_my_affiliate_links',
        status: 'OK',
        summary: `${linkList.length} link(s) de afiliado /r/ já pertencentes à conta`,
      });

      const progLines = progList.slice(0, 12).map((pg) => {
        const prod = (Array.isArray(pg.products) ? pg.products[0] : pg.products) as
          | {
              id?: string;
              title?: string;
              slug?: string;
              creator_id?: string;
              offers?: Array<{ prices?: Array<{ amount_minor: number; currency: string }> }>;
            }
          | undefined;
        const aoa = (prod?.offers || [])
          .flatMap((o) => o.prices || [])
          .find((pr) => pr.currency === 'AOA');
        const priceKz = aoa ? Number(aoa.amount_minor) / 100 : 0;
        const commPct = Number(pg.commission_percentage || 30);
        const estEarn = Math.round((priceKz * commPct) / 100);
        const existingLink = linkList.find((l) => l.program_id === pg.id);
        return `- "${prod?.title || 'Produto HOT-M'}" • Preço: ${priceKz.toLocaleString('pt-AO')} Kz • Comissão: ${commPct}% (~${estEarn.toLocaleString('pt-AO')} Kz/venda) ${
          existingLink ? `• SEU LINK ATIVO: /r/${existingLink.code}` : prod?.creator_id === input.userId ? '• (Produto próprio: /p/' + (prod?.slug || '') + ')' : '• Disponível para afiliação'
        }`;
      });

      contextFacts.push(
        `PROGRAMAS DE AFILIADOS REAIS NA HOT-M:\n${
          progLines.length > 0 ? progLines.join('\n') : 'Nenhum programa ativo listado no momento.'
        }`
      );

      if (input.affiliateAction?.programId) {
        try {
          const affService = new AffiliateService(input.supabase);
          const joined = await affService.joinProgram(input.userId, input.affiliateAction.programId);
          skillsExecuted.push({
            skill: 'auto_join_affiliate_program',
            status: 'OK',
            summary: `Afiliação concluída! Link oficial gerado: /r/${joined.code}`,
          });
          actionResult = {
            type: 'AFFILIATE_LINK_READY',
            detail: `Afiliação concluída com sucesso! Seu link oficial de divulgação: https://hot-m.vercel.app/r/${joined.code}`,
          };
          contextFacts.push(
            `AÇÃO EXECUTADA: Conta afiliada com sucesso! Use obrigatoriamente o link oficial https://hot-m.vercel.app/r/${joined.code} nos textos de divulgação.`
          );
        } catch (affErr: unknown) {
          const errMsg = affErr instanceof Error ? affErr.message : 'Erro ao afiliar-se';
          skillsExecuted.push({
            skill: 'auto_join_affiliate_program',
            status: errMsg.includes('SELF_AFFILIATION') ? 'SKIPPED' : 'ERROR',
            summary: errMsg.includes('SELF_AFFILIATION')
              ? 'Produto pertence à própria conta (use o link direto /p/[slug] com 100% da receita de produtor)'
              : errMsg,
          });
        }
      }
    } else if (input.agentId === 'TRAFFIC_ADS_AGENT') {
      const { data: products } = await input.supabase
        .from('products')
        .select('id, title, slug, status, offers(prices(amount_minor, currency))')
        .eq('creator_id', input.userId)
        .order('created_at', { ascending: false })
        .limit(20);

      const list = products || [];
      const productIds = list.map((p) => p.id);

      let pixelRows: Array<{ product_id?: string; provider?: string; is_active?: boolean }> = [];
      let pageRows: Array<{ product_id?: string; is_published?: boolean }> = [];

      if (productIds.length > 0) {
        const [pixRes, pgRes] = await Promise.all([
          input.supabase
            .from('product_pixels')
            .select('product_id, provider, is_active')
            .in('product_id', productIds)
            .limit(100),
          input.supabase
            .from('sales_pages')
            .select('product_id, is_published')
            .in('product_id', productIds)
            .limit(100),
        ]);
        pixelRows = (pixRes.data as typeof pixelRows) || [];
        pageRows = (pgRes.data as typeof pageRows) || [];
      }

      const activePixelsCount = pixelRows.filter((px) => px.is_active !== false).length;
      const publishedPagesCount = pageRows.filter((pg) => pg.is_published).length;

      skillsExecuted.push({
        skill: 'audit_pixels_and_sales_pages',
        status: 'OK',
        summary: `${list.length} produtos • ${activePixelsCount} pixel(s) ativo(s) • ${publishedPagesCount} página(s) /p/ publicada(s)`,
      });

      const cpaLines = list.slice(0, 10).map((p) => {
        const offers = (p.offers as Array<{ prices?: Array<{ amount_minor: number; currency: string }> }>) || [];
        const aoa = offers.flatMap((o) => o.prices || []).find((pr) => pr.currency === 'AOA');
        const ticketKz = aoa ? Number(aoa.amount_minor) / 100 : 0;
        const maxCpaKz = Math.round(ticketKz * 0.3);
        const dailyTestKz = Math.max(5000, Math.round(ticketKz * 0.5));
        const hasPx = pixelRows.some((px) => px.product_id === p.id && px.is_active !== false);
        const hasPg = pageRows.some((pg) => pg.product_id === p.id && pg.is_published);
        return `- "${p.title}" • Ticket: ${ticketKz.toLocaleString('pt-AO')} Kz • CPA Máx. Seguro (30%): ${maxCpaKz.toLocaleString('pt-AO')} Kz • Orçamento teste diário: ${dailyTestKz.toLocaleString('pt-AO')} Kz • Pixel: ${
          hasPx ? '✅ Ativo' : '⚠️ Em falta (/dashboard/products/' + p.id + '/pixels)'
        } • Página /p/${p.slug}: ${hasPg ? '✅ Publicada' : '⚠️ Em falta'}`;
      });

      skillsExecuted.push({
        skill: 'calculate_roas_cpa_targets',
        status: 'OK',
        summary: `Metas de CPA máximo (ROAS ≥ 3.3x) calculadas para ${cpaLines.length} produto(s)`,
      });

      contextFacts.push(
        `AUDITORIA DE TRÁFEGO PAGO, PIXELS & METAS CPA (ANGOLA / CPLP):\n${
          cpaLines.length > 0 ? cpaLines.join('\n') : 'Nenhum produto registado ainda.'
        }`
      );
    } else if (input.agentId === 'CFO_PRICING_AGENT') {
      const ledger = new LedgerService(input.supabase);
      const aoaBalance = await ledger.getUserBalanceSummary(input.userId, 'AOA').catch(() => null);

      skillsExecuted.push({
        skill: 'read_wallet_balances',
        status: 'OK',
        summary: aoaBalance
          ? `Disponível: ${aoaBalance.availableAmount} AOA • Pendente: ${aoaBalance.pendingAmount} AOA`
          : 'Carteira consultada (0.00 AOA)',
      });

      const { data: products } = await input.supabase
        .from('products')
        .select(
          'id, title, slug, status, offers(prices(amount_minor, currency)), affiliate_programs(commission_percentage, is_active), coupons(code, discount_value, discount_type, is_active)'
        )
        .eq('creator_id', input.userId)
        .order('created_at', { ascending: false })
        .limit(20);

      const list = products || [];
      let tightMarginCount = 0;

      const marginLines = list.slice(0, 12).map((p) => {
        const offers = (p.offers as Array<{ prices?: Array<{ amount_minor: number; currency: string }> }>) || [];
        const aoa = offers.flatMap((o) => o.prices || []).find((pr) => pr.currency === 'AOA');
        const grossKz = aoa ? Number(aoa.amount_minor) / 100 : 0;

        const affRaw = p.affiliate_programs as
          | Array<{ commission_percentage?: number; is_active?: boolean }>
          | { commission_percentage?: number; is_active?: boolean }
          | null;
        const aff = Array.isArray(affRaw) ? affRaw[0] : affRaw;
        const affPct = aff && aff.is_active ? Number(aff.commission_percentage || 0) : 0;

        const coupons =
          (p.coupons as Array<{
            code?: string;
            discount_value?: number;
            discount_type?: string;
            is_active?: boolean;
          }>) || [];
        const maxCouponPct = coupons
          .filter((c) => c.is_active !== false && c.discount_type === 'PERCENTAGE')
          .reduce((mx, c) => Math.max(mx, Number(c.discount_value || 0)), 0);

        const discountedKz = Math.round(grossKz * (1 - maxCouponPct / 100));
        const platformFeeKz = Math.round(discountedKz * 0.1);
        const affiliateCutKz = Math.round((discountedKz * affPct) / 100);
        const netProducerKz = Math.max(0, discountedKz - platformFeeKz - affiliateCutKz);
        const netRatio = grossKz > 0 ? Math.round((netProducerKz / grossKz) * 100) : 100;
        if (grossKz > 0 && netRatio < 45) tightMarginCount += 1;

        return `- "${p.title}" • Bruto: ${grossKz.toLocaleString('pt-AO')} Kz • Afiliado: ${affPct}% • Maior Cupom: ${maxCouponPct}% • Líquido mínimo p/ Produtor: ${netProducerKz.toLocaleString('pt-AO')} Kz (${netRatio}%)${
          grossKz > 0 && netRatio < 45 ? ' ⚠️ MARGEM APERTADA' : ''
        }`;
      });

      skillsExecuted.push({
        skill: 'audit_net_margins_after_splits',
        status: 'OK',
        summary: `${list.length} produto(s) auditados • ${tightMarginCount} alerta(s) de margem apertada`,
      });

      contextFacts.push(
        `RELATÓRIO CFO — CARTEIRA & MARGENS LÍQUIDAS REAIS:
- Saldo disponível p/ saque: ${aoaBalance?.availableAmount || '0.00'} AOA | Ganhos acumulados: ${aoaBalance?.totalEarningsAmount || '0.00'} AOA
- Simulação de pior cenário (Venda com maior cupom ativo + afiliado + 10% taxa HOT-M):
${marginLines.length > 0 ? marginLines.join('\n') : 'Nenhum produto registado ainda.'}`
      );
    } else if (input.agentId === 'GROWTH_AGENT') {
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

    return { skillsExecuted, contextFacts, actionResult };
  }
}
