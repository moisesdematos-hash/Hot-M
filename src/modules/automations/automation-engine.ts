import type { SupabaseClient } from '@supabase/supabase-js';

export type AutomationKey =
  | 'CART_RECOVERY'
  | 'POST_SALE_SEQUENCE'
  | 'LICENSE_EXPIRY_ALERTS'
  | 'AI_LAUNCH_KIT'
  | 'WEEKLY_DIGEST'
  | 'AI_SUPPORT_TRIAGE'
  | 'REALTIME_SALE_ALERT'
  | 'FLASH_DEALS'
  | 'AFFILIATE_TIERS'
  | 'LMS_AUTO_CERTIFICATE'
  | 'ANTI_ABUSE_RADAR'
  | 'ADS_AUTO_MANAGE';

export interface AutomationRulesConfig {
  creator_id: string;
  cart_recovery_enabled: boolean;
  cart_recovery_coupon_pct: number;
  post_sale_sequence_enabled: boolean;
  license_expiry_alerts_enabled: boolean;
  ai_launch_kit_enabled: boolean;
  weekly_digest_enabled: boolean;
  ai_support_triage_enabled: boolean;
  realtime_sale_alert_enabled: boolean;
  telegram_bot_token: string | null;
  telegram_chat_id: string | null;
  whatsapp_alert_phone: string | null;
  flash_deals_enabled: boolean;
  affiliate_tiers_enabled: boolean;
  lms_auto_certificate_enabled: boolean;
  anti_abuse_radar_enabled: boolean;
  ads_auto_manage_enabled: boolean;
}

export interface AffiliateTierConfig {
  creator_id: string;
  bronze_min_sales: number;
  bronze_pct: number;
  silver_min_sales: number;
  silver_pct: number;
  gold_min_sales: number;
  gold_pct: number;
}

export interface AutomationRunResult {
  automationKey: AutomationKey;
  status: 'SUCCESS' | 'WARNING' | 'ERROR';
  itemsProcessed: number;
  summary: string;
  details?: Record<string, unknown>;
}

const DEFAULT_RULES = (creatorId: string): AutomationRulesConfig => ({
  creator_id: creatorId,
  cart_recovery_enabled: true,
  cart_recovery_coupon_pct: 10,
  post_sale_sequence_enabled: true,
  license_expiry_alerts_enabled: true,
  ai_launch_kit_enabled: true,
  weekly_digest_enabled: true,
  ai_support_triage_enabled: true,
  realtime_sale_alert_enabled: true,
  telegram_bot_token: null,
  telegram_chat_id: null,
  whatsapp_alert_phone: null,
  flash_deals_enabled: true,
  affiliate_tiers_enabled: true,
  lms_auto_certificate_enabled: true,
  anti_abuse_radar_enabled: true,
  ads_auto_manage_enabled: true,
});

const DEFAULT_TIERS = (creatorId: string): AffiliateTierConfig => ({
  creator_id: creatorId,
  bronze_min_sales: 0,
  bronze_pct: 30,
  silver_min_sales: 10,
  silver_pct: 40,
  gold_min_sales: 25,
  gold_pct: 50,
});

export class AutomationEngine {
  private client: SupabaseClient;

  constructor(client: SupabaseClient) {
    this.client = client;
  }

  async getRules(creatorId: string): Promise<AutomationRulesConfig> {
    const { data } = await this.client
      .from('automation_rules')
      .select('*')
      .eq('creator_id', creatorId)
      .maybeSingle();

    if (!data) return DEFAULT_RULES(creatorId);
    return { ...DEFAULT_RULES(creatorId), ...(data as Partial<AutomationRulesConfig>) };
  }

  async saveRules(
    creatorId: string,
    patch: Partial<AutomationRulesConfig>
  ): Promise<AutomationRulesConfig> {
    const current = await this.getRules(creatorId);
    const merged: AutomationRulesConfig = {
      ...current,
      ...patch,
      creator_id: creatorId,
    };

    const { data, error } = await this.client
      .from('automation_rules')
      .upsert(
        {
          ...merged,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'creator_id' }
      )
      .select('*')
      .single();

    if (error) {
      throw new Error(error.message);
    }
    return data as AutomationRulesConfig;
  }

  async getAffiliateTiers(creatorId: string): Promise<AffiliateTierConfig> {
    const { data } = await this.client
      .from('affiliate_tier_rules')
      .select('*')
      .eq('creator_id', creatorId)
      .maybeSingle();

    if (!data) return DEFAULT_TIERS(creatorId);
    return { ...DEFAULT_TIERS(creatorId), ...(data as Partial<AffiliateTierConfig>) };
  }

  async saveAffiliateTiers(
    creatorId: string,
    patch: Partial<AffiliateTierConfig>
  ): Promise<AffiliateTierConfig> {
    const current = await this.getAffiliateTiers(creatorId);
    const merged: AffiliateTierConfig = {
      ...current,
      ...patch,
      creator_id: creatorId,
    };
    const { data, error } = await this.client
      .from('affiliate_tier_rules')
      .upsert(
        { ...merged, updated_at: new Date().toISOString() },
        { onConflict: 'creator_id' }
      )
      .select('*')
      .single();

    if (error) throw new Error(error.message);
    return data as AffiliateTierConfig;
  }

