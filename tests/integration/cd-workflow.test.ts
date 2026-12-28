import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("v3 Task 8: GitHub Actions CD Workflow", () => {
  it(".github/workflows/deploy.yml triggers after CI completes on main and deploys to ECS Fargate", () => {
    const deployPath = path.join(
      process.cwd(),
      ".github",
      "workflows",
      "deploy.yml"
    );
    const deploy = fs.readFileSync(deployPath, "utf-8");

    expect(deploy).toContain("workflow_run:");
    expect(deploy).toContain('workflows: ["CI"]');
    expect(deploy).toContain("aws-actions/configure-aws-credentials");
    expect(deploy).toContain("aws-actions/amazon-ecr-login");
    expect(deploy).toContain("docker build");
    expect(deploy).toContain("docker push");
    expect(deploy).toContain("aws ecs update-service");
    expect(deploy).toContain("--force-new-deployment");
    expect(deploy).toContain("aws ecs wait services-stable");
    expect(deploy).toContain("/api/health");
  });
});
