import { test, expect } from "@playwright/test";

test.describe("Task 1: ARC Prize Theme & Next.js App Setup", () => {
  test("renders dark background, primary/secondary accents, and sans/mono fonts", async ({
    page,
  }) => {
    await page.goto("/");

    const shell = page.getByTestId("app-shell");
    await expect(shell).toBeVisible();

    await page.screenshot({
      path: "tests/screenshots/task1-01-initial-load.png",
      fullPage: true,
    });

    const title = page.getByTestId("hero-title");
    await expect(title).toBeVisible();
    await expect(title).toContainText("Paper2Colab");

    const primaryBadge = page.getByTestId("accent-primary-badge");
    await expect(primaryBadge).toBeVisible();

    const secondaryBadge = page.getByTestId("accent-secondary-badge");
    await expect(secondaryBadge).toBeVisible();

    const styles = await page.evaluate(() => {
      const body = document.body;
      const bodyStyle = window.getComputedStyle(body);
      const primary = document.querySelector('[data-testid="accent-primary-badge"]');
      const secondary = document.querySelector('[data-testid="accent-secondary-badge"]');
      const monoEl = document.querySelector('[data-testid="mono-sample"]');

      return {
        bodyBg: bodyStyle.backgroundColor,
        bodyColor: bodyStyle.color,
        bodyFont: bodyStyle.fontFamily,
        primaryColor: primary ? window.getComputedStyle(primary).color : "",
        secondaryColor: secondary ? window.getComputedStyle(secondary).color : "",
        monoFont: monoEl ? window.getComputedStyle(monoEl).fontFamily : "",
      };
    });

    // #0E0C0C -> rgb(14, 12, 12)
    expect(styles.bodyBg).toBe("rgb(14, 12, 12)");
    // #E3E1DF -> rgb(227, 225, 223)
    expect(styles.bodyColor).toBe("rgb(227, 225, 223)");
    // #FFD84D -> rgb(255, 216, 77)
    expect(styles.primaryColor).toBe("rgb(255, 216, 77)");
    // #E53AA3 -> rgb(229, 58, 163)
    expect(styles.secondaryColor).toBe("rgb(229, 58, 163)");

    expect(styles.bodyFont.length).toBeGreaterThan(0);
    expect(styles.monoFont.toLowerCase()).toContain("mono");

    await page.screenshot({
      path: "tests/screenshots/task1-02-theme-verified.png",
      fullPage: true,
    });
  });
});
