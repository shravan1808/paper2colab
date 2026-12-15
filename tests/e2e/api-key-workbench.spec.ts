import { test, expect } from "@playwright/test";

test.describe("Task 2: Researcher Workbench & Gemini API Key Input", () => {
  test("validates, masks/unmasks, clears, and persists Gemini API key in sessionStorage", async ({
    page,
  }) => {
    await page.goto("/");

    const header = page.getByTestId("header-bar");
    await expect(header).toBeVisible();

    const keyInput = page.getByTestId("gemini-key-input");
    await expect(keyInput).toBeVisible();
    await expect(keyInput).toHaveAttribute("type", "password");

    await page.screenshot({
      path: "tests/screenshots/task2-01-workbench-empty.png",
      fullPage: true,
    });

    // Invalid key format shows warning feedback
    await keyInput.fill("invalid-key");
    const status = page.getByTestId("api-key-status");
    await expect(status).toContainText("AIza");

    // Enter valid-looking Gemini key and toggle visibility
    await keyInput.fill("AIzaSyTestKey1234567890abcdef");
    await expect(status).toContainText("Valid format");

    const toggleBtn = page.getByTestId("toggle-key-visibility");
    await toggleBtn.click();
    await expect(keyInput).toHaveAttribute("type", "text");

    // Check remember in sessionStorage
    const rememberCheckbox = page.getByTestId("remember-key-checkbox");
    await rememberCheckbox.check();

    await page.screenshot({
      path: "tests/screenshots/task2-02-key-entered-visible.png",
      fullPage: true,
    });

    // Reload page and confirm key is restored from sessionStorage
    await page.reload();
    await expect(page.getByTestId("gemini-key-input")).toHaveValue(
      "AIzaSyTestKey1234567890abcdef"
    );

    // Clear key removes it from input and sessionStorage
    await page.getByTestId("clear-key-button").click();
    await expect(page.getByTestId("gemini-key-input")).toHaveValue("");

    await page.screenshot({
      path: "tests/screenshots/task2-03-key-cleared.png",
      fullPage: true,
    });
  });
});
