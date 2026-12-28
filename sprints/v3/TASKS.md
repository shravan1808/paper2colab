# Sprint v3 — Tasks

## Status: Complete

- [x] Task 1: Secure credential hygiene in `.gitignore`, configure `gh`/`terraform`/`aws` tooling, and add `/api/health` + `standalone` output (P0)
  - Acceptance: `.gitignore` ignores `aws_access_key.md`, `*_accessKeys.csv`, `*.tfvars`, `.terraform/`, `*.tfstate*`, and `debug.log`; `gh --version`, `terraform --version`, `docker --version`, and `aws sts get-caller-identity` succeed; `next.config.mjs` enables `output: "standalone"`; `GET /api/health` returns `200` `{ status: "ok" }`
  - Files: .gitignore, next.config.mjs, src/app/api/health/route.ts
  - Completed: 2026-12-28 — Added credential and Terraform ignores to .gitignore; installed gh v2.108.0 and Terraform v1.17.3, verified Docker 29.9.3 and AWS IAM identity (paper2notebookMSD); enabled standalone output in next.config.mjs and implemented GET /api/health; verified 50 Vitest tests (15 files), tsc, next build, semgrep (0 findings), and npm audit (0 vulnerabilities).

- [x] Task 2: Implement SSRF-safe arXiv URL ingestion, explicit `.ipynb` safety disclaimer, and minimal unit/integration tests (P0)
  - Acceptance: `src/lib/arxiv.ts` parses arXiv `abs`/`pdf` URLs and IDs, rejects non-arXiv/private hosts (SSRF protection), enforces `15s` timeout, `32 MB` cap, and `%PDF-` magic bytes; `POST /api/generate` accepts either `pdf` file or `arxivUrl`; `notebook-builder.ts` guarantees an explicit safety disclaimer cell/banner in `.ipynb` output; minimal Vitest unit + integration tests cover these modules and pass
  - Files: src/lib/arxiv.ts, src/lib/validation/api-schemas.ts, src/app/api/generate/route.ts, src/lib/notebook-builder.ts, tests/unit/arxiv.test.ts, tests/integration/api-arxiv-health.test.ts
  - Completed: 2026-12-28 — Implemented parseArxivTarget and fetchArxivPdf in src/lib/arxiv.ts (strict arxiv.org allowlist, pinned HTTPS redirects, 15s timeout, 32 MB cap, %PDF- magic-byte check), wired arxivUrl ingestion into POST /api/generate, added withSafetyDisclaimer in src/lib/notebook-builder.ts + ExportActions.tsx + prompt instructions, and verified 56 Vitest tests (17 files), tsc, semgrep (0 findings across 28 files), and npm audit (0 vulnerabilities).

- [x] Task 3: Add arXiv URL input UI and full Playwright E2E user flow test with step-by-step screenshots (P0)
  - Acceptance: UI lets users toggle/enter an arXiv URL or ID (`data-testid="arxiv-url-input"`) alongside PDF upload and submit via `useNotebookGenerator`; Playwright E2E (`tests/e2e/arxiv-flow.spec.ts`) tests entering API key, entering arXiv URL, clicking Generate, observing loading progress, verifying 8 sections, and downloading `.ipynb`, saving screenshots at every step
  - Files: src/components/PdfDropzone.tsx, src/hooks/useNotebookGenerator.ts, src/app/page.tsx, tests/e2e/arxiv-flow.spec.ts
  - Completed: 2026-12-28 — Extracted client-safe parseArxivTarget into src/lib/arxiv-parser.ts, added Upload PDF / arXiv URL tabs + validation badges in PdfDropzone.tsx, wired arxivUrl submission in useNotebookGenerator.ts and page.tsx, added progress-spinner in LiveProgressFeed.tsx, and verified tests/e2e/arxiv-flow.spec.ts (5 step screenshots), 15/15 Playwright E2E tests, 56/56 Vitest tests, tsc, semgrep (0 findings across 29 files), and npm audit (0 vulnerabilities).

- [x] Task 4: Build and execute interactive real-quality test in a visible browser on `2403.03507v2.pdf` with screenshot proof & report (P0)
  - Acceptance: Running the real-quality script (`scripts/real-quality-test.mjs`) opens a visible Chromium window, pauses/prompts the user to enter their real Gemini API key, generates a live notebook from `D:\Colaberry\MSD\Day1\2403.03507v2.pdf`, captures screenshots at each milestone, validates valid `.ipynb` JSON (`nbformat: 4`), `8` sections, syntactically valid Python across all code cells (`python -m py_compile` / AST check), and safety disclaimer presence, and outputs a quality report
  - Files: scripts/real-quality-test.mjs, package.json, sprints/v3/REAL_QUALITY_REPORT.md
  - Completed: 2026-12-28 — Added src/lib/notebook-quality.ts + tests/unit/notebook-quality.test.ts (3 tests), created scripts/real-quality-test.mjs (npm run test:quality), ran interactive headed Chromium generation on D:\Colaberry\MSD\Day1\2403.03507v2.pdf with live user Gemini key -> PASS (nbformat=4.5, 14 cells, 8 sections, 5/5 Python code cells AST-valid with 0 errors, safety disclaimer present), saved 4 proof screenshots and sprints/v3/REAL_QUALITY_REPORT.md; verified 59 Vitest tests (18 files), tsc, semgrep (0 findings across 31 files), and npm audit (0 vulnerabilities).

