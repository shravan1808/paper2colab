import { describe, it, expect, vi, afterEach } from "vitest";
import { POST as generatePost } from "@/app/api/generate/route";
import { POST as gistPost } from "@/app/api/colab-gist/route";
import { resetAllRateLimiters } from "@/lib/rate-limit";

describe("v2 Task 4: Rate Limiting & Upstream Timeouts", () => {
  afterEach(() => {
    resetAllRateLimiters();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("returns 429 with Retry-After header when /api/generate rate limit is exceeded", async () => {
    for (let i = 0; i < 10; i += 1) {
      const form = new FormData();
      form.append("apiKey", "bad");
      const res = await generatePost(
        new Request("http://localhost:3000/api/generate", {
          method: "POST",
          headers: { "x-forwarded-for": "203.0.113.42" },
          body: form,
        })
      );
      expect(res.status).toBe(400);
    }

    const limitedRes = await generatePost(
      new Request("http://localhost:3000/api/generate", {
        method: "POST",
        headers: { "x-forwarded-for": "203.0.113.42" },
        body: new FormData(),
      })
    );

    expect(limitedRes.status).toBe(429);
    const retryAfter = Number(limitedRes.headers.get("Retry-After"));
    expect(retryAfter).toBeGreaterThanOrEqual(1);
    const body = await limitedRes.json();
    expect(body.error).toContain("Rate limit");
  });

  it("returns 429 with Retry-After header when /api/colab-gist rate limit is exceeded", async () => {
    for (let i = 0; i < 20; i += 1) {
      const res = await gistPost(
        new Request("http://localhost:3000/api/colab-gist", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": "203.0.113.99",
          },
          body: "{}",
        })
      );
      expect(res.status).toBe(400);
    }

    const limitedRes = await gistPost(
      new Request("http://localhost:3000/api/colab-gist", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "203.0.113.99",
        },
        body: "{}",
      })
    );

    expect(limitedRes.status).toBe(429);
    expect(Number(limitedRes.headers.get("Retry-After"))).toBeGreaterThanOrEqual(
      1
    );
  });

  it("passes timeout-aware AbortSignal to upstream fetch calls and maps TimeoutError to 504 in /api/colab-gist", async () => {
    const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      throw new DOMException("The operation timed out", "TimeoutError");
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await gistPost(
      new Request("http://localhost:3000/api/colab-gist", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "198.51.100.20",
        },
        body: JSON.stringify({
          githubToken: "ghp_testtoken1234567890",
          filename: "timeout.ipynb",
          notebook: {
            nbformat: 4,
            nbformat_minor: 5,
            metadata: {
              kernelspec: { name: "python3", display_name: "Python 3" },
              language_info: { name: "python" },
            },
            cells: [],
          },
        }),
      })
    );

    expect(res.status).toBe(504);
    const body = await res.json();
    expect(body.error).toContain("timed out");
  });
});
