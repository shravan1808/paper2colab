import { describe, it, expect, vi, afterEach } from "vitest";
import { POST } from "@/app/api/colab-gist/route";

describe("POST /api/colab-gist integration", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns 400 when GitHub token is missing", async () => {
    const req = new Request("http://localhost:3000/api/colab-gist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        githubToken: "",
        filename: "paper.ipynb",
        notebook: { nbformat: 4, nbformat_minor: 5, cells: [] },
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain("GitHub token");
  });

  it("publishes an unlisted gist and returns the Google Colab gist URL", async () => {
    const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      expect(String(url)).toBe("https://api.github.com/gists");
      const parsed = JSON.parse(String(init?.body ?? "{}"));
      expect(parsed.public).toBe(false);
      expect(parsed.files["grpo-tutorial.ipynb"]).toBeDefined();

      return new Response(
        JSON.stringify({
          id: "abc123def456",
          html_url: "https://gist.github.com/researcher/abc123def456",
          owner: { login: "researcher" },
        }),
        { status: 201, headers: { "Content-Type": "application/json" } }
      );
    });

    vi.stubGlobal("fetch", fetchMock);

    const req = new Request("http://localhost:3000/api/colab-gist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        githubToken: "ghp_testtoken1234567890",
        filename: "grpo-tutorial.ipynb",
        description: "GRPO Tutorial",
        notebook: {
          nbformat: 4,
          nbformat_minor: 5,
          metadata: { kernelspec: { name: "python3", display_name: "Python 3" }, language_info: { name: "python" }, colab: { name: "GRPO.ipynb", provenance: [] } },
          cells: [],
        },
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.colabUrl).toBe(
      "https://colab.research.google.com/gist/researcher/abc123def456/grpo-tutorial.ipynb"
    );
    expect(body.gistUrl).toBe(
      "https://gist.github.com/researcher/abc123def456"
    );
  });
});
