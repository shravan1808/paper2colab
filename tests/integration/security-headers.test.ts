import { describe, it, expect } from "vitest";
import nextConfig from "../../next.config.mjs";

describe("v2 Task 1: Dependencies & HTTP Security Headers", () => {
  it("resolves zod and katex packages", async () => {
    const zodMod = await import("zod");
    const katexMod = await import("katex");
    expect(typeof zodMod.z?.object).toBe("function");
    expect(typeof katexMod.default?.renderToString).toBe("function");
  });

  it("configures strict HTTP security headers on all routes", async () => {
    expect(typeof nextConfig.headers).toBe("function");
    const rules = await nextConfig.headers!();
    const globalRule = rules.find((r) => r.source === "/(.*)");
    expect(globalRule).toBeDefined();

    const headerMap = new Map(
      (globalRule?.headers ?? []).map((h) => [h.key.toLowerCase(), h.value])
    );

    const csp = headerMap.get("content-security-policy") ?? "";
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(headerMap.get("x-frame-options")).toBe("DENY");
    expect(headerMap.get("x-content-type-options")).toBe("nosniff");
    expect(headerMap.get("referrer-policy")).toBe("no-referrer");
    expect(headerMap.get("permissions-policy")).toContain("camera=()");
  });
});
