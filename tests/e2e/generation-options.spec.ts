import { test, expect } from "@playwright/test";

test.describe("Task 9: Researcher Generation Controls (Gemini)", () => {
  test("selects Gemini model, thinking level, framework, and focus notes and sends them to /api/generate", async ({
    page,
  }) => {
    let capturedBody = "";

    await page.route("**/api/generate", async (route) => {
      capturedBody = route.request().postData() ?? "";

      const mockResult = {
        filename: "neural-odes.ipynb",
        spec: {
          title: "Neural ODEs — JAX Replication",
          paperTitle: "Neural Ordinary Differential Equations",
          summary:
            "Adjoint sensitivity method in JAX on realistic synthetic dynamical systems.",
          sections: [
            {
              title: "1. Adjoint Solver",
              cells: [
                {
                  cellType: "code",
                  source: "import jax\nprint(jax.__version__)",
                },
              ],
            },
          ],
        },
        notebook: {
          nbformat: 4,
          nbformat_minor: 5,
          metadata: {
            colab: { name: "NeuralODE.ipynb", provenance: [], accelerator: "GPU" },
            kernelspec: { name: "python3", display_name: "Python 3" },
            language_info: { name: "python" },
          },
          cells: [],
        },
      };

      const body = `data: ${JSON.stringify({ type: "complete", result: mockResult })}\n\n`;
      await route.fulfill({
        status: 200,
        contentType: "text/event-stream; charset=utf-8",
        body,
      });
    });

    await page.goto("/");

    const optionsPanel = page.getByTestId("generation-options");
    await expect(optionsPanel).toBeVisible();

    await page.getByTestId("model-gemini-3.5-flash-lite").click();
    await page.getByTestId("effort-medium").click();
    await page.getByTestId("framework-JAX").click();
    await page
      .getByTestId("focus-notes-input")
      .fill("Focus on the adjoint state backpropagation and RK4 solver stability.");

    await page.screenshot({
      path: "tests/screenshots/task9-01-options-configured.png",
      fullPage: true,
    });

    await page
      .getByTestId("gemini-key-input")
      .fill("AIzaSyTestKey1234567890abcdef");
    await page.getByTestId("pdf-file-input").setInputFiles({
      name: "neural-odes.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n%%EOF"),
    });

    await page.getByTestId("generate-button").click();
    await expect(page.getByTestId("notebook-previewer")).toBeVisible();

    expect(capturedBody).toContain("gemini-3.5-flash-lite");
    expect(capturedBody).toContain("medium");
    expect(capturedBody).toContain("JAX");
    expect(capturedBody).toContain("adjoint state backpropagation");

    await page.screenshot({
      path: "tests/screenshots/task9-02-options-submitted.png",
      fullPage: true,
    });
  });
});
