import { describe, it, expect } from 'vitest';
import { createCouponSchema } from '@/modules/marketing/coupon-service';
import { CertificateService } from '@/modules/certificates/certificate-service';
import { createReviewSchema, createLessonCommentSchema } from '@/modules/community/community-service';
import {
  SubscriptionService,
  createSubscriptionPlanSchema,
} from '@/modules/subscriptions/subscription-service';

describe('Growth Suite V2 Unit Tests (Phase 23)', () => {
  it('sanitizes and validates coupon codes properly', () => {
    const parsed = createCouponSchema.parse({
      code: '  luanda-20! ',
      discountType: 'PERCENTAGE',
      discountValue: 20,
    });
    expect(parsed.code).toBe('LUANDA-20');
    expect(parsed.discountType).toBe('PERCENTAGE');
    expect(parsed.discountValue).toBe(20);
  });

  it('generates formatted HOTM certificate verification codes', () => {
    const code = CertificateService.generateVerificationCode();
    expect(code).toMatch(/^HOTM-[A-F0-9]{4}-[A-F0-9]{4}$/);
  });

  it('validates verified product review and lesson comment schemas', () => {
    const review = createReviewSchema.parse({
      rating: 5,
      comment: 'Excelente curso prático para o mercado angolano!',
    });
    expect(review.rating).toBe(5);

    const comment = createLessonCommentSchema.parse({
      content: 'Qual é o prazo da referência Multicaixa?',
    });
    expect(comment.content).toContain('Multicaixa');
  });

  it('calculates subscription billing interval days accurately', () => {
    expect(SubscriptionService.getIntervalDays('MONTHLY')).toBe(30);
    expect(SubscriptionService.getIntervalDays('QUARTERLY')).toBe(90);
    expect(SubscriptionService.getIntervalDays('ANNUAL')).toBe(365);

    const plan = createSubscriptionPlanSchema.parse({
      name: 'Clube VIP',
      billingInterval: 'MONTHLY',
      priceMajor: 5000,
    });
    expect(plan.currency).toBe('AOA');
    expect(plan.trialDays).toBe(0);
  });
});