  async logRun(creatorId: string, result: AutomationRunResult): Promise<void> {
    try {
      await this.client.from('automation_runs').insert({
        creator_id: creatorId,
        automation_key: result.automationKey,
        status: result.status,
        items_processed: result.itemsProcessed,
        summary: result.summary,
        payload: result.details ?? {},
      });
    } catch {
      // Non-blocking if automation_runs table hasn't been migrated yet
    }
  }

  private async createNotification(userId: string, title: string, message: string, link?: string) {
    try {
      await this.client.from('notifications').insert({
        user_id: userId,
        type: 'AUTOMATION',
        title,
        message,
        link: link ?? '/dashboard/automations',
        is_read: false,
      });
    } catch {
      // Ignore notification schema edge cases
    }
  }

  // ==========================================================================
  // #1 — Recuperação Automática de Carrinho & Referências Multicaixa Expiradas
  // ==========================================================================
  async runCartRecovery(creatorId: string): Promise<AutomationRunResult> {
    const rules = await this.getRules(creatorId);
    const { data: myProducts } = await this.client
      .from('products')
      .select('id, title, slug')
      .eq('creator_id', creatorId);

    const productIds = (myProducts ?? []).map((p) => String(p.id));
    if (productIds.length === 0) {
      const res: AutomationRunResult = {
        automationKey: 'CART_RECOVERY',
        status: 'SUCCESS',
        itemsProcessed: 0,
        summary: 'Nenhum produto encontrado para monitorizar carrinhos abandonados.',
      };
      await this.logRun(creatorId, res);
      return res;
    }

    const thirtyMinAgo = new Date(Date.now() - 30 * 60 * 1000).toISOString();
    const { data: pendingItems } = await this.client
      .from('order_items')
      .select('order_id, product_id, orders!inner(id, buyer_id, status, total_amount_minor, currency, created_at)')
      .in('product_id', productIds)
      .limit(50);

    const abandoned: Array<{ orderId: string; buyerId: string; amountAoa: number; productTitle: string; whatsappMessage: string }> = [];
    const seenOrders = new Set<string>();

    for (const row of pendingItems ?? []) {
      const ord = row.orders as unknown as {
        id: string;
        buyer_id: string;
        status: string;
        total_amount_minor: number;
        currency: string;
        created_at: string;
      } | null;
      if (!ord || seenOrders.has(ord.id)) continue;
      if (!['PENDING', 'CREATED', 'EXPIRED'].includes(ord.status)) continue;
      if (ord.created_at > thirtyMinAgo) continue;

      seenOrders.add(ord.id);
      const prod = (myProducts ?? []).find((p) => p.id === row.product_id);
      const amountAoa = Math.round(Number(ord.total_amount_minor || 0) / 100);
      const couponHint =
        rules.cart_recovery_coupon_pct > 0
          ? ` Use o cupão VOLTA${rules.cart_recovery_coupon_pct} para ${rules.cart_recovery_coupon_pct}% OFF!`
          : '';
      const msg = `Olá! O seu pedido de "${prod?.title || 'Produto HOT-M'}" (${amountAoa.toLocaleString('pt-AO')} Kz) ainda aguarda conclusão.${couponHint} Conclua em: https://hot-m.vercel.app/pay/${ord.id}`;

      await this.createNotification(
        ord.buyer_id,
        '🛒 O seu pedido ainda está reservado!',
        msg,
        `/pay/${ord.id}`
      );

      abandoned.push({
        orderId: ord.id,
        buyerId: ord.buyer_id,
        amountAoa,
        productTitle: prod?.title || 'Produto',
        whatsappMessage: msg,
      });
    }

    const res: AutomationRunResult = {
      automationKey: 'CART_RECOVERY',
      status: 'SUCCESS',
      itemsProcessed: abandoned.length,
      summary:
        abandoned.length > 0
          ? `${abandoned.length} carrinho(s) abandonado(s) notificado(s) com link de recuperação e incentivo de ${rules.cart_recovery_coupon_pct}% OFF.`
          : 'Nenhum carrinho abandonado (>30 min) pendente neste momento.',
      details: { abandoned: abandoned.slice(0, 10) },
    };
    await this.logRun(creatorId, res);
    return res;
  }

