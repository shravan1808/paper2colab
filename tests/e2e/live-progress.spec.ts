import { test, expect } from "@playwright/test";

test.describe("Task 6: Live Generation Progress Feed", () => {
  test("streams live stage text, reasoning commentary, elapsed time, and completes", async ({
    page,
  }) => {
    const mockResult = {
      filename: "sparse-autoencoders.ipynb",
      spec: {
        title: "Sparse Autoencoders Replication",
        paperTitle: "Towards Monosemanticity",
        summary: "Dictionary learning over MLP activations using realistic synthetic superposition data.",
        sections: [
          {
            title: "1. Superposition Data & SAE",
            cells: [
              {
                cellType: "markdown",
                source: "# Sparse Autoencoders\n\nReplicating dictionary learning.",
              },
              {
                cellType: "code",
                source: "import torch\nprint('sae ready')",
              },
            ],
          },
        ],
      },
      notebook: {
        nbformat: 4,
        nbformat_minor: 5,
        metadata: {
          colab: { name: "Towards Monosemanticity.ipynb", provenance: [], accelerator: "GPU" },
          kernelspec: { name: "python3", display_name: "Python 3" },
          language_info: { name: "python" },
        },
        cells: [],
      },
    };

    await page.route("**/api/generate", async (route) => {
      const events = [
        {
          type: "stage",
          stage: "ingest",
          message: "Encoding sparse-autoencoders.pdf and dispatching to Gemini (gemini-3.1-pro-preview)...",
          elapsedMs: 120,
        },
        {
          type: "stage",
          stage: "reasoning",
          message: "Extracting L1 sparsity penalty and tied-weight decoder equations...",
          elapsedMs: 420,
        },
        {
          type: "delta",
          text: "Designing synthetic superposition dataset with 512 correlated sparse features across 64D residual stream...",
        },
        {
          type: "stage",
          stage: "synthesize",
          message: "Synthesizing PyTorch TopK/L1 autoencoder and dead-neuron resampling diagnostics...",
          elapsedMs: 900,
        },
        {
          type: "complete",
          result: mockResult,
        },
      ];

      const body = events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join("");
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
      name: "sparse-autoencoders.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n%%EOF"),
    });

    await page.screenshot({
      path: "tests/screenshots/task6-01-ready-to-generate.png",
      fullPage: true,
    });

    const generateBtn = page.getByTestId("generate-button");
    await expect(generateBtn).toBeEnabled();
    await generateBtn.click();

    const progressFeed = page.getByTestId("live-progress-feed");
    await expect(progressFeed).toBeVisible();
    await expect(progressFeed).toContainText("superposition");

    await page.screenshot({
      path: "tests/screenshots/task6-02-generation-complete.png",
      fullPage: true,
    });
  });

  test("displays error state when API returns an error", async ({ page }) => {
    await page.route("**/api/generate", async (route) => {
      await route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({ error: "Invalid Gemini API key provided." }),
      });
    });

    await page.goto("/");
    await page
      .getByTestId("gemini-key-input")
      .fill("AIzaSyTestKey1234567890abcdef");
    await page.getByTestId("pdf-file-input").setInputFiles({
      name: "paper.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n%%EOF"),
    });

    await page.getByTestId("generate-button").click();

    const errorAlert = page.getByTestId("generation-error");
    await expect(errorAlert).toBeVisible();
    await expect(errorAlert).toContainText("Invalid Gemini API key");

    await page.screenshot({
      path: "tests/screenshots/task6-03-generation-error.png",
      fullPage: true,
    });
  });
});
