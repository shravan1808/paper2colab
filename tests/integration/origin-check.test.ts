import { describe, it, expect, afterEach } from "vitest";
import { POST as generatePost } from "@/app/api/generate/route";
import { POST as gistPost } from "@/app/api/colab-gist/route";
import { resetAllRateLimiters } from "@/lib/rate-limit";

describe("v2 Task 8: POST Route Origin Protection", () => {
  afterEach(() => {
    resetAllRateLimiters();
  });

  it("returns 403 on cross-origin POST to /api/generate", async () => {
    const res = await generatePost(
      new Request("http://localhost:3000/api/generate", {
        method: "POST",
        headers: {
          host: "localhost:3000",
          origin: "https://evil-site.example",
        },
        body: new FormData(),
      })
    );

    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toContain("Cross-origin");
  });

  it("returns 403 on cross-origin POST to /api/colab-gist", async () => {
    const res = await gistPost(
      new Request("http://localhost:3000/api/colab-gist", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          host: "localhost:3000",
          origin: "https://evil-site.example",
        },
        body: "{}",
      })
    );

    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toContain("Cross-origin");
  });
});
