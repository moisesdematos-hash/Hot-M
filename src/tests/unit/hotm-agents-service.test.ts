import { describe, it, expect, vi } from 'vitest';
import {
  HOTM_AGENTS_CATALOG,
  HotmAgentsService,
  selectCeoSubAgents,
} from '@/modules/agents/hotm-agents-service';
import {
  buildWhatsAppShareUrl,
  extractSalesPageCopyFromReply,
} from '@/modules/agents/agent-actions';
import {
  extractAutoActionLinks,
  resolveHotmMentionHref,
} from '@/modules/knowledge/assistant-links';
import { createHotplace8sCoverProject } from '@/modules/whiteboard-studio/adapter';
import type { SupabaseClient } from '@supabase/supabase-js';

vi.mock('@/core/ai/groq-client', () => ({
  callGroqChatWithFailover: vi.fn().mockResolvedValue(null),
}));

function createMockSupabase() {
  const chain = {
    select: () => chain,
    eq: () => chain,
    in: () => chain,
    order: () => chain,
    limit: async () => ({
      data: [
        {
          id: 'prod-1',
          product_id: 'prod-1',
          unit_amount_minor: 1200000,
          quantity: 1,
          commission_percentage: 30,
          is_active: true,
          is_published: true,
          provider: 'META',
          title: 'E-book Receitas de Angola',
          slug: 'ebook-receitas-angola',
          status: 'PUBLISHED',
          product_type: 'DIGITAL_DOWNLOAD',
          asset_file_url: null,
          orders: { id: 'ord-1', status: 'PENDING' },
          products: {
            id: 'prod-1',
            title: 'E-book Receitas de Angola',
            slug: 'ebook-receitas-angola',
            creator_id: 'other-creator',
            offers: [{ prices: [{ amount_minor: 1200000, currency: 'AOA' }] }],
          },
          offers: [{ prices: [{ amount_minor: 1200000, currency: 'AOA' }] }],
          affiliate_programs: [{ commission_percentage: 30, is_active: true }],
          coupons: [{ code: 'VIP15', discount_value: 15, discount_type: 'PERCENTAGE', is_active: true }],
        },
      ],
      count: 1,
      error: null,
    }),
    maybeSingle: async () => ({ data: { id: 'prod-1', title: 'E-book Receitas de Angola' }, error: null }),
    insert: async () => ({ error: null }),
  };

  return {
    from: () => chain,
  } as unknown as SupabaseClient;
}

