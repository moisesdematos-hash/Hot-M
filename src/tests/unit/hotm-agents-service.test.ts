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
          title: 'E-book Receitas de Angola',
          slug: 'ebook-receitas-angola',
          status: 'PUBLISHED',
          product_type: 'DIGITAL_DOWNLOAD',
          asset_file_url: null,
          offers: [{ prices: [{ amount_minor: 1200000, currency: 'AOA' }] }],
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

describe('HotmAgentsService (Agentes + Skills Reais)', () => {
  it('exposes 4 specialized HOT-M agents with executable skills', () => {
    expect(HOTM_AGENTS_CATALOG.length).toBe(4);
    expect(HOTM_AGENTS_CATALOG.map((a) => a.id)).toContain('CLOSER_AGENT');
    expect(HOTM_AGENTS_CATALOG.map((a) => a.id)).toContain('ADMIN_OPS_AGENT');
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
});
