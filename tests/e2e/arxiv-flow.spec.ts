import { test, expect } from "@playwright/test";

function buildMockEightSectionNotebook() {
  const sections = [
    "1. Paper Abstract, Notation & Replication Roadmap",
    "2. Colab Environment, Dependencies & Deterministic Config",
    "3. Mathematical Formulation & Core Mechanism",
    "4. Realistic Synthetic Data Generator & Exploratory Diagnostics",
    "5. Core Algorithm / Model Implementation (PyTorch)",
    "6. Training / Inference Loop & Convergence Verification",
    "7. Targeted Ablation / Sensitivity Study",
    "8. Researcher Takeaways & Extension Hooks",
  ].map((title, idx) => ({
    title,
    cells: [
      {
        cellType: "markdown" as const,
        source: `## ${title}\n\nMathematical formulation term $x_${idx + 1}$ with realistic diagnostics.`,
      },
      {
        cellType: "code" as const,
        source: `import math\nsection_id = ${idx + 1}\nprint(f"Section {section_id} ready")`,
      },
    ],
  }));

  const spec = {
    title: "arXiv 2403.03507v2 — Replication Tutorial",
    paperTitle: "arXiv 2403.03507v2 Replication",
    summary:
      "End-to-end 8-section PyTorch replication synthesized from an arXiv URL.",
    sections,
  };

  const cells = sections.flatMap((section, sIdx) =>
    section.cells.map((cell, cIdx) => {
      const id = `cell-${String(sIdx * 2 + cIdx + 1).padStart(3, "0")}`;
      if (cell.cellType === "markdown") {
        return {
          id,
          cell_type: "markdown" as const,
          metadata: {},
          source: cell.source.split("\n"),
        };
      }
      return {
        id,
        cell_type: "code" as const,
        execution_count: null,
        metadata: {},
        outputs: [],
        source: cell.source.split("\n"),
      };
    })
  );

  return {
    filename: "2403-03507v2.ipynb",
    spec,
    notebook: {
      nbformat: 4,
      nbformat_minor: 5,
      metadata: {
        colab: {
          name: "2403.03507v2.ipynb",
          provenance: [],
          accelerator: "GPU",
        },
        kernelspec: { name: "python3", display_name: "Python 3" },
        language_info: { name: "python" },
      },
      cells,
    },
    safetyFindings: [],
  };
}

test.describe("v3 Task 3: arXiv URL E2E User Flow with Step Screenshots", () => {
  test("enters API key, submits arXiv URL, shows loading progress, renders 8 sections, and downloads valid .ipynb with safety disclaimer", async ({
    page,
  }) => {
    const mockResult = buildMockEightSectionNotebook();
    let capturedArxivUrl: string | null = null;

    await page.route("**/api/generate", async (route) => {
      const postData = route.request().postData() ?? "";
      const match = postData.match(/name="arxivUrl"\r?\n\r?\n([^\r\n]+)/);
      capturedArxivUrl = match?.[1] ?? null;

      await new Promise((r) => setTimeout(r, 350));

      const events = [
        {
          type: "stage",
          stage: "upload",
          message: "Fetching PDF from arxiv.org and analyzing equations...",
          elapsedMs: 120,
        },
        {
          type: "delta",
          text: "Deriving core algorithm formulation and 8 replication sections...",
        },
        {
          type: "complete",
          result: mockResult,
        },
      ];

      await route.fulfill({
        status: 200,
        contentType: "text/event-stream; charset=utf-8",
        body: events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(""),
      });
    });

    await page.goto("/");
    await page.screenshot({
      path: "tests/screenshots/v3-task3-01-initial-workbench.png",
      fullPage: true,
    });

    // Step 1: Enter Gemini API key
    await page
      .getByTestId("gemini-key-input")
      .fill("AIzaSyTestGeminiKey1234567890abcdef");
    await expect(page.getByTestId("api-key-status")).toContainText("Valid format");

    // Step 2: Switch to arXiv URL tab and enter URL
    await page.getByTestId("source-tab-arxiv").click();
    const arxivInput = page.getByTestId("arxiv-url-input");
    await expect(arxivInput).toBeVisible();
    await arxivInput.fill("https://arxiv.org/abs/2403.03507v2");
    await expect(page.getByTestId("arxiv-ready-badge")).toBeVisible();

    await page.screenshot({
      path: "tests/screenshots/v3-task3-02-apikey-and-arxiv-ready.png",
      fullPage: true,
    });

    // Step 3: Click Generate and verify loading spinner / progress feed
    await page.getByTestId("generate-button").click();
    await expect(page.getByTestId("live-progress-feed")).toBeVisible();
    await expect(page.getByTestId("progress-spinner")).toBeVisible();

    await page.screenshot({
      path: "tests/screenshots/v3-task3-03-generating-spinner.png",
      fullPage: true,
    });

    // Step 4: Wait for 8-section notebook previewer
    await expect(page.getByTestId("notebook-previewer")).toBeVisible();
    await expect(page.getByTestId("section-jump-link")).toHaveCount(8);
    expect(capturedArxivUrl).toBe("https://arxiv.org/abs/2403.03507v2");

    await page.screenshot({
      path: "tests/screenshots/v3-task3-04-notebook-preview.png",
      fullPage: true,
    });

    // Step 5: Download .ipynb and verify JSON + safety disclaimer
    const downloadPromise = page.waitForEvent("download");
    await page.getByTestId("download-ipynb-button").click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe("2403-03507v2.ipynb");

    const downloadedPath = await download.path();
    expect(downloadedPath).toBeTruthy();
    const fs = await import("node:fs/promises");
    const parsed = JSON.parse(await fs.readFile(downloadedPath!, "utf-8")) as {
      nbformat: number;
      cells: Array<{ cell_type: string; source: string[] }>;
    };
    expect(parsed.nbformat).toBe(4);
    expect(
      parsed.cells.some(
        (c) =>
          c.cell_type === "markdown" &&
          c.source.join("").includes("Safety Disclaimer")
      )
    ).toBe(true);

    await page.screenshot({
      path: "tests/screenshots/v3-task3-05-after-download.png",
      fullPage: true,
    });
  });
});