  // ==========================================================================
  // #2 — Sequência Automática Pós-Venda (Dia 0, Dia 3 Avaliação, Dia 7 Upsell)
  // ==========================================================================
  async runPostSaleSequence(creatorId: string): Promise<AutomationRunResult> {
    const { data: myProducts } = await this.client
      .from('products')
      .select('id, title, slug')
      .eq('creator_id', creatorId)
      .eq('status', 'PUBLISHED');

    const productIds = (myProducts ?? []).map((p) => String(p.id));
    if (productIds.length === 0) {
      const res: AutomationRunResult = {
        automationKey: 'POST_SALE_SEQUENCE',
        status: 'SUCCESS',
        itemsProcessed: 0,
        summary: 'Nenhum produto publicado encontrado para sequência pós-venda.',
      };
      await this.logRun(creatorId, res);
      return res;
    }

    const { data: paidItems } = await this.client
      .from('order_items')
      .select('order_id, product_id, orders!inner(id, buyer_id, status, created_at)')
      .in('product_id', productIds)
      .limit(60);

    let day3Prompts = 0;
    let day7Upsells = 0;
    const now = Date.now();

    for (const row of paidItems ?? []) {
      const ord = row.orders as unknown as {
        id: string;
        buyer_id: string;
        status: string;
        created_at: string;
      } | null;
      if (!ord || ord.status !== 'PAID') continue;

      const ageDays = (now - new Date(ord.created_at).getTime()) / (1000 * 60 * 60 * 24);
      const prod = (myProducts ?? []).find((p) => p.id === row.product_id);

      if (ageDays >= 2.5 && ageDays <= 4.5) {
        day3Prompts += 1;
        await this.createNotification(
          ord.buyer_id,
          '⭐ Como está a ser a sua experiência?',
          `Avalie "${prod?.title || 'o seu produto'}" no Hotplace e ajude outros clientes!`,
          prod?.slug ? `/p/${prod.slug}` : '/library'
        );
      } else if (ageDays >= 6.5 && ageDays <= 8.5) {
        const upsell = (myProducts ?? []).find((p) => p.id !== row.product_id);
        if (upsell) {
          day7Upsells += 1;
          await this.createNotification(
            ord.buyer_id,
            '🎁 Recomendação exclusiva para si',
            `Quem comprou "${prod?.title}" também adorou "${upsell.title}". Veja agora no Hotplace!`,
            `/p/${upsell.slug}`
          );
        }
      }
    }

    const total = day3Prompts + day7Upsells;
    const res: AutomationRunResult = {
      automationKey: 'POST_SALE_SEQUENCE',
      status: 'SUCCESS',
      itemsProcessed: total,
      summary:
        total > 0
          ? `Enviados ${day3Prompts} pedido(s) de avaliação (Dia 3) e ${day7Upsells} recomendação(ões) de Upsell (Dia 7).`
          : 'Sequência pós-venda verificada — nenhum comprador na janela exacta do Dia 3 ou Dia 7 agora.',
      details: { day3Prompts, day7Upsells },
    };
    await this.logRun(creatorId, res);
    return res;
  }

  // ==========================================================================
  // #3 — Alertas Automáticos de Expiração de Licenças SaaS & Assinaturas
  // ==========================================================================
  async runLicenseExpirySweep(creatorId: string): Promise<AutomationRunResult> {
    const { data: licenses } = await this.client
      .from('saas_licenses')
      .select('id, license_key, buyer_id, buyer_email, plan_name, status, expires_at')
      .eq('creator_id', creatorId)
      .eq('status', 'ACTIVE')
      .not('expires_at', 'is', null);

    let expiredMarked = 0;
    let expiringSoonNotified = 0;
    const now = Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

    for (const lic of licenses ?? []) {
      const expMs = new Date(String(lic.expires_at)).getTime();
      if (expMs <= now) {
        await this.client
          .from('saas_licenses')
          .update({ status: 'EXPIRED', updated_at: new Date().toISOString() })
          .eq('id', lic.id);
        expiredMarked += 1;
        if (lic.buyer_id) {
          await this.createNotification(
            String(lic.buyer_id),
            '⏰ A sua licença SaaS expirou',
            `A chave ${lic.license_key} (${lic.plan_name}) expirou. Renove agora no Hotplace para restaurar o acesso.`,
            '/library'
          );
        }
      } else if (expMs - now <= sevenDaysMs) {
        const daysLeft = Math.max(1, Math.ceil((expMs - now) / (1000 * 60 * 60 * 24)));
        expiringSoonNotified += 1;
        if (lic.buyer_id) {
          await this.createNotification(
            String(lic.buyer_id),
            `⚠️ Licença expira em ${daysLeft} dia(s)`,
            `A sua chave ${lic.license_key} (${lic.plan_name}) expira em breve. Renove antecipadamente para não interromper o serviço.`,
            '/library'
          );
        }
      }
    }

    const total = expiredMarked + expiringSoonNotified;
    const res: AutomationRunResult = {
      automationKey: 'LICENSE_EXPIRY_ALERTS',
      status: 'SUCCESS',
      itemsProcessed: total,
      summary: `Verificação concluída: ${expiredMarked} licença(s) expirada(s) actualizada(s) e ${expiringSoonNotified} aviso(s) de renovação enviados.`,
      details: { expiredMarked, expiringSoonNotified },
    };
    await this.logRun(creatorId, res);
    return res;
  }

