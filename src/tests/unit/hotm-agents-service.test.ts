import { describe, it, expect, vi } from 'vitest';
import {
  HOTM_AGENTS_CATALOG,
  HotmAgentsService,
} from '@/modules/agents/hotm-agents-service';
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

describe('HotmAgentsService (8 Agentes + Skills Reais)', () => {
  it('exposes 8 specialized HOT-M agents with executable skills', () => {
    expect(HOTM_AGENTS_CATALOG.length).toBe(8);
    const ids = HOTM_AGENTS_CATALOG.map((a) => a.id);
    expect(ids).toContain('CLOSER_AGENT');
    expect(ids).toContain('RECOVERY_AGENT');
    expect(ids).toContain('AFFILIATE_SCOUT_AGENT');
    expect(ids).toContain('TRAFFIC_ADS_AGENT');
    expect(ids).toContain('CFO_PRICING_AGENT');
    expect(ids).toContain('ADMIN_OPS_AGENT');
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
});