- [x] Task 5: Containerize Next.js app with multi-stage `Dockerfile`, `.dockerignore`, and `docker-compose.yml` (P0)
  - Acceptance: Multi-stage `Dockerfile` (Node 22 Alpine, non-root user, Next.js standalone) and `docker-compose.yml` build cleanly; `docker compose up -d --build` serves `/` (`200`) and `/api/health` (`200`) locally with security headers intact
  - Files: Dockerfile, .dockerignore, docker-compose.yml
  - Completed: 2026-12-28 — Created multi-stage Node 22 Alpine Dockerfile (non-root nextjs user, Next.js standalone server, /api/health HEALTHCHECK), .dockerignore, docker-compose.yml, and tests/integration/docker-config.test.ts (3 tests); verified docker compose up -d --build returned 200 on /api/health and / with production CSP/XFO/XCTO headers intact; verified 62 Vitest tests (19 files), tsc, semgrep (0 findings), and npm audit (0 vulnerabilities).

- [x] Task 6: Set up GitHub repository, merge-blocking CI workflow (`.github/workflows/ci.yml`), and branch protection (P1)
  - Acceptance: GitHub repo created and pushed via `gh`; `.github/workflows/ci.yml` runs `tsc`, `next build`, Vitest, Playwright, Semgrep, and `npm audit --audit-level=high` on every push/PR; GitHub branch protection enforces passing status checks before merge; first CI run on GitHub is green
  - Files: .github/workflows/ci.yml
  - Completed: 2026-12-28 — Created public repo https://github.com/shravan1808/paper2colab via gh, added .github/workflows/ci.yml + tests/integration/ci-workflow.test.ts, pushed main, verified all 3 parallel GitHub Actions jobs passed green (run 52260974596: Typecheck/Vitest/Next Build 25s, Security Scan Semgrep & npm audit 31s, Playwright E2E 7m34s), and enabled branch protection on main requiring all 3 status checks to pass before merge.

- [x] Task 7: Provision AWS ECS Fargate, ALB, ECR, CloudWatch, and S3 Terraform remote state via `infra/terraform/` (P1)
  - Acceptance: S3 Terraform state bucket exists; `infra/terraform/` passes `terraform init`, `terraform validate`, and `terraform apply` to create ECR repository, VPC/subnets/security groups, ALB with `/api/health` target group, CloudWatch log group, IAM roles, and ECS Fargate cluster + service
  - Files: infra/terraform/backend.tf, infra/terraform/main.tf, infra/terraform/variables.tf, infra/terraform/outputs.tf
  - Completed: 2026-12-28 — Created encrypted S3 Terraform state bucket paper2colab-tfstate-383741780353-ap-southeast-2 (matching organization SCP region ap-southeast-2), wrote infra/terraform/{backend,variables,main,outputs}.tf + tests/integration/terraform-config.test.ts, pushed paper2colab:latest to ECR (383741780353.dkr.ecr.ap-southeast-2.amazonaws.com/paper2colab), applied 19 AWS resources cleanly via terraform apply, and verified ECS Fargate stability plus live HTTP 200 on http://paper2colab-alb-1481059287.ap-southeast-2.elb.amazonaws.com/api/health and /.

- [x] Task 8: Add GitHub Actions CD workflow (`.github/workflows/deploy.yml`), configure AWS secrets, and verify live AWS deployment (P1)
  - Acceptance: GitHub Actions secrets configured via `gh secret set` (never committed to repo); pushing to `main` triggers `.github/workflows/deploy.yml` after CI passes, builds and pushes image to ECR, updates ECS Fargate service, and live AWS ALB `/api/health` + homepage respond `200`
  - Files: .github/workflows/deploy.yml
  - Completed: 2026-12-28 — Configured 7 GitHub Actions secrets via gh secret set (AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_REGION, ECR_REPOSITORY, ECS_CLUSTER, ECS_SERVICE, ALB_URL), added .github/workflows/deploy.yml + tests/integration/cd-workflow.test.ts, pushed main (85b1801), and verified CI run 52266744222 passed and automatically triggered CD run 52266924620 (3m37s) deploying to AWS ECS Fargate and passing live ALB /api/health + / 200 checks.

- [x] Task 9: Run final Sprint v3 production verification (`vitest`, `playwright`, `semgrep`, `npm audit`) and check clean tree (P2)
  - Acceptance: `npx tsc --noEmit`, `npm run build`, `npx vitest run`, `npx playwright test`, `semgrep --config auto src/`, and `npm audit` all pass with zero errors/vulnerabilities; `git status` confirms no credential files or secret leaks in repo history
  - Files: sprints/v3/TASKS.md
  - Completed: 2026-12-28 — Verified npx tsc --noEmit, npm run build (standalone), 67 Vitest tests (22 files), 16 Playwright E2E tests (32.6s), npm audit (0 vulnerabilities), semgrep --config auto (0 findings across 33 files), live AWS ALB /api/health and / (200), and 0 credential files in git history.
