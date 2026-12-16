import { test, expect } from "@playwright/test";

test.describe("Task 3: PDF Upload Dropzone", () => {
  test("rejects non-PDF file, accepts PDF file, previews metadata, and clears", async ({
    page,
  }) => {
    await page.goto("/");

    const dropzone = page.getByTestId("pdf-dropzone");
    await expect(dropzone).toBeVisible();

    await page.screenshot({
      path: "tests/screenshots/task3-01-dropzone-empty.png",
      fullPage: true,
    });

    const fileInput = page.getByTestId("pdf-file-input");

    // Upload an invalid non-PDF file
    await fileInput.setInputFiles({
      name: "bad-file.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("not a pdf"),
    });

    const errorBanner = page.getByTestId("pdf-error");
    await expect(errorBanner).toBeVisible();
    await expect(errorBanner).toContainText("PDF");

    // Upload a spoofed .pdf without %PDF- magic bytes
    await fileInput.setInputFiles({
      name: "spoofed.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("MZ fake executable renamed to pdf"),
    });

    await expect(errorBanner).toBeVisible();
    await expect(errorBanner).toContainText("%PDF-");
    await expect(page.getByTestId("pdf-file-meta")).toHaveCount(0);

    await page.screenshot({
      path: "tests/screenshots/v2-task2-01-spoofed-pdf-rejected.png",
      fullPage: true,
    });

    // Upload a valid PDF file
    await fileInput.setInputFiles({
      name: "scaling-laws-paper.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF"),
    });

    const fileMeta = page.getByTestId("pdf-file-meta");
    await expect(fileMeta).toBeVisible();
    await expect(fileMeta).toContainText("scaling-laws-paper.pdf");
    await expect(page.getByTestId("pdf-error")).toHaveCount(0);

    await page.screenshot({
      path: "tests/screenshots/task3-02-pdf-selected.png",
      fullPage: true,
    });

    // Clear the selected PDF
    await page.getByTestId("clear-pdf-button").click();
    await expect(page.getByTestId("pdf-file-meta")).toHaveCount(0);

    await page.screenshot({
      path: "tests/screenshots/task3-03-pdf-cleared.png",
      fullPage: true,
    });
  });
});
