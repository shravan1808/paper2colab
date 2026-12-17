import { describe, it, expect, afterEach } from "vitest";
import { POST as generatePost } from "@/app/api/generate/route";
import { POST as gistPost } from "@/app/api/colab-gist/route";
import { resetAllRateLimiters } from "@/lib/rate-limit";
import nextConfig from "../../next.config.mjs";

describe("v2 Task 9: Security Hardening Regression Suite", () => {
  afterEach(() => {
    resetAllRateLimiters();
  });

  it("enforces security headers, Origin checks, %PDF- magic bytes, Zod enums, and rate limiting together", async () => {
    // 1. Security headers present
    const rules = await nextConfig.headers!();
    const globalRule = rules.find((r) => r.source === "/(.*)");
    const keys = (globalRule?.headers ?? []).map((h) => h.key.toLowerCase());
    expect(keys).toContain("content-security-policy");
    expect(keys).toContain("x-frame-options");
    expect(keys).toContain("x-content-type-options");

    // 2. Cross-origin POST rejected with 403
    const crossOriginRes = await generatePost(
      new Request("http://localhost:3000/api/generate", {
        method: "POST",
        headers: { host: "localhost:3000", origin: "https://evil.example" },
        body: new FormData(),
      })
    );
    expect(crossOriginRes.status).toBe(403);

    // 3. Spoofed PDF without %PDF- rejected with 400
    const spoofedForm = new FormData();
    spoofedForm.append("apiKey", "AQ.Ab8RN6TestKey1234567890abcdef");
    spoofedForm.append(
      "file",
      new File([Buffer.from("not a pdf")], "fake.pdf", {
        type: "application/pdf",
      })
    );
    const spoofedRes = await generatePost(
      new Request("http://localhost:3000/api/generate", {
        method: "POST",
        headers: { "x-forwarded-for": "198.51.100.77" },
        body: spoofedForm,
      })
    );
    expect(spoofedRes.status).toBe(400);

    // 4. Invalid Zod enum rejected with 400
    const badEnumForm = new FormData();
    badEnumForm.append("apiKey", "AQ.Ab8RN6TestKey1234567890abcdef");
    badEnumForm.append("model", "unknown-model");
    badEnumForm.append(
      "file",
      new File([Buffer.from("%PDF-1.4\n%%EOF")], "real.pdf", {
        type: "application/pdf",
      })
    );
    const badEnumRes = await generatePost(
      new Request("http://localhost:3000/api/generate", {
        method: "POST",
        headers: { "x-forwarded-for": "198.51.100.78" },
        body: badEnumForm,
      })
    );
    expect(badEnumRes.status).toBe(400);

    // 5. Rate limiter blocks excess requests with 429 + Retry-After on /api/colab-gist
    for (let i = 0; i < 20; i += 1) {
      await gistPost(
        new Request("http://localhost:3000/api/colab-gist", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": "198.51.100.88",
          },
          body: "{}",
        })
      );
    }
    const limited = await gistPost(
      new Request("http://localhost:3000/api/colab-gist", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "198.51.100.88",
        },
        body: "{}",
      })
    );
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get("Retry-After"))).toBeGreaterThanOrEqual(1);
  });
});
