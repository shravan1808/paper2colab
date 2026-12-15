import { test, expect } from "@playwright/test";

test.describe("Task 8: Download .ipynb & Open in Colab", () => {
  async function generateMockNotebook(page: import("@playwright/test").Page) {
    const mockResult = {
      filename: "dpo-alignment.ipynb",
      spec: {
        title: "Direct Preference Optimization — Tutorial",
        paperTitle: "Direct Preference Optimization",
        summary: "Closed-form preference optimization on realistic synthetic pairwise comparisons.",
        sections: [
          {
            title: "1. DPO Objective",
            cells: [
              { cellType: "markdown", source: "# DPO Objective" },
              { cellType: "code", source: "print('dpo ready')" },
            ],
          },
        ],
      },
      notebook: {
        nbformat: 4,
        nbformat_minor: 5,
        metadata: {
          colab: { name: "DPO.ipynb", provenance: [], accelerator: "GPU" },
          kernelspec: { name: "python3", display_name: "Python 3" },
          language_info: { name: "python" },
        },
        cells: [
          { id: "cell-001", cell_type: "markdown", metadata: {}, source: ["# DPO Objective"] },
          {
            id: "cell-002",
            cell_type: "code",
            execution_count: null,
            metadata: {},
            outputs: [],
            source: ["print('dpo ready')"],
          },
        ],
      },
    };

    await page.route("**/api/generate", async (route) => {
      const body = [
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
      name: "dpo-alignment.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n%%EOF"),
    });
    await page.getByTestId("generate-button").click();
    await expect(page.getByTestId("notebook-previewer")).toBeVisible();
  }

  test("downloads .ipynb file and shows fallback Colab workflow without GitHub PAT", async ({
    page,
  }) => {
    await generateMockNotebook(page);

    const downloadBtn = page.getByTestId("download-ipynb-button");
    await expect(downloadBtn).toBeVisible();

    const downloadPromise = page.waitForEvent("download");
    await downloadBtn.click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe("dpo-alignment.ipynb");

    await page.screenshot({
      path: "tests/screenshots/task8-01-export-actions.png",
      fullPage: true,
    });

    // Without GitHub PAT, Open in Colab triggers download + shows upload instructions + Colab URL
    const popupPromise = page.waitForEvent("popup");
    const colabDownloadPromise = page.waitForEvent("download");
    await page.getByTestId("open-colab-button").click();
    const popup = await popupPromise;
    expect(popup.url()).toContain("colab.research.google.com");
    await popup.close();
    await colabDownloadPromise;

    await expect(page.getByTestId("colab-launch-notice")).toContainText(
      "dpo-alignment.ipynb"
    );

    await page.screenshot({
      path: "tests/screenshots/task8-02-colab-fallback-notice.png",
      fullPage: true,
    });
  });

  test("publishes via /api/colab-gist when GitHub PAT is supplied", async ({
    page,
  }) => {
    await page.route("**/api/colab-gist", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          colabUrl:
            "https://colab.research.google.com/gist/researcher/xyz999/dpo-alignment.ipynb",
          gistUrl: "https://gist.github.com/researcher/xyz999",
        }),
      });
    });

    await generateMockNotebook(page);

    await page.getByTestId("toggle-gist-token").click();
    await page.getByTestId("github-token-input").fill("ghp_testpat1234567890");
    await page.getByTestId("open-colab-button").click();

    const colabLink = page.getByTestId("colab-direct-link");
    await expect(colabLink).toBeVisible();
    await expect(colabLink).toHaveAttribute(
      "href",
      "https://colab.research.google.com/gist/researcher/xyz999/dpo-alignment.ipynb"
    );

    await page.screenshot({
      path: "tests/screenshots/task8-03-colab-gist-link.png",
      fullPage: true,
    });
  });
});