  // ==========================================================================
  // #4 — Kit de Lançamento Automático por IA (WhatsApp, Instagram, Facebook, Afiliados)
  // ==========================================================================
  async generateAiLaunchKit(creatorId: string, productId?: string): Promise<AutomationRunResult> {
    let query = this.client
      .from('products')
      .select('id, title, slug, description, product_type')
      .eq('creator_id', creatorId)
      .order('created_at', { ascending: false })
      .limit(1);

    if (productId) {
      query = this.client
        .from('products')
        .select('id, title, slug, description, product_type')
        .eq('id', productId)
        .eq('creator_id', creatorId)
        .limit(1);
    }

    const { data: products } = await query;
    const product = products?.[0];

    if (!product) {
      const res: AutomationRunResult = {
        automationKey: 'AI_LAUNCH_KIT',
        status: 'WARNING',
        itemsProcessed: 0,
        summary: 'Crie primeiro um produto para gerar o Kit de Lançamento IA.',
      };
      await this.logRun(creatorId, res);
      return res;
    }

    const productUrl = `https://hot-m.vercel.app/p/${product.slug}`;
    const desc = (product.description || 'Solução digital profissional disponível na HOT-M Angola.').slice(0, 260);

    let kit = {
      whatsappStatus: `🚀 ACABOU DE SAIR! "${product.title}" já está disponível no Hotplace HOT-M!\n\n${desc}\n\n✅ Pagamento rápido via Multicaixa Express / Transferência em Kwanzas\n👉 Garante já o teu acesso: ${productUrl}`,
      instagramCaption: `🔥 Lançamento Oficial: ${product.title}\n\n${desc}\n\n💡 Acesso imediato + garantia de entrega segura na HOT-M Angola.\n🔗 Link na bio ou acede directamente em: ${productUrl}\n\n#HOTM #AngolaDigital #EmpreendedorismoAngola #SaaS #Infoprodutos`,
      facebookPost: `📢 Novidade para empreendedores e criadores em Angola e CPLP!\n\nApresentamos "${product.title}" — ${desc}\n\n💳 Pague em Kwanzas (AOA) com entrega automática na hora.\n👇 Clique aqui para ver os detalhes completos:\n${productUrl}`,
      affiliateKit: `🤝 SCRIPT PRONTO PARA AFILIADOS (30% COMISSÃO)\n\n"Olá! Testei o ${product.title} na HOT-M e recomendo imenso para quem quer resultados rápidos. Dá uma vista de olhos aqui pelo meu link: [COLA O TEU LINK DE AFILIADO]"`,
    };

    // Enriquecimento opcional com Groq AI se chave disponível
    const groqKey = process.env.GROQ_API_KEY;
    if (groqKey) {
      try {
        const aiRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${groqKey}`,
          },
          body: JSON.stringify({
            model: 'llama-3.3-70b-versatile',
            temperature: 0.7,
            response_format: { type: 'json_object' },
            messages: [
              {
                role: 'system',
                content:
                  'És um especialista sénior em marketing digital para Angola e CPLP. Devolve APENAS um JSON com as chaves: whatsappStatus, instagramCaption, facebookPost, affiliateKit (todos em Português fluente, persuasivos, mencionando pagamento em Kwanzas/Multicaixa e o URL fornecido).',
              },
              {
                role: 'user',
                content: `Produto: ${product.title}\nFormato: ${product.product_type}\nDescrição: ${desc}\nURL: ${productUrl}`,
              },
            ],
          }),
        });
        if (aiRes.ok) {
          const aiJson = await aiRes.json();
          const content = aiJson?.choices?.[0]?.message?.content;
          if (typeof content === 'string') {
            const parsed = JSON.parse(content);
            if (parsed.whatsappStatus && parsed.instagramCaption && parsed.facebookPost && parsed.affiliateKit) {
              kit = parsed;
            }
          }
        }
      } catch {
        // Fallback determinístico já pronto acima
      }
    }

    const res: AutomationRunResult = {
      automationKey: 'AI_LAUNCH_KIT',
      status: 'SUCCESS',
      itemsProcessed: 4,
      summary: `Kit de Lançamento IA gerado para "${product.title}" (WhatsApp, Instagram, Facebook + Script de Afiliados).`,
      details: { productId: product.id, productTitle: product.title, productUrl, kit },
    };
    await this.logRun(creatorId, res);
    return res;
  }

  // ==========================================================================
  // #5 — Resumo Semanal Automático de Performance (Criador & Admin)
  // ==========================================================================
  async generateWeeklyDigest(creatorId: string): Promise<AutomationRunResult> {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const { data: myProducts } = await this.client
      .from('products')
      .select('id, title, status')
      .eq('creator_id', creatorId);

    const productIds = (myProducts ?? []).map((p) => String(p.id));
    const publishedCount = (myProducts ?? []).filter((p) => p.status === 'PUBLISHED').length;

    let weeklySalesCount = 0;
    let weeklyRevenueAoa = 0;

    if (productIds.length > 0) {
      const { data: items } = await this.client
        .from('order_items')
        .select('unit_price_minor, orders!inner(status, created_at)')
        .in('product_id', productIds);

      for (const it of items ?? []) {
        const ord = it.orders as unknown as { status: string; created_at: string } | null;
        if (ord && ord.status === 'PAID' && ord.created_at >= sevenDaysAgo) {
          weeklySalesCount += 1;
          weeklyRevenueAoa += Math.round(Number(it.unit_price_minor || 0) / 100);
        }
      }
    }

    const { count: activeLicenses } = await this.client
      .from('saas_licenses')
      .select('id', { count: 'exact', head: true })
      .eq('creator_id', creatorId)
      .eq('status', 'ACTIVE');

    const recommendations = [
      weeklySalesCount === 0
        ? 'Active uma Promoção Relâmpago (Flash Deal) de 15% por 48h e partilhe o Kit WhatsApp gerado pela IA.'
        : `Mantenha o ritmo das ${weeklySalesCount} vendas desta semana activando a Sequência Pós-Venda (Dia 3) para recolher avaliações 5⭐.`,
      publishedCount < 2
        ? 'Crie um produto complementar (ex.: E-book ou Consultoria) para activar o Upsell automático do Dia 7.'
        : 'Configure Níveis Progressivos de Afiliados (30% → 40% → 50%) para atrair vendedores activos no Hotplace.',
      'Use o Motor de Licenças SaaS + Recuperação de Carrinho para converter referências Multicaixa pendentes em vendas confirmadas.',
    ];

    const summary = `Últimos 7 dias: ${weeklySalesCount} venda(s) • ${weeklyRevenueAoa.toLocaleString('pt-AO')} Kz • ${publishedCount} produto(s) publicado(s) • ${activeLicenses ?? 0} licença(s) activa(s).`;

    await this.createNotification(
      creatorId,
      '📊 Resumo Semanal HOT-M pronto!',
      summary,
      '/dashboard/automations'
    );

    const res: AutomationRunResult = {
      automationKey: 'WEEKLY_DIGEST',
      status: 'SUCCESS',
      itemsProcessed: 1,
      summary,
      details: {
        weeklySalesCount,
        weeklyRevenueAoa,
        publishedCount,
        activeLicenses: activeLicenses ?? 0,
        recommendations,
      },
    };
    await this.logRun(creatorId, res);
    return res;
  }

  // ==========================================================================
  // #6 — Triagem Automática de Suporte Nível 1 com IA
  // ==========================================================================
  async runSupportAiTriage(creatorId: string): Promise<AutomationRunResult> {
    const { data: tickets } = await this.client
      .from('support_tickets')
      .select('id, user_id, subject, description, status')
      .in('status', ['OPEN', 'IN_PROGRESS'])
      .limit(20);

    let triaged = 0;
    const actions: Array<{ ticketId: string; subject: string; reply: string }> = [];

    for (const t of tickets ?? []) {
      const text = `${t.subject || ''} ${t.description || ''}`.toLowerCase();
      let autoReply: string | null = null;

      if (text.includes('licen') || text.includes('chave') || text.includes('ativar')) {
        const { data: lics } = await this.client
          .from('saas_licenses')
          .select('license_key, status')
          .eq('buyer_id', t.user_id)
          .limit(3);

        const keys = (lics ?? []).map((l) => `${l.license_key} (${l.status})`).join(', ');
        autoReply = keys
          ? `🤖 Assistente HOT-M: Encontrámos a(s) sua(s) chave(s) de licença: ${keys}. Também pode copiá-la(s) a qualquer momento em https://hot-m.vercel.app/library.`
          : '🤖 Assistente HOT-M: A sua chave de licença aparece automaticamente em https://hot-m.vercel.app/library assim que o pagamento é confirmado. Um agente humano irá verificar o seu pedido caso já tenha pago.';
      } else if (text.includes('acesso') || text.includes('baixar') || text.includes('download') || text.includes('curso')) {
        autoReply =
          '🤖 Assistente HOT-M: Todos os seus produtos, cursos e links de acesso ficam disponíveis imediatamente após a confirmação do pagamento na sua Biblioteca: https://hot-m.vercel.app/library.';
      } else if (text.includes('reembolso') || text.includes('devol')) {
        autoReply =
          '🤖 Assistente HOT-M: Recebemos o seu pedido de apoio sobre reembolso. A nossa equipa financeira já foi sinalizada e responderá com prioridade máxima.';
      }

      if (autoReply) {
        triaged += 1;
        await this.createNotification(String(t.user_id), `🎧 Resposta automática: ${t.subject}`, autoReply, `/dashboard/support/${t.id}`);
        actions.push({ ticketId: String(t.id), subject: String(t.subject || ''), reply: autoReply });
      }
    }

    const res: AutomationRunResult = {
      automationKey: 'AI_SUPPORT_TRIAGE',
      status: 'SUCCESS',
      itemsProcessed: triaged,
      summary:
        triaged > 0
          ? `${triaged} ticket(s) de suporte respondido(s) automaticamente pela IA Nível 1.`
          : 'Nenhum ticket aberto a aguardar triagem automática Nível 1.',
      details: { actions },
    };
    await this.logRun(creatorId, res);
    return res;
  }

