import { test, expect } from "@playwright/test";

test.describe("Task 7: Interactive Jupyter Notebook Cell Previewer", () => {
  test("renders notebook title, sections, markdown/code cells, and copies cell source", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);

    const mockResult = {
      filename: "grpo-reasoning.ipynb",
      spec: {
        title: "GRPO Policy Optimization — Replication Tutorial",
        paperTitle: "DeepSeekMath: Pushing the Limits of Mathematical Reasoning",
        summary:
          "Group Relative Policy Optimization without critic networks, demonstrated on realistic multi-step synthetic symbolic reasoning trajectories.",
        sections: [
          {
            title: "1. Mathematical Formulation",
            cells: [
              {
                cellType: "markdown",
                source:
                  "# Group Relative Policy Optimization\n\nComputes group-normalized advantages across $G$ sampled completions.",
              },
            ],
          },
          {
            title: "2. Synthetic Reasoning Benchmark & Advantage Estimator",
            cells: [
              {
                cellType: "code",
                source:
                  "import torch\n\ndef compute_grpo_advantages(rewards: torch.Tensor) -> torch.Tensor:\n    mean = rewards.mean(dim=-1, keepdim=True)\n    std = rewards.std(dim=-1, keepdim=True).clamp(min=1e-6)\n    return (rewards - mean) / std",
              },
            ],
          },
        ],
      },
      notebook: {
        nbformat: 4,
        nbformat_minor: 5,
        metadata: {
          colab: { name: "GRPO.ipynb", provenance: [], accelerator: "GPU" },
          kernelspec: { name: "python3", display_name: "Python 3" },
          language_info: { name: "python" },
        },
        cells: [],
      },
    };

    await page.route("**/api/generate", async (route) => {
      const body = [
        { type: "stage", stage: "assemble", message: "Done", elapsedMs: 300 },
        { type: "complete", result: mockResult },
      ]
        .map((e) => `data: ${JSON.stringify(e)}\n\n`)
        .join("");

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
      name: "grpo-reasoning.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n%%EOF"),
    });

    await page.getByTestId("generate-button").click();

    const previewer = page.getByTestId("notebook-previewer");
    await expect(previewer).toBeVisible();
    await expect(previewer).toContainText(
      "GRPO Policy Optimization — Replication Tutorial"
    );
    await expect(previewer).toContainText("1. Mathematical Formulation");
    await expect(previewer).toContainText(
      "2. Synthetic Reasoning Benchmark & Advantage Estimator"
    );

    const cells = page.getByTestId("notebook-cell");
    await expect(cells).toHaveCount(2);

    await page.screenshot({
      path: "tests/screenshots/task7-01-previewer-loaded.png",
      fullPage: true,
    });

    const copyBtn = page.getByTestId("copy-cell-button").nth(1);
    await copyBtn.click();
    await expect(copyBtn).toContainText("Copied");

    await page.screenshot({
      path: "tests/screenshots/task7-02-cell-copied.png",
      fullPage: true,
    });
  });
});
