import { describe, it, expect, afterEach } from 'vitest';
import { checkRateLimit, resetRateLimiter } from '@/core/security/rate-limiter';

describe('IP Rate Limiter (Anti-Bot & AI Quota Protection)', () => {
  afterEach(() => {
    resetRateLimiter();
  });

  it('allows requests up to limit and blocks excess requests per IP', () => {
    const mkReq = (ip: string) =>
      new Request('https://hot-m.vercel.app/api/v1/assistant/chat', {
        method: 'POST',
        headers: { 'x-forwarded-for': ip },
      });

    expect(checkRateLimit(mkReq('102.214.1.10'), { bucket: 'test', limit: 3, windowMs: 60_000 }).allowed).toBe(true);
    expect(checkRateLimit(mkReq('102.214.1.10'), { bucket: 'test', limit: 3, windowMs: 60_000 }).allowed).toBe(true);
    expect(checkRateLimit(mkReq('102.214.1.10'), { bucket: 'test', limit: 3, windowMs: 60_000 }).allowed).toBe(true);

    const blocked = checkRateLimit(mkReq('102.214.1.10'), { bucket: 'test', limit: 3, windowMs: 60_000 });
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    // Different IP is unaffected
    expect(checkRateLimit(mkReq('102.214.1.99'), { bucket: 'test', limit: 3, windowMs: 60_000 }).allowed).toBe(true);
  });
});
