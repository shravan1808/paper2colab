import { describe, it, expect, vi, afterEach } from "vitest";
import { POST } from "@/app/api/generate/route";
import { resetAllRateLimiters } from "@/lib/rate-limit";
import type { GenerationStreamEvent } from "@/types/notebook";

function parseSseEvents(rawText: string): GenerationStreamEvent[] {
  return rawText
    .split("\n\n")
    .map((block) => block.trim())
    .filter((block) => block.startsWith("data: "))
    .map((block) => JSON.parse(block.slice(6)) as GenerationStreamEvent);
}

describe("v3 Task 2: POST /api/generate arXiv URL ingestion", () => {
  afterEach(() => {
    resetAllRateLimiters();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("rejects SSRF arxivUrl values with 400 before performing any outbound fetch", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const form = new FormData();
    form.append("apiKey", "AIzaSyTestGeminiKey1234567890abcdef");
    form.append("arxivUrl", "http://169.254.169.254/latest/meta-data/");

    const req = new Request("http://localhost:3000/api/generate", {
      method: "POST",
      body: form,
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error?: string };
    expect(body.error).toMatch(/arXiv/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fetches PDF from canonical arxiv.org URL and streams notebook generation", async () => {
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      const target = String(url);
      if (target === "https://arxiv.org/pdf/2403.03507v2.pdf") {
        return new Response(Buffer.from("%PDF-1.5\n%mock-arxiv-pdf\n%%EOF"), {
          status: 200,
          headers: { "Content-Type": "application/pdf" },
        });
      }

      if (target.startsWith("https://generativelanguage.googleapis.com/")) {
        const mockSpec = {
          title: "Test arXiv Replication",
          paperTitle: "arXiv 2403.03507v2",
          summary: "Mocked generation from arXiv PDF.",
          sections: [
            {
              title: "1. Setup",
              cells: [{ cellType: "code", source: "print('arxiv ok')" }],
            },
          ],
        };
        const stream = new ReadableStream({
          start(controller) {
            controller.enqueue(
              new TextEncoder().encode(
                `data: ${JSON.stringify({
                  candidates: [
                    { content: { parts: [{ text: JSON.stringify(mockSpec) }] } },
                  ],
                })}\n\n`
              )
            );
            controller.close();
          },
        });
        return new Response(stream, {
          status: 200,
          headers: { "Content-Type": "text/event-stream" },
        });
      }

      throw new Error(`Unexpected outbound fetch target: ${target}`);
    });

    vi.stubGlobal("fetch", fetchMock);

    const form = new FormData();
    form.append("apiKey", "AIzaSyTestGeminiKey1234567890abcdef");
    form.append("arxivUrl", "https://arxiv.org/abs/2403.03507v2");

    const req = new Request("http://localhost:3000/api/generate", {
      method: "POST",
      body: form,
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const events = parseSseEvents(await res.text());
    const complete = events.find((e) => e.type === "complete");
    expect(complete).toBeDefined();
    if (complete?.type === "complete") {
      expect(complete.result.filename).toBe("2403-03507v2.ipynb");
    }
  });
});