describe('HotmAgentsService (Super Agente CEO + 11 Especialistas + Skills Reais)', () => {
  it('exposes 12 HOT-M agents led by SUPER_CEO_AGENT with executable skills', () => {
    expect(HOTM_AGENTS_CATALOG.length).toBe(12);
    expect(HOTM_AGENTS_CATALOG[0]?.id).toBe('SUPER_CEO_AGENT');
    const ids = HOTM_AGENTS_CATALOG.map((a) => a.id);
    expect(ids).toContain('SUPER_CEO_AGENT');
    expect(ids).toContain('COPYWRITER_OFFER_AGENT');
    expect(ids).toContain('MARKET_RADAR_AGENT');
    expect(ids).toContain('RETENTION_LTV_AGENT');
    expect(ids).toContain('CLOSER_AGENT');
    expect(ids).toContain('RECOVERY_AGENT');
    expect(ids).toContain('AFFILIATE_SCOUT_AGENT');
    expect(ids).toContain('TRAFFIC_ADS_AGENT');
    expect(ids).toContain('CFO_PRICING_AGENT');
    expect(ids).toContain('ADMIN_OPS_AGENT');
  });

  it('executes real skills for Copywriter/Offer, Market Radar and Retention/LTV agents', async () => {
    const sb = createMockSupabase();

    const copy = await HotmAgentsService.runAgent({
      supabase: sb,
      userId: 'creator-1',
      roles: ['CREATOR'],
      agentId: 'COPYWRITER_OFFER_AGENT',
      prompt: 'Escreva a página de vendas e roteiro do vídeo de 8s',
    });
    expect(copy.skillsExecuted.map((s) => s.skill)).toContain('audit_sales_pages_and_media');
    expect(copy.skillsExecuted.map((s) => s.skill)).toContain('architect_offer_and_copy');

    const radar = await HotmAgentsService.runAgent({
      supabase: sb,
      userId: 'creator-1',
      roles: ['CREATOR'],
      agentId: 'MARKET_RADAR_AGENT',
      prompt: 'Quais nichos e formatos têm menos concorrência no Hotplace?',
    });
    expect(radar.skillsExecuted.map((s) => s.skill)).toContain('scan_hotplace_market_catalog');
    expect(radar.skillsExecuted.map((s) => s.skill)).toContain('detect_price_gaps_and_opportunities');

    const ltv = await HotmAgentsService.runAgent({
      supabase: sb,
      userId: 'creator-1',
      roles: ['CREATOR'],
      agentId: 'RETENTION_LTV_AGENT',
      prompt: 'Monte a esteira de 2ª venda e onboarding de 7 dias para zerar reembolsos',
    });
    expect(ltv.skillsExecuted.map((s) => s.skill)).toContain('audit_buyers_and_refund_risk');
    expect(ltv.skillsExecuted.map((s) => s.skill)).toContain('build_post_purchase_ltv_ladder');

    expect(
      selectCeoSubAgents('Preciso de copy da página, ideia de nicho no Hotplace e reduzir reembolsos LTV', false)
    ).toEqual(
      expect.arrayContaining(['COPYWRITER_OFFER_AGENT', 'MARKET_RADAR_AGENT', 'RETENTION_LTV_AGENT'])
    );
  });

  it('orchestrates multiple specialist agents for SUPER_CEO_AGENT and isolates ADMIN_OPS_AGENT', async () => {
    const nonAdminTargets = selectCeoSubAgents(
      'Faça auditoria 360° da plataforma, saques, suporte e faturamento',
      false
    );
    expect(nonAdminTargets.length).toBeGreaterThanOrEqual(3);
    expect(nonAdminTargets).not.toContain('ADMIN_OPS_AGENT');
    expect(nonAdminTargets).not.toContain('SUPER_CEO_AGENT');

    const adminTargets = selectCeoSubAgents('Auditoria de saques e suporte da plataforma', true);
    expect(adminTargets).toContain('ADMIN_OPS_AGENT');

    const ceoRes = await HotmAgentsService.runAgent({
      supabase: createMockSupabase(),
      userId: 'creator-1',
      roles: ['CREATOR'],
      agentId: 'SUPER_CEO_AGENT',
      prompt: 'Quero faturar 500.000 Kz esta semana com tráfego e recuperação Multicaixa',
    });

    expect(ceoRes.agentId).toBe('SUPER_CEO_AGENT');
    expect(ceoRes.subAgentsMobilized?.length).toBeGreaterThanOrEqual(3);
    expect(ceoRes.subAgentsMobilized?.map((a) => a.id)).not.toContain('ADMIN_OPS_AGENT');
    expect(ceoRes.skillsExecuted.map((s) => s.skill)).toContain('orchestrate_specialist_fleet');
    expect(ceoRes.skillsExecuted.map((s) => s.skill)).toContain('synthesize_executive_war_plan');
    expect(ceoRes.reply).toContain('Super Agente CEO');
  });

  it('blocks non-admin users from running ADMIN_OPS_AGENT', async () => {
    await expect(
      HotmAgentsService.runAgent({
        supabase: createMockSupabase(),
        userId: 'creator-1',
        roles: ['CREATOR'],
        agentId: 'ADMIN_OPS_AGENT',
        prompt: 'Relatório operacional',
      })
    ).rejects.toThrow('FORBIDDEN');
  });

  it('executes real catalog & flash coupon skills for CLOSER_AGENT', async () => {
    const res = await HotmAgentsService.runAgent({
      supabase: createMockSupabase(),
      userId: 'creator-1',
      roles: ['CREATOR'],
      agentId: 'CLOSER_AGENT',
      prompt: 'Crie uma oferta relâmpago',
      couponAction: {
        productId: 'prod-1',
        code: 'VIP15',
        discountPercent: 15,
      },
    });

    expect(res.skillsExecuted.map((s) => s.skill)).toContain('search_creator_products');
    expect(res.skillsExecuted.map((s) => s.skill)).toContain('create_flash_coupon');
    expect(res.actionResult?.type).toBe('COUPON_CREATED');
  });

  it('executes Multicaixa recovery, affiliate scout, traffic/pixels and CFO margin skills', async () => {
    const sb = createMockSupabase();

    const rec = await HotmAgentsService.runAgent({
      supabase: sb,
      userId: 'creator-1',
      roles: ['CREATOR'],
      agentId: 'RECOVERY_AGENT',
      prompt: 'Resgatar pedidos pendentes',
    });
    expect(rec.skillsExecuted.map((s) => s.skill)).toContain('list_unpaid_multicaixa_orders');

    const aff = await HotmAgentsService.runAgent({
      supabase: sb,
      userId: 'creator-1',
      roles: ['CREATOR'],
      agentId: 'AFFILIATE_SCOUT_AGENT',
      prompt: 'Melhores comissões',
    });
    expect(aff.skillsExecuted.map((s) => s.skill)).toContain('scan_top_affiliate_programs');

    const ads = await HotmAgentsService.runAgent({
      supabase: sb,
      userId: 'creator-1',
      roles: ['CREATOR'],
      agentId: 'TRAFFIC_ADS_AGENT',
      prompt: 'Auditar pixels e CPA',
    });
    expect(ads.skillsExecuted.map((s) => s.skill)).toContain('audit_pixels_and_sales_pages');
    expect(ads.skillsExecuted.map((s) => s.skill)).toContain('calculate_roas_cpa_targets');

    const cfo = await HotmAgentsService.runAgent({
      supabase: sb,
      userId: 'creator-1',
      roles: ['CREATOR'],
      agentId: 'CFO_PRICING_AGENT',
      prompt: 'Auditar margens líquidas',
    });
    expect(cfo.skillsExecuted.map((s) => s.skill)).toContain('audit_net_margins_after_splits');
  });

  it('builds Angolan WhatsApp share links, extracts Sales Page copy and generates 8s Hotplace Cover project', () => {
    const waUrl = buildWhatsAppShareUrl('**Oferta VIP!** Garanta hoje em Kz.', '923 456 789');
    expect(waUrl).toContain('https://wa.me/244923456789?text=');
    expect(decodeURIComponent(waUrl)).toContain('*Oferta VIP!*');

    const extracted = extractSalesPageCopyFromReply(
      `Headline: Domine o Mercado Digital em Angola em 7 Dias
Subheadline: O guia prático passo a passo com pagamento via Multicaixa Express.
CTA: Quero Garantir Agora em Kz
- Acesso vitalício imediato na Biblioteca HOT-M
- Checklists e scripts prontos de WhatsApp
- Garantia de 7 dias sem risco`,
      'Curso Digital'
    );
    expect(extracted.headline).toBe('Domine o Mercado Digital em Angola em 7 Dias');
    expect(extracted.ctaText).toBe('Quero Garantir Agora em Kz');
    expect(extracted.benefits.length).toBe(3);

    const cover8s = createHotplace8sCoverProject('E-book Receitas de Angola');
    expect(cover8s.scenes.length).toBe(2);
    expect(cover8s.totalDurationSeconds).toBe(8);
    expect(cover8s.resolution).toBe('720p');

    // Clickable HOT-M Assistant mentions (modules, buttons and safe dynamic route remapping)
    expect(resolveHotmMentionHref('👑 Super Agente CEO')).toBe('/dashboard/agents');
    expect(resolveHotmMentionHref('Whiteboard Studio 2.0')).toBe('/dashboard/ai-studio');
    expect(resolveHotmMentionHref('Saque Express 24h')).toBe('/dashboard/finance/withdraw');
    expect(resolveHotmMentionHref('/dashboard/billing')).toBe('/dashboard/billing');
    expect(resolveHotmMentionHref('/dashboard/products/[id]/sponsor')).toBe('/dashboard/products');
    const autoLinks = extractAutoActionLinks(
      'Abra o Super Agente CEO, gere um Vídeo Capa 8s e ative o Plano PRO.'
    );
    expect(autoLinks.map((l) => l.href)).toEqual(
      expect.arrayContaining(['/dashboard/agents', '/dashboard/ai-studio', '/dashboard/billing'])
    );
  });
});
