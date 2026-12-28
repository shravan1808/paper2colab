import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("v3 Task 5: Containerization Config (Dockerfile, .dockerignore, docker-compose.yml)", () => {
  const root = process.cwd();

  it(".dockerignore excludes secrets, Terraform artifacts, build caches, and local test artifacts", () => {
    const dockerignore = fs.readFileSync(
      path.join(root, ".dockerignore"),
      "utf-8"
    );
    expect(dockerignore).toContain("node_modules");
    expect(dockerignore).toContain(".next");
    expect(dockerignore).toContain(".git");
    expect(dockerignore).toContain("aws_access_key.md");
    expect(dockerignore).toContain("*_accessKeys.csv");
    expect(dockerignore).toContain(".terraform");
    expect(dockerignore).toContain("*.tfvars");
    expect(dockerignore).toContain("tests/screenshots");
  });

  it("Dockerfile uses multi-stage Node 22 Alpine, non-root user, standalone server.js, and HEALTHCHECK", () => {
    const dockerfile = fs.readFileSync(
      path.join(root, "Dockerfile"),
      "utf-8"
    );
    expect(dockerfile).toContain("FROM node:22-alpine AS deps");
    expect(dockerfile).toContain("FROM node:22-alpine AS builder");
    expect(dockerfile).toContain("FROM node:22-alpine AS runner");
    expect(dockerfile).toContain("USER nextjs");
    expect(dockerfile).toContain(".next/standalone");
    expect(dockerfile).toContain(".next/static");
    expect(dockerfile).toContain('CMD ["node", "server.js"]');
    expect(dockerfile).toContain("/api/health");
  });

  it("docker-compose.yml configures port 3000 and /api/health healthcheck", () => {
    const compose = fs.readFileSync(
      path.join(root, "docker-compose.yml"),
      "utf-8"
    );
    expect(compose).toContain("3000:3000");
    expect(compose).toContain("/api/health");
    expect(compose).toContain("NODE_ENV=production");
  });
});
