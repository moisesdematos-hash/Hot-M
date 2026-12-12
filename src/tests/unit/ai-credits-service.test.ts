import { describe, it, expect } from 'vitest';
import {
  AI_OPERATION_COSTS,
  AI_PLANS,
  AiCreditsService,
} from '@/modules/ai-studio/ai-credits-service';
import type { SupabaseClient } from '@supabase/supabase-js';

function createMockSupabase(initialBalance = 30) {
  let balance = initialBalance;
  const txKeys = new Set<string>();

  return {
    from: (table: string) => ({
      select: () => ({
        eq: (_col: string, val: string) => ({
          maybeSingle: async () => {
            if (table === 'ai_credit_wallets') {
              return {
                data: {
                  user_id: val,
                  plan_tier: 'STARTER',
                  balance_credits: balance,
                  monthly_allowance: 30,
                  total_consumed: 30 - balance,
                },
                error: null,
              };
            }
            if (table === 'ai_credit_transactions') {
              return {
                data: txKeys.has(val) ? { id: 'tx-1' } : null,
                error: null,
              };
            }
            return { data: null, error: null };
          },
        }),
      }),
      upsert: async (payload: { balance_credits?: number }) => {
        if (typeof payload.balance_credits === 'number') {
          balance = payload.balance_credits;
        }
        return { error: null };
      },
      insert: async (payload: { idempotency_key?: string | null }) => {
        if (payload.idempotency_key) txKeys.add(payload.idempotency_key);
        return { error: null };
      },
    }),
  } as unknown as SupabaseClient;
}

describe('AiCreditsService (Motor 8)', () => {
  it('defines operation costs and commercial plans', () => {
    expect(AI_OPERATION_COSTS.EBOOK_CHAPTER).toBe(5);
    expect(AI_OPERATION_COSTS.AUTO_PREPARE).toBe(15);
    expect(AI_PLANS.length).toBe(3);
  });

  it('grants unlimited access to ADMIN and SUPER_ADMIN without deducting credits', async () => {
    const supabase = createMockSupabase(0);
    const res = await AiCreditsService.consumeCredits({
      supabase,
      userId: 'admin-1',
      roles: ['SUPER_ADMIN'],
      operation: 'AUTO_PREPARE',
    });

    expect(res.allowed).toBe(true);
    expect(res.isUnlimited).toBe(true);
    expect(res.cost).toBe(0);
  });

  it('deducts credits for Starter creators and blocks when balance is insufficient', async () => {
    const supabase = createMockSupabase(10);

    const okRes = await AiCreditsService.consumeCredits({
      supabase,
      userId: 'creator-1',
      roles: ['CREATOR'],
      operation: 'EBOOK_CHAPTER',
      idempotencyKey: 'op-1',
    });
    expect(okRes.allowed).toBe(true);
    expect(okRes.remainingCredits).toBe(5);

    // Same idempotency key does not double-charge
    const dupRes = await AiCreditsService.consumeCredits({
      supabase,
      userId: 'creator-1',
      roles: ['CREATOR'],
      operation: 'EBOOK_CHAPTER',
      idempotencyKey: 'op-1',
    });
    expect(dupRes.allowed).toBe(true);
    expect(dupRes.cost).toBe(0);
    expect(dupRes.remainingCredits).toBe(5);

    // Operation requiring 15 credits is blocked when only 5 remain
    const blockedRes = await AiCreditsService.consumeCredits({
      supabase,
      userId: 'creator-1',
      roles: ['CREATOR'],
      operation: 'AUTO_PREPARE',
    });
    expect(blockedRes.allowed).toBe(false);
    expect(blockedRes.error).toContain('Saldo insuficiente');
  });
});
