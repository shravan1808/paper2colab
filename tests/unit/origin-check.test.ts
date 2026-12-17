import { describe, it, expect } from "vitest";
import { verifySameOrigin } from "@/lib/security/origin-check";

describe("v2 Task 8: verifySameOrigin", () => {
  it("allows requests without an Origin header and same-origin requests", () => {
    const noOrigin = new Request("http://localhost:3000/api/generate", {
      method: "POST",
    });
    expect(verifySameOrigin(noOrigin)).toBeNull();

    const sameOrigin = new Request("http://localhost:3000/api/generate", {
      method: "POST",
      headers: {
        host: "localhost:3000",
        origin: "http://localhost:3000",
      },
    });
    expect(verifySameOrigin(sameOrigin)).toBeNull();

    const proxiedSameOrigin = new Request("http://internal:3000/api/generate", {
      method: "POST",
      headers: {
        "x-forwarded-host": "paper2colab.example.com",
        origin: "https://paper2colab.example.com",
      },
    });
    expect(verifySameOrigin(proxiedSameOrigin)).toBeNull();
  });

  it("rejects mismatched cross-origin and malformed Origin headers with 403", async () => {
    const crossOrigin = new Request("http://localhost:3000/api/generate", {
      method: "POST",
      headers: {
        host: "localhost:3000",
        origin: "https://attacker.example",
      },
    });
    const res = verifySameOrigin(crossOrigin);
    expect(res).not.toBeNull();
    expect(res!.status).toBe(403);
    const body = await res!.json();
    expect(body.error).toContain("Cross-origin");

    const malformed = new Request("http://localhost:3000/api/generate", {
      method: "POST",
      headers: {
        host: "localhost:3000",
        origin: "not-a-valid-url",
      },
    });
    const res2 = verifySameOrigin(malformed);
    expect(res2?.status).toBe(403);
  });
});
