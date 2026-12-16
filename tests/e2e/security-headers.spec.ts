import { test, expect } from "@playwright/test";

test.describe("v2 Task 1: HTTP Security Headers on Live Server", () => {
  test("returns CSP, X-Frame-Options, nosniff, Referrer-Policy, and Permissions-Policy headers", async ({
    page,
  }) => {
    const response = await page.goto("/");
    expect(response).not.toBeNull();

    const headers = response!.headers();
    expect(headers["content-security-policy"]).toContain("default-src 'self'");
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(headers["content-security-policy"]).toContain("object-src 'none'");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBe("no-referrer");
    expect(headers["permissions-policy"]).toContain("camera=()");

    await expect(page.getByTestId("app-shell")).toBeVisible();
    await page.screenshot({
      path: "tests/screenshots/v2-task1-01-security-headers.png",
      fullPage: true,
    });
  });
});
