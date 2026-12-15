import { describe, it, expect, vi, afterEach } from "vitest";
import { POST } from "@/app/api/generate/route";
import type { GenerationStreamEvent } from "@/types/notebook";

function parseSseEvents(rawText: string): GenerationStreamEvent[] {
  return rawText
    .split("\n\n")
    .map((block) => block.trim())
    .filter((block) => block.startsWith("data: "))
    .map((block) => JSON.parse(block.slice(6)) as GenerationStreamEvent);
}

describe("POST /api/generate integration", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns 400 when OpenAI API key is missing or invalid", async () => {
    const form = new FormData();
    form.append("apiKey", "bad-key");
    form.append(
      "file",
      new File([Buffer.from("%PDF-1.4\n%%EOF")], "paper.pdf", {
        type: "application/pdf",
      })
    );

    const req = new Request("http://localhost:3000/api/generate", {
      method: "POST",
      body: form,
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain("OpenAI API key");
  });

  it("returns 400 when PDF file is missing or invalid", async () => {
    const form = new FormData();
    form.append("apiKey", "sk-proj-validtestkey1234567890");
    form.append(
      "file",
      new File([Buffer.from("plain text")], "notes.txt", {
        type: "text/plain",
      })
    );

    const req = new Request("http://localhost:3000/api/generate", {
      method: "POST",
      body: form,
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain("PDF");
  });

  it("streams stage/delta SSE events from gpt-5.4 and emits assembled nbformat v4.5 notebook", async () => {
    const mockSpec = {
      title: "Diffusion Policy Replication Tutorial",
      paperTitle: "Diffusion Policy",
      summary: "Score-based action generation on realistic synthetic 2D manipulation trajectories.",
      sections: [
        {
          title: "1. Setup & Synthetic Trajectory Generator",
          cells: [
            {
              cellType: "markdown",
              source: "# Diffusion Policy\n\nScore matching over action horizons.",
            },
            {
              cellType: "code",
              source: "import torch\nprint('ready')",
            },
          ],
        },
      ],
    };

    const jsonString = JSON.stringify(mockSpec);
    const part1 = jsonString.slice(0, 60);
    const part2 = jsonString.slice(60);

    const ssePayload = [
      `event: response.created\ndata: ${JSON.stringify({ type: "response.created" })}\n\n`,
      `event: response.reasoning_summary_text.delta\ndata: ${JSON.stringify({ type: "response.reasoning_summary_text.delta", delta: "Extracting DDPM noise schedule equations..." })}\n\n`,
      `event: response.output_text.delta\ndata: ${JSON.stringify({ type: "response.output_text.delta", delta: part1 })}\n\n`,
      `event: response.output_text.delta\ndata: ${JSON.stringify({ type: "response.output_text.delta", delta: part2 })}\n\n`,
      `event: response.completed\ndata: ${JSON.stringify({ type: "response.completed", response: { output_text: jsonString } })}\n\n`,
    ].join("");

    const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const payload = JSON.parse(String(init?.body ?? "{}"));
      expect(payload.model).toBe("gpt-5.4");
      expect(payload.stream).toBe(true);
      expect(payload.reasoning?.effort).toBe("high");

      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(ssePayload));
          controller.close();
        },
      });

      return new Response(stream, {
        status: 200,
        headers: { "Content-Type": "text/event-stream" },
      });
    });

    vi.stubGlobal("fetch", fetchMock);

    const form = new FormData();
    form.append("apiKey", "sk-proj-validtestkey1234567890");
    form.append("reasoningEffort", "high");
    form.append("framework", "PyTorch");
    form.append(
      "file",
      new File([Buffer.from("%PDF-1.4\n%%EOF")], "diffusion-policy.pdf", {
        type: "application/pdf",
      })
    );

    const req = new Request("http://localhost:3000/api/generate", {
      method: "POST",
      body: form,
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("text/event-stream");

    const text = await res.text();
    const events = parseSseEvents(text);

    const stages = events.filter((e) => e.type === "stage");
    const deltas = events.filter((e) => e.type === "delta");
    const complete = events.find((e) => e.type === "complete");

    expect(stages.length).toBeGreaterThanOrEqual(2);
    expect(deltas.some((d) => d.type === "delta" && d.text.includes("DDPM"))).toBe(true);
    expect(complete).toBeDefined();

    if (complete?.type === "complete") {
      expect(complete.result.filename).toBe("diffusion-policy.ipynb");
      expect(complete.result.notebook.nbformat).toBe(4);
      expect(complete.result.notebook.nbformat_minor).toBe(5);
      expect(complete.result.notebook.cells).toHaveLength(2);
    }
  });
});
