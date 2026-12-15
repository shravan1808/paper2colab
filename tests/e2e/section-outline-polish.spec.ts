import { test, expect } from "@playwright/test";

test.describe("Task 10: Section Outline Navigation & Responsive Polish", () => {
  test("displays section outline jump links and renders cleanly on desktop and mobile", async ({
    page,
  }) => {
    const mockResult = {
      filename: "moe-routing.ipynb",
      spec: {
        title: "Switch Transformers — Sparse MoE Replication",
        paperTitle: "Switch Transformers: Scaling to Trillion Parameter Models",
        summary:
          "Top-1 expert routing with auxiliary load-balancing loss on realistic synthetic multi-domain token streams.",
        sections: [
          {
            title: "1. Routing Formulation",
            cells: [{ cellType: "markdown", source: "# Routing Formulation" }],
          },
          {
            title: "2. Synthetic Multi-Domain Corpus",
            cells: [{ cellType: "code", source: "print('corpus')" }],
          },
          {
            title: "3. Load-Balanced MoE Layer",
            cells: [{ cellType: "code", source: "print('moe')" }],
          },
        ],
      },
      notebook: {
        nbformat: 4,
        nbformat_minor: 5,
        metadata: {
          colab: { name: "Switch.ipynb", provenance: [], accelerator: "GPU" },
          kernelspec: { name: "python3", display_name: "Python 3" },
          language_info: { name: "python" },
        },
        cells: [],
      },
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
      .fill("AIzaSyTestKey1234567890abcdef");
    await page.getByTestId("pdf-file-input").setInputFiles({
      name: "moe-routing.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n%%EOF"),
    });
    await page.getByTestId("generate-button").click();

    const outline = page.getByTestId("section-outline");
    await expect(outline).toBeVisible();

    const jumpLinks = page.getByTestId("section-jump-link");
    await expect(jumpLinks).toHaveCount(3);
    await expect(jumpLinks.nth(2)).toHaveAttribute("href", "#nb-section-2");

    await jumpLinks.nth(2).click();

    await page.screenshot({
      path: "tests/screenshots/task10-01-desktop-outline.png",
      fullPage: true,
    });

    // Mobile viewport responsiveness check
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(outline).toBeVisible();
    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1
    );
    expect(hasHorizontalOverflow).toBe(false);

    await page.screenshot({
      path: "tests/screenshots/task10-02-mobile-responsive.png",
      fullPage: true,
    });
  });
});
