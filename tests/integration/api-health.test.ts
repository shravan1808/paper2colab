import { describe, it, expect } from "vitest";
import nextConfig from "../../next.config.mjs";

describe("v3 Task 1: Standalone Build Config & Health Check Endpoint", () => {
  it("enables standalone output mode in next.config.mjs", () => {
    expect(nextConfig.output).toBe("standalone");
  });

  it("GET /api/health returns 200 with ok status and no-store cache header", async () => {
    const { GET } = await import("@/app/api/health/route");
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");

    const payload = (await response.json()) as {
      status: string;
      service?: string;
      timestamp?: string;
    };
    expect(payload.status).toBe("ok");
    expect(payload.service).toBe("paper2colab");
    expect(typeof payload.timestamp).toBe("string");
    expect(Number.isNaN(Date.parse(payload.timestamp!))).toBe(false);
  });
});
