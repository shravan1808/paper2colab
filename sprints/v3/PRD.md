# Sprint v3 — PRD: Production Readiness, arXiv Ingestion, Real Quality E2E, CI/CD & AWS ECS Fargate

## Overview
Make **Paper2Colab** production-ready across testing, automation, and cloud infrastructure using its unified Next.js 16 + React 19 + TypeScript stack. Sprint v3 adds SSRF-safe direct arXiv URL ingestion, expands Playwright E2E and interactive real-Gemini quality validation against a live research paper (`2403.03507v2.pdf`), establishes a merge-gating GitHub Actions CI pipeline, and containerizes and deploys the application to AWS ECS Fargate via Terraform and automated CD.

## Goals
- Add SSRF-safe direct arXiv URL / paper ID ingestion and guarantee an explicit Colab execution safety disclaimer inside every generated `.ipynb`, backed by minimal targeted Vitest unit/integration tests.
- Expand Playwright E2E coverage (API key entry, arXiv URL entry, generation loading states, 8-section preview, `.ipynb` download with step-by-step screenshots) and execute an interactive headed-browser real-quality verification using a live Gemini API key on `D:\Colaberry\MSD\Day1\2403.03507v2.pdf` (asserting valid JSON, 8 sections, valid Python syntax, safety disclaimer, and proof screenshots).
- Establish a GitHub repository with a merge-blocking GitHub Actions CI pipeline running TypeScript check, Next.js build, Vitest, Playwright E2E, Semgrep SAST, and `npm audit`.
- Package the Next.js standalone app into a multi-stage production `Dockerfile` + `docker-compose.yml` with a `/api/health` readiness endpoint.
- Provision AWS ECS Fargate, Application Load Balancer (ALB), ECR, CloudWatch Logs, and S3 Terraform remote state (`infra/terraform/`) and wire a GitHub Actions CD pipeline that auto-deploys `main` to AWS.

## User Stories
- As a researcher, I want to paste an arXiv URL or paper ID directly instead of downloading and re-uploading a PDF manually, so that I can turn arXiv papers into Colab tutorials in one step.
- As a maintainer, I want Playwright E2E tests and a real-paper Gemini quality test (validating JSON structure, 8 sections, Python syntax, and safety disclaimers) with screenshots, so that regressions and prompt breakdowns are caught before release.
- As a team engineer, I want GitHub Actions to run tests, Semgrep, and `npm audit` automatically on every push and PR and block merges on failure, so that broken or vulnerable code never reaches `main`.
- As an operator, I want Paper2Colab containerized with Docker and deployed automatically to AWS ECS Fargate via Terraform and CD, so that the live web service scales reliably behind an ALB.

## Technical Architecture

### Stack Adaptation & Additions
- **Unified App Runtime**: Next.js 16.5 (`output: "standalone"`), React 19, TypeScript, Tailwind CSS, local KaTeX, Zod
- **arXiv Ingestion (`src/lib/arxiv.ts`)**: Parses `arxiv.org/abs/<id>`, `arxiv.org/pdf/<id>`, or raw arXiv IDs, enforces HTTPS `arxiv.org` allowlist (SSRF protection), `15s` timeout, `32 MB` cap, and `%PDF-` magic-byte check
- **Health Endpoint (`src/app/api/health/route.ts`)**: Lightweight `GET /api/health` returning `{ status: "ok" }` for Docker and AWS ALB target group health checks
- **Testing & Quality**: Minimal Vitest (`tests/unit/`, `tests/integration/`) for new v3 modules + focused Playwright E2E (`tests/e2e/`) + interactive headed real-quality test script (`scripts/real-quality-test.mjs`)
- **Security & CI**: GitHub Actions (`.github/workflows/ci.yml`) running `tsc`, `next build`, Vitest, Playwright, Semgrep (`--config auto src/`), and `npm audit --audit-level=high` with branch protection
- **Containers & Cloud CD**: Multi-stage Node 22 Alpine `Dockerfile`, `docker-compose.yml`, Terraform (`infra/terraform/`) using S3 remote state, ECR, ECS Fargate, ALB, CloudWatch Logs, and `.github/workflows/deploy.yml`

### Component & Deployment Diagram

```text
Developer Push / PR ──▶ GitHub Actions CI (.github/workflows/ci.yml)
                           ├─ tsc + next build + Vitest (minimal unit/integration)
                           ├─ Playwright E2E (mocked API flows + step screenshots)
                           └─ Semgrep SAST + npm audit (blocks merge on failure)
                                      │ (on merge to main, CI green)
                                      ▼
                        GitHub Actions CD (.github/workflows/deploy.yml)
                           ├─ docker build (Next.js standalone) ──▶ AWS ECR
                           └─ aws ecs update-service ──▶ AWS ECS Fargate Cluster
                                                              ▲
Internet Users ──▶ AWS ALB (:80 /api/health) ─────────────────┘
                        │
                        ├─ Next.js UI (PDF Dropzone + arXiv URL + BYOK Key + KaTeX)
                        └─ Route Handlers: /api/generate (SSRF-safe arXiv | PDF -> Gemini)
                                           /api/colab-gist | /api/health
```

### Data Flow
1. User enters their BYOK Gemini API key in the browser and either drops a local `.pdf` or enters an arXiv URL/ID.
2. Client submits `FormData` (either `pdf` file or `arxivUrl`) to `POST /api/generate`; if `arxivUrl` is supplied, the server normalizes the ID, fetches `https://arxiv.org/pdf/<id>.pdf` via SSRF-allowlisted `fetch` (`15s` timeout, `32 MB` limit), verifies `%PDF-` magic bytes, and feeds bytes to `streamPaperToColab`.
3. `notebook-builder.ts` guarantees an explicit Colab safety & code-review disclaimer in the generated `.ipynb` alongside `code-safety.ts` findings and 8 tutorial sections.
4. On `git push` / PR, GitHub Actions CI gates merges via Vitest, Playwright, Semgrep, and `npm audit`; on `main`, CD builds the `Dockerfile` image, pushes to ECR, and rolls out the AWS ECS Fargate service provisioned by `infra/terraform/`.

## Out of Scope (v4+)
- Splitting Next.js into separate FastAPI (`pytest`/`pip-audit`) and Vite/nginx services
- User accounts, login/signup database, and persistent multi-user notebook history
- Redis-backed distributed rate limiting across multiple ECS tasks (single-task or in-memory limiter retained for v3)
- Custom ACM TLS certificate / custom domain Route53 DNS setup (HTTP ALB endpoint verified in v3 unless domain is supplied)

## Dependencies
- Completed Sprint v2 codebase ([sprints/v2/WALKTHROUGH.md](file:///d:/Colaberry/MSD/Day3-PRD/sprints/v2/WALKTHROUGH.md))
- Local CLIs configured: `git`, `docker` (installed), `aws` CLI (installed), `gh` CLI (to install/auth), `terraform` CLI (to install)
- GitHub account login for repository creation and Actions secrets
- AWS IAM user `paper2notebookMSD` credentials (stored locally in ignored credential files, configured via AWS CLI / GitHub Secrets—never committed to Git)
- Real test paper `D:\Colaberry\MSD\Day1\2403.03507v2.pdf` and user-supplied Gemini API key for the interactive real-quality test
