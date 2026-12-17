import { test, expect } from "@playwright/test";

test.describe("v2 Task 7: KaTeX LaTeX Math Rendering", () => {
  test("renders inline and display LaTeX equations cleanly with KaTeX", async ({
    page,
  }) => {
    const mockResult = {
      filename: "attention-math.ipynb",
      spec: {
        title: "Scaled Dot-Product Attention — Math Walkthrough",
        paperTitle: "Attention Is All You Need",
        summary: "Verifying KaTeX inline and display math rendering.",
        sections: [
          {
            title: "1. Mathematical Formulation",
            cells: [
              {
                cellType: "markdown",
                source: [
                  "## Scaled Dot-Product Attention",
                  "",
                  "Given queries $Q \\in \\mathbb{R}^{n \\times d_k}$ and keys $K$, the attention weights are:",
                  "",
                  "$$",
                  "\\text{Attention}(Q, K, V) = \\text{softmax}\\left(\\frac{QK^T}{\\sqrt{d_k}}\\right)V",
                  "$$",
                  "",
                  "Untrusted links like $\\href{javascript:alert(1)}{x}$ are neutralized by `trust: false`.",
                ].join("\n"),
              },
            ],
          },
        ],
      },
      notebook: {
        nbformat: 4,
        nbformat_minor: 5,
        metadata: {
          colab: { name: "Attention.ipynb", provenance: [], accelerator: "GPU" },
          kernelspec: { name: "python3", display_name: "Python 3" },
          language_info: { name: "python" },
        },
        cells: [],
      },
      safetyFindings: [],
    };

    await page.route("**/api/generate", async (route) => {
      const body = `data: ${JSON.stringify({ type: "complete", result: mockResult })}\n\n`;
      await route.fulfill({
        status: 200,
        contentType: "text/event-stream; charset=utf-8",
        body,
      });
    });

    await page.goto("/");
    await page
      .getByTestId("gemini-key-input")
      .fill("AQ.Ab8RN6TestKey1234567890abcdef");
    await page.getByTestId("pdf-file-input").setInputFiles({
      name: "attention-math.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n%%EOF"),
    });
    await page.getByTestId("generate-button").click();

    const previewer = page.getByTestId("notebook-previewer");
    await expect(previewer).toBeVisible();

    const displayMath = previewer.locator(".katex-display");
    await expect(displayMath).toHaveCount(1);

    const katexNodes = previewer.locator(".katex");
    const count = await katexNodes.count();
    expect(count).toBeGreaterThanOrEqual(3);

    // Ensure trust: false does not render javascript: href links
    await expect(previewer.locator('a[href^="javascript:"]')).toHaveCount(0);

    await page.screenshot({
      path: "tests/screenshots/v2-task7-01-katex-math.png",
      fullPage: true,
    });
  });
});
