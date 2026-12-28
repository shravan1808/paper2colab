import { test, expect } from "@playwright/test";

test.describe("PR: Add Paper2Colab brand logo to HeaderBar", () => {
  test("renders brand logo SVG visibly beside Paper2Colab title in header", async ({
    page,
  }) => {
    await page.goto("/");

    const header = page.getByTestId("header-bar");
    await expect(header).toBeVisible();

    const logo = page.getByTestId("brand-logo");
    await expect(logo).toBeVisible();

    const box = await logo.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThanOrEqual(32);
    expect(box!.height).toBeGreaterThanOrEqual(32);

    await page.screenshot({
      path: "tests/screenshots/pr-logo-local-preview.png",
      fullPage: false,
    });
  });
});
