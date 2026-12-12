import { NextResponse } from 'next/server';

interface RateBucketEntry {
  timestamps: number[];
}

const buckets = new Map<string, RateBucketEntry>();
const MAX_TRACKED_KEYS = 5_000;

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return '127.0.0.1';
}

export function checkRateLimit(
  request: Request,
  options: {
    bucket: string;
    limit: number;
    windowMs: number;
  }
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const now = Date.now();
  const ip = getClientIp(request);
  const key = `${options.bucket}:${ip}`;

  if (buckets.size > MAX_TRACKED_KEYS) {
    buckets.clear();
  }

  const existing = buckets.get(key) || { timestamps: [] };
  const cutoff = now - options.windowMs;
  const recent = existing.timestamps.filter((t) => t > cutoff);

  if (recent.length >= options.limit) {
    const oldest = recent[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + options.windowMs - now) / 1000));
    buckets.set(key, { timestamps: recent });
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  recent.push(now);
  buckets.set(key, { timestamps: recent });

  return {
    allowed: true,
    remaining: Math.max(0, options.limit - recent.length),
    retryAfterSeconds: 0,
  };
}

export function rateLimitExceededResponse(retryAfterSeconds: number): NextResponse {
  return NextResponse.json(
    {
      error: `Muitas tentativas seguidas. Aguarde ${retryAfterSeconds}s e tente novamente.`,
      retryAfterSeconds,
    },
    {
      status: 429,
      headers: { 'Retry-After': String(retryAfterSeconds) },
    }
  );
}

export function resetRateLimiter(): void {
  buckets.clear();
}
