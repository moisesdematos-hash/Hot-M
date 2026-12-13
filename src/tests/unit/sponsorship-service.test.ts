import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SupabaseClient } from '@supabase/supabase-js';
import {
  SponsorshipService,
  SPONSORSHIP_PLANS,
  selectFairFirstPageSponsoredIds,
} from '@/modules/marketing/sponsorship-service';

describe('SponsorshipService Unit Tests (Phase 22 - Hotplace Ads & Boost)', () => {
  const mockSupabase = {
    from: vi.fn(),
  };

  let service: SponsorshipService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new SponsorshipService(mockSupabase as unknown as SupabaseClient);
  });

  it('defines 4 valid sponsorship plans with correct pricing', () => {
    expect(SPONSORSHIP_PLANS['3_DAYS']!.priceMinor).toBe(250000n);
    expect(SPONSORSHIP_PLANS['7_DAYS']!.priceMinor).toBe(500000n);
    expect(SPONSORSHIP_PLANS['15_DAYS']!.priceMinor).toBe(900000n);
    expect(SPONSORSHIP_PLANS['30_DAYS']!.priceMinor).toBe(1500000n);
    expect(SPONSORSHIP_PLANS['7_DAYS']!.isPopular).toBe(true);
  });

  it('defines all Hours, Days, Weeks, and Permanent sponsorship plans with exact expiration logic', () => {
    expect(SPONSORSHIP_PLANS['6_HOURS']!.durationUnit).toBe('HOURS');
    expect(SPONSORSHIP_PLANS['6_HOURS']!.durationHours).toBe(6);
    expect(SPONSORSHIP_PLANS['24_HOURS']!.durationUnit).toBe('HOURS');
    expect(SPONSORSHIP_PLANS['2_WEEKS']!.durationUnit).toBe('WEEKS');
    expect(SPONSORSHIP_PLANS['PERMANENT']!.isPermanent).toBe(true);
    expect(SPONSORSHIP_PLANS['PERMANENT']!.priority).toBe(100);

    const base = new Date('2026-12-13T12:00:00.000Z');
    const exp6h = SponsorshipService.computeExpirationDate(SPONSORSHIP_PLANS['6_HOURS']!, base);
    expect(exp6h.toISOString()).toBe('2026-12-13T18:00:00.000Z');

    const expPerm = SponsorshipService.computeExpirationDate(SPONSORSHIP_PLANS['PERMANENT']!, base);
    expect(expPerm.getUTCFullYear()).toBe(2099);
  });

  it('caps Page-1 visible sponsored slots to 6 and fairly rotates competing campaigns across minutes', () => {
    const tiers = new Map<string, { planType: string; isPermanent: boolean; priority: number }>();
    // 3 Permanent + 7 Timed = 10 competing active sponsorships
    tiers.set('perm-1', { planType: 'PERMANENT', isPermanent: true, priority: 100 });
    tiers.set('perm-2', { planType: 'PERMANENT', isPermanent: true, priority: 100 });
    tiers.set('perm-3', { planType: 'PERMANENT', isPermanent: true, priority: 100 });
    for (let i = 1; i <= 7; i++) {
      tiers.set(`timed-${i}`, { planType: '7_DAYS', isPermanent: false, priority: 40 });
    }

    const viewMinute0 = selectFairFirstPageSponsoredIds(tiers, 6, 0);
    const viewMinute1 = selectFairFirstPageSponsoredIds(tiers, 6, 1);
    const viewMinute2 = selectFairFirstPageSponsoredIds(tiers, 6, 2);

    expect(viewMinute0.size).toBe(6);
    expect(viewMinute1.size).toBe(6);
    expect(viewMinute2.size).toBe(6);

    // Every permanent product must appear across the 3 rotation windows
    const union = new Set([...viewMinute0, ...viewMinute1, ...viewMinute2]);
    expect(union.has('perm-1')).toBe(true);
    expect(union.has('perm-2')).toBe(true);
    expect(union.has('perm-3')).toBe(true);
    // Rotation actually shifts which campaigns are visible
    expect([...viewMinute0].join(',')).not.toBe([...viewMinute1].join(','));
  });

  it('rejects invalid plan type', async () => {
    await expect(
      service.createSponsorship({
        creatorId: 'c-1',
        productId: 'p-1',
        planType: 'INVALID_PLAN',
      })
    ).rejects.toThrow(/Plano inválido/);
  });

  it('rejects sponsorship if creator does not own product', async () => {
    const mockProductQuery = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { id: 'p-1', title: 'Curso', creator_id: 'other-creator' },
        error: null,
      }),
    };

    mockSupabase.from.mockReturnValue(mockProductQuery);

    await expect(
      service.createSponsorship({
        creatorId: 'c-1',
        productId: 'p-1',
        planType: '7_DAYS',
      })
    ).rejects.toThrow(/ACESSO_NEGADO/);
  });

  it('rejects sponsorship when creator balance is insufficient', async () => {
    // 1. Ownership ok
    const mockProductQuery = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { id: 'p-1', title: 'Curso Top', creator_id: 'c-1' },
        error: null,
      }),
    };

    // 2. Ledger account returns low balance (e.g. 1000 Kz = 100000 minor, needed 500000)
    const mockAccountsQuery = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn(),
    };
    mockAccountsQuery.eq
      .mockReturnValueOnce(mockAccountsQuery)
      .mockReturnValueOnce(
        Promise.resolve({
          data: [{ id: 'acc-1', account_type: 'CREATOR_BALANCE' }],
          error: null,
        })
      );

    const mockEntriesQuery = {
      select: vi.fn().mockReturnThis(),
      in: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({
        data: [
          {
            id: 'e-1',
            direction: 'CREDIT',
            amount_minor: 100000,
            ledger_transactions: { transaction_type: 'SALE' },
          },
        ],
        error: null,
      }),
    };

    mockSupabase.from.mockImplementation((table: string) => {
      if (table === 'products') return mockProductQuery;
      if (table === 'ledger_accounts') return mockAccountsQuery;
      if (table === 'ledger_entries') return mockEntriesQuery;
      return {};
    });

    await expect(
      service.createSponsorship({
        creatorId: 'c-1',
        productId: 'p-1',
        planType: '7_DAYS',
      })
    ).rejects.toThrow(/SALDO_INSUFICIENTE/);
  });
});