  // ==========================================================================
  // #7 — Alerta Instantâneo de Venda (In-App + Telegram Bot + WhatsApp Link)
  // ==========================================================================
  async dispatchSaleAlert(params: {
    creatorId: string;
    productTitle: string;
    amountAoa: number;
    orderId: string;
    isTest?: boolean;
  }): Promise<AutomationRunResult> {
    const rules = await this.getRules(params.creatorId);
    const title = params.isTest ? '🔔 Teste de Alerta de Venda HOT-M' : '💰 Nova Venda Confirmada!';
    const text = `${title}\nProduto: ${params.productTitle}\nValor: ${params.amountAoa.toLocaleString('pt-AO')} Kz\nPedido: #${params.orderId.slice(0, 8)}`;

    await this.createNotification(params.creatorId, title, text, '/dashboard/finance');

    let telegramSent = false;
    if (rules.telegram_bot_token && rules.telegram_chat_id) {
      try {
        const tgRes = await fetch(
          `https://api.telegram.org/bot${encodeURIComponent(rules.telegram_bot_token)}/sendMessage`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chat_id: rules.telegram_chat_id,
              text,
            }),
          }
        );
        telegramSent = tgRes.ok;
      } catch {
        telegramSent = false;
      }
    }

    const whatsappUrl = rules.whatsapp_alert_phone
      ? `https://wa.me/${rules.whatsapp_alert_phone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`
      : null;

    const res: AutomationRunResult = {
      automationKey: 'REALTIME_SALE_ALERT',
      status: 'SUCCESS',
      itemsProcessed: 1,
      summary: telegramSent
        ? `Alerta enviado na HOT-M e entregue no Telegram (${params.amountAoa.toLocaleString('pt-AO')} Kz).`
        : `Alerta instantâneo enviado na HOT-M (${params.amountAoa.toLocaleString('pt-AO')} Kz). Configure o Bot Telegram para push externo.`,
      details: { telegramSent, whatsappUrl },
    };
    await this.logRun(params.creatorId, res);
    return res;
  }

  // ==========================================================================
  // #8 — Promoções Relâmpago Agendadas (Flash Deals Automáticos)
  // ==========================================================================
  async syncFlashDeals(creatorId: string): Promise<AutomationRunResult> {
    const { data: deals } = await this.client
      .from('flash_deal_schedules')
      .select('*')
      .eq('creator_id', creatorId)
      .in('status', ['SCHEDULED', 'ACTIVE']);

    const now = Date.now();
    let activated = 0;
    let ended = 0;

    for (const deal of deals ?? []) {
      const startMs = new Date(String(deal.starts_at)).getTime();
      const endMs = new Date(String(deal.ends_at)).getTime();

      if (deal.status === 'SCHEDULED' && now >= startMs && now < endMs) {
        await this.client
          .from('flash_deal_schedules')
          .update({ status: 'ACTIVE', updated_at: new Date().toISOString() })
          .eq('id', deal.id);

        // Activa ou cria o cupão promocional correspondente
        try {
          await this.client.from('coupons').upsert(
            {
              product_id: deal.product_id,
              code: String(deal.coupon_code).toUpperCase(),
              discount_type: 'PERCENTAGE',
              discount_value: Number(deal.discount_percent),
              is_active: true,
              expires_at: deal.ends_at,
            },
            { onConflict: 'product_id,code' }
          );
        } catch {
          // Ignore if coupons unique constraint differs
        }
        activated += 1;
      } else if (now >= endMs) {
        await this.client
          .from('flash_deal_schedules')
          .update({ status: 'ENDED', updated_at: new Date().toISOString() })
          .eq('id', deal.id);

        try {
          await this.client
            .from('coupons')
            .update({ is_active: false })
            .eq('product_id', deal.product_id)
            .eq('code', String(deal.coupon_code).toUpperCase());
        } catch {
          // Ignore
        }
        ended += 1;
      }
    }

    const res: AutomationRunResult = {
      automationKey: 'FLASH_DEALS',
      status: 'SUCCESS',
      itemsProcessed: activated + ended,
      summary: `Flash Deals sincronizados: ${activated} promoção(ões) activada(s) e ${ended} encerrada(s) automaticamente.`,
      details: { activated, ended, totalTracked: (deals ?? []).length },
    };
    await this.logRun(creatorId, res);
    return res;
  }

  // ==========================================================================
  // #9 — Comissões Progressivas Automáticas para Afiliados (Bronze → Prata → Ouro)
  // ==========================================================================
  async syncAffiliateTiers(creatorId: string): Promise<AutomationRunResult> {
    const tiers = await this.getAffiliateTiers(creatorId);
    const { data: myProducts } = await this.client
      .from('products')
      .select('id')
      .eq('creator_id', creatorId);

    const productIds = (myProducts ?? []).map((p) => String(p.id));
    if (productIds.length === 0) {
      const res: AutomationRunResult = {
        automationKey: 'AFFILIATE_TIERS',
        status: 'SUCCESS',
        itemsProcessed: 0,
        summary: 'Nenhum produto encontrado para calcular níveis de afiliados.',
      };
      await this.logRun(creatorId, res);
      return res;
    }

    const { data: paidAffOrders } = await this.client
      .from('orders')
      .select('affiliate_id')
      .eq('status', 'PAID')
      .not('affiliate_id', 'is', null);

    const salesByAffiliate = new Map<string, number>();
    for (const o of paidAffOrders ?? []) {
      const affId = String(o.affiliate_id);
      salesByAffiliate.set(affId, (salesByAffiliate.get(affId) ?? 0) + 1);
    }

    const promotions: Array<{ affiliateId: string; sales: number; tier: string; commissionPct: number }> = [];
    for (const [affiliateId, sales] of salesByAffiliate.entries()) {
      const tier =
        sales >= tiers.gold_min_sales
          ? { name: 'OURO', pct: tiers.gold_pct }
          : sales >= tiers.silver_min_sales
          ? { name: 'PRATA', pct: tiers.silver_pct }
          : { name: 'BRONZE', pct: tiers.bronze_pct };

      if (tier.name !== 'BRONZE') {
        promotions.push({ affiliateId, sales, tier: tier.name, commissionPct: tier.pct });
        await this.createNotification(
          affiliateId,
          `🏆 Parabéns! Nível Afiliado ${tier.name} (${tier.pct}%)`,
          `Atingiu ${sales} vendas confirmadas e subiu automaticamente para o nível ${tier.name} com ${tier.pct}% de comissão!`,
          '/dashboard/affiliates'
        );
      }
    }

    const res: AutomationRunResult = {
      automationKey: 'AFFILIATE_TIERS',
      status: 'SUCCESS',
      itemsProcessed: promotions.length,
      summary: `Regras activas: Bronze ${tiers.bronze_pct}% • Prata (${tiers.silver_min_sales}+ vendas) ${tiers.silver_pct}% • Ouro (${tiers.gold_min_sales}+ vendas) ${tiers.gold_pct}%. ${promotions.length} afiliado(s) promovido(s).`,
      details: { tiers, promotions },
    };
    await this.logRun(creatorId, res);
    return res;
  }

  // ==========================================================================
  // #10 — Incentivo 50% & Certificado Automático 100% nos Cursos (LMS)
  // ==========================================================================
  async runLmsProgressAutomations(creatorId: string): Promise<AutomationRunResult> {
    const { data: courses } = await this.client
      .from('products')
      .select('id, title')
      .eq('creator_id', creatorId)
      .eq('product_type', 'COURSE');

    if (!courses || courses.length === 0) {
      const res: AutomationRunResult = {
        automationKey: 'LMS_AUTO_CERTIFICATE',
        status: 'SUCCESS',
        itemsProcessed: 0,
        summary: 'Nenhum curso LMS encontrado para verificar progresso dos alunos.',
      };
      await this.logRun(creatorId, res);
      return res;
    }

    let certificatesIssued = 0;
    let halfwayEncouragements = 0;

    for (const course of courses) {
      const { count: totalLessons } = await this.client
        .from('course_lessons')
        .select('id', { count: 'exact', head: true })
        .eq('product_id', course.id);

      if (!totalLessons || totalLessons === 0) continue;

      const { data: progressRows } = await this.client
        .from('lesson_progress')
        .select('user_id, completed')
        .eq('product_id', course.id)
        .eq('completed', true);

      const completedByUser = new Map<string, number>();
      for (const row of progressRows ?? []) {
        const uid = String(row.user_id);
        completedByUser.set(uid, (completedByUser.get(uid) ?? 0) + 1);
      }

      for (const [userId, done] of completedByUser.entries()) {
        const pct = Math.round((done / totalLessons) * 100);
        if (pct >= 100) {
          certificatesIssued += 1;
          await this.createNotification(
            userId,
            `🎓 Certificado Pronto: ${course.title}!`,
            `Parabéns por concluir 100% de "${course.title}"! O seu certificado PDF com QR Code já está disponível na Biblioteca.`,
            `/library/courses/${course.id}`
          );
        } else if (pct >= 50 && pct < 100) {
          halfwayEncouragements += 1;
          await this.createNotification(
            userId,
            `🔥 Já vai a meio de "${course.title}" (${pct}%)!`,
            'Continue! Faltam poucas aulas para desbloquear o seu Certificado Verificável HOT-M.',
            `/library/courses/${course.id}`
          );
        }
      }
    }

    const total = certificatesIssued + halfwayEncouragements;
    const res: AutomationRunResult = {
      automationKey: 'LMS_AUTO_CERTIFICATE',
      status: 'SUCCESS',
      itemsProcessed: total,
      summary: `LMS verificado: ${certificatesIssued} certificado(s) 100% notificado(s) e ${halfwayEncouragements} incentivo(s) de 50% enviados.`,
      details: { certificatesIssued, halfwayEncouragements },
    };
    await this.logRun(creatorId, res);
    return res;
  }

  // ==========================================================================
  // #11 — Radar Automático de Qualidade & Anti-Abuso
  // ==========================================================================
  async runQualityAndAbuseRadar(creatorId: string): Promise<AutomationRunResult> {
    const { data: products } = await this.client
      .from('products')
      .select('id, title, status, cover_image_url, asset_file_url, product_type')
      .eq('creator_id', creatorId)
      .eq('status', 'PUBLISHED');

    const warnings: string[] = [];

    for (const p of products ?? []) {
      if (!p.cover_image_url) {
        warnings.push(`Produto "${p.title}" publicado sem capa visual (reduz cliques no Hotplace).`);
      }
      if (p.product_type !== 'COURSE' && !p.asset_file_url) {
        warnings.push(`Produto "${p.title}" sem link/ficheiro de entrega no Ponto 6.`);
      }
    }

    const { data: saturatedLicenses } = await this.client
      .from('saas_licenses')
      .select('license_key, activation_count, max_activations')
      .eq('creator_id', creatorId)
      .eq('status', 'ACTIVE');

    for (const l of saturatedLicenses ?? []) {
      if (Number(l.activation_count) >= Number(l.max_activations) && Number(l.max_activations) > 0) {
        warnings.push(`Chave ${l.license_key} atingiu o limite máximo de activações (${l.activation_count}/${l.max_activations}).`);
      }
    }

    const res: AutomationRunResult = {
      automationKey: 'ANTI_ABUSE_RADAR',
      status: warnings.length > 0 ? 'WARNING' : 'SUCCESS',
      itemsProcessed: (products ?? []).length + (saturatedLicenses ?? []).length,
      summary:
        warnings.length > 0
          ? `Radar detectou ${warnings.length} alerta(s) de qualidade ou limite de licenças.`
          : 'Radar limpo! Todos os produtos publicados e chaves de licença estão saudáveis.',
      details: { warnings },
    };
    await this.logRun(creatorId, res);
    return res;
  }

  // ==========================================================================
  // #12 — Auto-Gestão de Campanhas HOT-M Ads (Auto-Pausa & Ranking CTR)
  // ==========================================================================
  async syncAdsCampaigns(creatorId: string): Promise<AutomationRunResult> {
    const { data: ads } = await this.client
      .from('hotm_ads')
      .select('id, title, is_active, impressions_count, clicks_count, ends_at')
      .order('created_at', { ascending: false })
      .limit(50);

    const now = Date.now();
    let autoPaused = 0;
    const ctrRanking: Array<{ id: string; title: string; impressions: number; clicks: number; ctr: number }> = [];

    for (const ad of ads ?? []) {
      const impressions = Number(ad.impressions_count || 0);
      const clicks = Number(ad.clicks_count || 0);
      const ctr = impressions > 0 ? Number(((clicks / impressions) * 100).toFixed(2)) : 0;

      if (ad.is_active && ad.ends_at && new Date(String(ad.ends_at)).getTime() <= now) {
        await this.client.from('hotm_ads').update({ is_active: false }).eq('id', ad.id);
        autoPaused += 1;
      }

      ctrRanking.push({
        id: String(ad.id),
        title: String(ad.title || 'Campanha'),
        impressions,
        clicks,
        ctr,
      });
    }

    ctrRanking.sort((a, b) => b.ctr - a.ctr);

    const res: AutomationRunResult = {
      automationKey: 'ADS_AUTO_MANAGE',
      status: 'SUCCESS',
      itemsProcessed: (ads ?? []).length,
      summary: `${(ads ?? []).length} campanha(s) HOT-M Ads analisada(s) • ${autoPaused} pausada(s) automaticamente por data de fim.`,
      details: { autoPaused, topCampaigns: ctrRanking.slice(0, 5) },
    };
    await this.logRun(creatorId, res);
    return res;
  }

  // ==========================================================================
  // Execução Unificada (1 específica ou TODAS as activas)
  // ==========================================================================
  async runOne(
    creatorId: string,
    key: AutomationKey,
    options?: { productId?: string }
  ): Promise<AutomationRunResult> {
    switch (key) {
      case 'CART_RECOVERY':
        return this.runCartRecovery(creatorId);
      case 'POST_SALE_SEQUENCE':
        return this.runPostSaleSequence(creatorId);
      case 'LICENSE_EXPIRY_ALERTS':
        return this.runLicenseExpirySweep(creatorId);
      case 'AI_LAUNCH_KIT':
        return this.generateAiLaunchKit(creatorId, options?.productId);
      case 'WEEKLY_DIGEST':
        return this.generateWeeklyDigest(creatorId);
      case 'AI_SUPPORT_TRIAGE':
        return this.runSupportAiTriage(creatorId);
      case 'REALTIME_SALE_ALERT':
        return this.dispatchSaleAlert({
          creatorId,
          productTitle: 'Teste de Alerta Instantâneo HOT-M',
          amountAoa: 15000,
          orderId: 'TESTE001',
          isTest: true,
        });
      case 'FLASH_DEALS':
        return this.syncFlashDeals(creatorId);
      case 'AFFILIATE_TIERS':
        return this.syncAffiliateTiers(creatorId);
      case 'LMS_AUTO_CERTIFICATE':
        return this.runLmsProgressAutomations(creatorId);
      case 'ANTI_ABUSE_RADAR':
        return this.runQualityAndAbuseRadar(creatorId);
      case 'ADS_AUTO_MANAGE':
        return this.syncAdsCampaigns(creatorId);
    }
  }

  async runAllEnabled(
    creatorId: string,
    options?: { isAdmin?: boolean }
  ): Promise<AutomationRunResult[]> {
    const rules = await this.getRules(creatorId);
    const results: AutomationRunResult[] = [];

    if (rules.cart_recovery_enabled) results.push(await this.runCartRecovery(creatorId));
    if (rules.post_sale_sequence_enabled) results.push(await this.runPostSaleSequence(creatorId));
    if (rules.license_expiry_alerts_enabled) results.push(await this.runLicenseExpirySweep(creatorId));
    if (rules.weekly_digest_enabled) results.push(await this.generateWeeklyDigest(creatorId));
    if (rules.ai_support_triage_enabled) results.push(await this.runSupportAiTriage(creatorId));
    if (rules.flash_deals_enabled) results.push(await this.syncFlashDeals(creatorId));
    if (rules.affiliate_tiers_enabled) results.push(await this.syncAffiliateTiers(creatorId));
    if (rules.lms_auto_certificate_enabled) results.push(await this.runLmsProgressAutomations(creatorId));
    if (rules.anti_abuse_radar_enabled) results.push(await this.runQualityAndAbuseRadar(creatorId));
    if (options?.isAdmin && rules.ads_auto_manage_enabled) {
      results.push(await this.syncAdsCampaigns(creatorId));
    }

    return results;
  }
}
