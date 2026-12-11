import { describe, it, expect } from 'vitest';
import {
  SalesPageService,
  upsertSalesPageSchema,
} from '@/modules/sales-pages/sales-page-service';
import {
  CreatorWebhookService,
  createWebhookSchema,
} from '@/modules/webhooks/creator-webhook-service';
import { GamificationService } from '@/modules/gamification/gamification-service';

describe('Power Suite V3 Unit Tests (Phase 24)', () => {
  it('generates high-converting fallback sales copy and validates sales page schema', async () => {
    const copy = await SalesPageService.generateAiSalesCopy({
      title: 'NEXORA AI',
      description: 'Crie materiais digitais com IA.',
      groqApiKey: '',
    });

    expect(copy.headline).toContain('NEXORA AI');
    expect(copy.benefits.length).toBeGreaterThanOrEqual(4);
    expect(copy.faq.length).toBeGreaterThanOrEqual(2);

    const parsed = upsertSalesPageSchema.parse({
      headline: copy.headline,
      subheadline: copy.subheadline,
      ctaText: copy.ctaText,
      accentColor: '#ea580c',
      guaranteeDays: 7,
      benefits: copy.benefits,
      faq: copy.faq,
      isPublished: true,
    });
    expect(parsed.isPublished).toBe(true);
  });

  it('signs outbound creator webhook payloads deterministically with HMAC-SHA256', () => {
    const sig1 = CreatorWebhookService.signPayload('{"event":"order.paid"}', 'whsec_test123');
    const sig2 = CreatorWebhookService.signPayload('{"event":"order.paid"}', 'whsec_test123');
    const sigDiff = CreatorWebhookService.signPayload('{"event":"order.paid"}', 'whsec_other');

    expect(sig1).toBe(sig2);
    expect(sig1).not.toBe(sigDiff);
    expect(sig1.length).toBe(64);

    const parsed = createWebhookSchema.parse({
      targetUrl: 'https://hook.eu2.make.com/test123',
      events: ['order.paid', 'payment.pending'],
    });
    expect(parsed.events.length).toBe(2);
  });

  it('computes student XP levels and rank titles accurately', () => {
    expect(GamificationService.computeRankAndLevel(0).level).toBe(1);
    expect(GamificationService.computeRankAndLevel(350).level).toBe(2);
    expect(GamificationService.computeRankAndLevel(900).level).toBe(3);
    expect(GamificationService.computeRankAndLevel(1600).level).toBe(4);
    expect(GamificationService.computeRankAndLevel(3000).level).toBe(5);
  });
});
