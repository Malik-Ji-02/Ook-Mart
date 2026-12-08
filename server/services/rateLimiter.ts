export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAtMs: number;
  retryAfterSec: number;
}

export interface IRateLimiter {
  consume(key: string, limit: number, windowSec: number): Promise<RateLimitResult>;
  reset(prefix?: string): Promise<void>;
}

interface Bucket {
  count: number;
  resetAtMs: number;
}

export interface RateLimitConfig {
  otpCooldownSec: number;
  otpDailyMax: number;
  otpIpDailyMax: number;
  otpVerifyMaxAttempts: number;
  globalRateLimitMax: number;
  jsonBodyLimit: string;
}

function readPositiveInt(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : fallback;
}

export function readRateLimitConfig(env: NodeJS.ProcessEnv = process.env): RateLimitConfig {
  return {
    otpCooldownSec: readPositiveInt(env.OTP_COOLDOWN_SEC, 60),
    otpDailyMax: readPositiveInt(env.OTP_DAILY_MAX, 10),
    otpIpDailyMax: readPositiveInt(env.OTP_IP_DAILY_MAX, 50),
    otpVerifyMaxAttempts: readPositiveInt(env.OTP_VERIFY_MAX_ATTEMPTS, 5),
    globalRateLimitMax: readPositiveInt(env.GLOBAL_RATE_LIMIT_MAX, 300),
    jsonBodyLimit: (env.JSON_BODY_LIMIT || '256kb').trim() || '256kb',
  };
}

/**
 * In-memory fixed-window rate limiter behind IRateLimiter.
 * Replaceable with Redis/database backing in multi-instance production.
 */
export class InMemoryRateLimiter implements IRateLimiter {
  private readonly buckets = new Map<string, Bucket>();

  async consume(key: string, limit: number, windowSec: number): Promise<RateLimitResult> {
    const now = Date.now();
    const existing = this.buckets.get(key);

    if (!existing || existing.resetAtMs <= now) {
      const resetAtMs = now + windowSec * 1000;
      this.buckets.set(key, { count: 1, resetAtMs });
      return {
        allowed: true,
        remaining: Math.max(0, limit - 1),
        resetAtMs,
        retryAfterSec: windowSec,
      };
    }

    if (existing.count >= limit) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAtMs - now) / 1000));
      return {
        allowed: false,
        remaining: 0,
        resetAtMs: existing.resetAtMs,
        retryAfterSec,
      };
    }

    existing.count += 1;
    return {
      allowed: true,
      remaining: Math.max(0, limit - existing.count),
      resetAtMs: existing.resetAtMs,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAtMs - now) / 1000)),
    };
  }

  async reset(prefix?: string): Promise<void> {
    if (!prefix) {
      this.buckets.clear();
      return;
    }
    for (const k of this.buckets.keys()) {
      if (k.startsWith(prefix)) {
        this.buckets.delete(k);
      }
    }
  }
}
