import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("v3 Task 6: GitHub Actions CI Workflow", () => {
  it(".github/workflows/ci.yml triggers on push and pull_request and enforces tests, build, semgrep, and npm audit", () => {
    const ciPath = path.join(process.cwd(), ".github", "workflows", "ci.yml");
    const ci = fs.readFileSync(ciPath, "utf-8");

    expect(ci).toContain("push:");
    expect(ci).toContain("pull_request:");
    expect(ci).toContain("npx tsc --noEmit");
    expect(ci).toContain("npm run build");
    expect(ci).toContain("npx vitest run");
    expect(ci).toContain("npx playwright install");
    expect(ci).toContain("npx playwright test");
    expect(ci).toContain("semgrep --config auto");
    expect(ci).toContain("npm audit --audit-level=high");
  });
});
