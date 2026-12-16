import { NextResponse } from "next/server";

export interface RateLimitConfig {
  maxRequests: number;
  windowMs: number;
}

export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export interface RateLimiter {
  check: (key: string, now?: number) => RateLimitDecision;
  reset: () => void;
}

const MAX_TRACKED_KEYS = 2000;

/**
 * Creates an in-memory sliding-window rate limiter keyed by client identifier.
 */
export function createRateLimiter(config: RateLimitConfig): RateLimiter {
  const buckets = new Map<string, number[]>();

  const pruneStaleBuckets = (cutoff: number) => {
    for (const [bucketKey, timestamps] of buckets.entries()) {
      const fresh = timestamps.filter((ts) => ts > cutoff);
      if (fresh.length === 0) {
        buckets.delete(bucketKey);
      } else {
        buckets.set(bucketKey, fresh);
      }
    }
  };

  return {
    check(key: string, now = Date.now()): RateLimitDecision {
      const cutoff = now - config.windowMs;
      if (buckets.size > MAX_TRACKED_KEYS) {
        pruneStaleBuckets(cutoff);
      }

      const existing = (buckets.get(key) ?? []).filter((ts) => ts > cutoff);
      if (existing.length >= config.maxRequests) {
        buckets.set(key, existing);
        const oldest = existing[0];
        const retryAfterSeconds = Math.max(
          1,
          Math.ceil((oldest + config.windowMs - now) / 1000)
        );
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds,
        };
      }

      existing.push(now);
      buckets.set(key, existing);
      return {
        allowed: true,
        remaining: Math.max(0, config.maxRequests - existing.length),
        retryAfterSeconds: 0,
      };
    },
    reset() {
      buckets.clear();
    },
  };
}

/**
 * Extracts a client IP address from standard proxy headers, falling back to "local".
 */
export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "local";
}

/**
 * Combines an optional client AbortSignal with a server-side timeout AbortSignal.
 */
export function combineAbortSignals(
  clientSignal: AbortSignal | undefined,
  timeoutMs: number
): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  if (!clientSignal) {
    return timeoutSignal;
  }
  return AbortSignal.any([clientSignal, timeoutSignal]);
}

export const generateRateLimiter = createRateLimiter({
  maxRequests: 10,
  windowMs: 60_000,
});

export const colabGistRateLimiter = createRateLimiter({
  maxRequests: 20,
  windowMs: 60_000,
});

export function resetAllRateLimiters(): void {
  generateRateLimiter.reset();
  colabGistRateLimiter.reset();
}

/**
 * Enforces a per-IP sliding-window rate limit, returning a 429 NextResponse when exceeded.
 */
export function enforceRateLimit(
  request: Request,
  limiter: RateLimiter
): NextResponse | null {
  const decision = limiter.check(getClientIp(request));
  if (decision.allowed) {
    return null;
  }
  return NextResponse.json(
    {
      error: `Rate limit exceeded. Please retry in ${decision.retryAfterSeconds}s.`,
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(decision.retryAfterSeconds),
      },
    }
  );
}
