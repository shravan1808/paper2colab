import { describe, it, expect, vi, afterEach } from "vitest";
import { parseArxivTarget, fetchArxivPdf } from "@/lib/arxiv";
import {
  buildColabNotebook,
  withSafetyDisclaimer,
  SAFETY_DISCLAIMER_HEADING,
} from "@/lib/notebook-builder";
import type { GeneratedNotebookSpec } from "@/types/notebook";

describe("v3 Task 2: arXiv Parser, SSRF Protection & Notebook Safety Disclaimer", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("parses valid arXiv abs/pdf URLs and bare IDs into canonical HTTPS PDF URLs", () => {
    expect(parseArxivTarget("https://arxiv.org/abs/2403.03507v2")).toEqual({
      paperId: "2403.03507v2",
      canonicalPdfUrl: "https://arxiv.org/pdf/2403.03507v2.pdf",
      filename: "2403.03507v2.pdf",
    });

    expect(parseArxivTarget("http://www.arxiv.org/pdf/1706.03762.pdf")).toEqual({
      paperId: "1706.03762",
      canonicalPdfUrl: "https://arxiv.org/pdf/1706.03762.pdf",
      filename: "1706.03762.pdf",
    });

    expect(parseArxivTarget("arXiv:2403.03507v2")).toEqual({
      paperId: "2403.03507v2",
      canonicalPdfUrl: "https://arxiv.org/pdf/2403.03507v2.pdf",
      filename: "2403.03507v2.pdf",
    });
  });

  it("rejects non-arXiv, loopback, metadata IP, and credential-bearing URLs (SSRF protection)", () => {
    const maliciousInputs = [
      "http://127.0.0.1:8080/pdf/2403.03507.pdf",
      "http://169.254.169.254/latest/meta-data/",
      "http://localhost:3000/api/health",
      "https://arxiv.org.attacker.com/pdf/2403.03507.pdf",
      "https://user:pass@arxiv.org/pdf/2403.03507.pdf",
      "file:///etc/passwd",
      "not-an-arxiv-id",
    ];

    for (const input of maliciousInputs) {
      expect(() => parseArxivTarget(input)).toThrow();
    }
  });

  it("rejects fetched arXiv responses lacking %PDF- magic bytes", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        return new Response("<html>Not a PDF</html>", {
          status: 200,
          headers: { "Content-Type": "text/html" },
        });
      })
    );

    await expect(
      fetchArxivPdf("https://arxiv.org/abs/2403.03507v2")
    ).rejects.toThrow(/%PDF-/);
  });

  it("withSafetyDisclaimer prepends an explicit Colab safety disclaimer once", () => {
    const spec: GeneratedNotebookSpec = {
      title: "Test",
      paperTitle: "Test Paper",
      summary: "Summary",
      sections: [
        {
          title: "1. Setup",
          cells: [{ cellType: "code", source: "print(1)" }],
        },
      ],
    };

    const baseNb = buildColabNotebook(spec);
    const safeOnce = withSafetyDisclaimer(baseNb);
    const safeTwice = withSafetyDisclaimer(safeOnce);

    expect(safeOnce.cells).toHaveLength(2);
    expect(safeOnce.cells[0].cell_type).toBe("markdown");
    expect(safeOnce.cells[0].source.join("")).toContain(
      SAFETY_DISCLAIMER_HEADING
    );
    expect(safeTwice.cells).toHaveLength(2);
  });
});
