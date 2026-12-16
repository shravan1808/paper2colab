import { describe, it, expect } from "vitest";
import {
  createRateLimiter,
  getClientIp,
  combineAbortSignals,
} from "@/lib/rate-limit";

describe("rate-limit", () => {
  it("allows requests within window and blocks excess with retryAfterSeconds", () => {
    const limiter = createRateLimiter({ maxRequests: 3, windowMs: 60_000 });
    const t0 = 1_000_000;

    expect(limiter.check("1.2.3.4", t0)).toEqual({
      allowed: true,
      remaining: 2,
      retryAfterSeconds: 0,
    });
    expect(limiter.check("1.2.3.4", t0 + 1000).allowed).toBe(true);
    expect(limiter.check("1.2.3.4", t0 + 2000)).toEqual({
      allowed: true,
      remaining: 0,
      retryAfterSeconds: 0,
    });

    const blocked = limiter.check("1.2.3.4", t0 + 3000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBe(57);

    // Different IP has independent quota
    expect(limiter.check("5.6.7.8", t0 + 3000).allowed).toBe(true);

    // Original IP recovers once window expires
    expect(limiter.check("1.2.3.4", t0 + 60_001).allowed).toBe(true);
  });

  it("extracts client IP from x-forwarded-for or x-real-ip", () => {
    const req1 = new Request("http://localhost:3000", {
      headers: { "x-forwarded-for": "203.0.113.10, 10.0.0.1" },
    });
    expect(getClientIp(req1)).toBe("203.0.113.10");

    const req2 = new Request("http://localhost:3000", {
      headers: { "x-real-ip": "198.51.100.7" },
    });
    expect(getClientIp(req2)).toBe("198.51.100.7");

    const req3 = new Request("http://localhost:3000");
    expect(getClientIp(req3)).toBe("local");
  });

  it("combines client AbortSignal with timeout AbortSignal", () => {
    const controller = new AbortController();
    const combined = combineAbortSignals(controller.signal, 30_000);
    expect(combined.aborted).toBe(false);
    controller.abort();
    expect(combined.aborted).toBe(true);
  });
});
