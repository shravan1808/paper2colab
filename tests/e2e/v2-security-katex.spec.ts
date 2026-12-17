import { test, expect } from "@playwright/test";

test.describe("v2 Task 9: Combined Sprint v2 Security & KaTeX E2E Regression", () => {
  test("verifies live security headers, %PDF- rejection, live API 403/400 guards, KaTeX rendering, and safety warnings", async ({
    page,
    request,
  }) => {
    // 1. Live server security headers
    const pageRes = await page.goto("/");
    expect(pageRes?.headers()["x-frame-options"]).toBe("DENY");
    expect(pageRes?.headers()["x-content-type-options"]).toBe("nosniff");
    expect(pageRes?.headers()["content-security-policy"]).toContain(
      "default-src 'self'"
    );

    // 2. Live API cross-origin 403 check
    const crossOriginApi = await request.post("/api/colab-gist", {
      headers: {
        Origin: "https://attacker.example",
        "Content-Type": "application/json",
      },
      data: {},
    });
    expect(crossOriginApi.status()).toBe(403);

    // 3. Client-side %PDF- magic-byte rejection
    await page
      .getByTestId("gemini-key-input")
      .fill("AQ.Ab8RN6TestKey1234567890abcdef");
    await page.getByTestId("pdf-file-input").setInputFiles({
      name: "spoofed.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("<html>not a real pdf</html>"),
    });
    await expect(page.getByTestId("pdf-error")).toContainText("%PDF-");

    // 4. Combined KaTeX math + code-safety warning UI flow
    const mockResult = {
      filename: "v2-regression.ipynb",
      spec: {
        title: "Variational Inference — Sprint v2 Regression",
        paperTitle: "Auto-Encoding Variational Bayes",
        summary: "ELBO derivation with KaTeX and safety flag verification.",
        sections: [
          {
            title: "1. ELBO Formulation",
            cells: [
              {
                cellType: "markdown",
                source:
                  "Maximize $\\mathcal{L}(\\theta, \\phi; x)$:\n\n$$\n\\log p_\\theta(x) \\ge \\mathbb{E}_{q_\\phi(z|x)}[\\log p_\\theta(x|z)] - D_{KL}(q_\\phi(z|x) \\| p(z))\n$$",
              },
              {
                cellType: "code",
                source: "import os\nos.system('echo unsafe')",
              },
            ],
          },
        ],
      },
      notebook: {
        nbformat: 4,
        nbformat_minor: 5,
        metadata: {
          colab: { name: "VAE.ipynb", provenance: [], accelerator: "GPU" },
          kernelspec: { name: "python3", display_name: "Python 3" },
          language_info: { name: "python" },
        },
        cells: [],
      },
      safetyFindings: [
        {
          cellIndex: 2,
          sectionTitle: "1. ELBO Formulation",
          ruleId: "os-system",
          severity: "high",
          message: "Executes OS commands via os.system/popen/exec.",
          matchedText: "os.system(",
        },
      ],
    };

    await page.route("**/api/generate", async (route) => {
      const body = `data: ${JSON.stringify({ type: "complete", result: mockResult })}\n\n`;
      await route.fulfill({
        status: 200,
        contentType: "text/event-stream; charset=utf-8",
        body,
      });
    });

    await page.getByTestId("pdf-file-input").setInputFiles({
      name: "vae-paper.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n%%EOF"),
    });
    await page.getByTestId("generate-button").click();

    const previewer = page.getByTestId("notebook-previewer");
    await expect(previewer).toBeVisible();
    await expect(previewer.locator(".katex-display")).toHaveCount(1);
    await expect(page.getByTestId("safety-warning-banner")).toContainText(
      "Code [2]"
    );
    await expect(page.getByTestId("cell-safety-badge")).toHaveCount(1);

    await page.screenshot({
      path: "tests/screenshots/v2-task9-01-regression-complete.png",
      fullPage: true,
    });
  });
});
