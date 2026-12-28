# Sprint v3 — Walkthrough: Production Readiness, arXiv Ingestion, Real Quality E2E, CI/CD & AWS ECS Fargate

## Summary
Completed **Paper2Colab** production readiness on its unified Next.js 16 + React 19 + TypeScript stack. Sprint v3 added SSRF-safe direct arXiv URL/ID ingestion, guaranteed explicit Colab execution safety disclaimers inside exported `.ipynb` files, integrated a custom Paper2Colab SVG brand logo and favicon (`PR #1`), executed an interactive visible-browser real-Gemini quality validation against `2403.03507v2.pdf`, containerized the standalone server with Docker, established merge-gating GitHub Actions CI, provisioned AWS ECS Fargate + ALB + ECR + CloudWatch + S3 remote state via Terraform (`ap-southeast-2`), and deployed automatically via GitHub Actions CD.

## Architecture Overview

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                 Browser (ARC Dark Workbench + BrandLogo + KaTeX)             │
│                                                                              │
│  ApiKeyInput (BYOK) ──▶ PdfDropzone [Upload PDF | arXiv URL/ID]              │
│                               │                                              │
│                               ▼                                              │
│  LiveProgressFeed (spinner + SSE) ──▶ NotebookPreviewer + ExportActions      │
│                                          (withSafetyDisclaimer .ipynb)       │
└───────────────────────────────┬──────────────────────────────────────────────┘
                                │ POST /api/generate | /api/colab-gist
                                ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│               AWS ECS Fargate Container (Next.js 16 Standalone)              │
│                        ▲                                                     │
│  AWS ALB (:80 /api/health -> 200)                                            │
│                        │                                                     │
│  /api/generate: parseArxivTarget() -> fetchArxivPdf() (SSRF allowlist, 15s)  │
│                 -> %PDF- magic check -> streamPaperToColab() -> Gemini API   │
└────────────────────────▲─────────────────────────────────────────────────────┘
                         │ auto-deploy on green CI (main)
┌────────────────────────┴─────────────────────────────────────────────────────┐
│                     GitHub Actions CI/CD & Terraform IaC                     │
│                                                                              │
│  PR / Push -> ci.yml [tsc + Vitest + next build | Playwright | Semgrep+Audit]│
│                 └─(main green)─▶ deploy.yml -> ECR push -> ECS force deploy  │
│  infra/terraform/ -> S3 remote state (ap-southeast-2) + 19 AWS resources     │
└──────────────────────────────────────────────────────────────────────────────┘
```

## Files Created/Modified

### `.gitignore`
**Purpose**: Prevents AWS credentials, Terraform working directories, and local state files from ever being staged or pushed to GitHub.
**Key Patterns**:
- `aws_access_key.md`, `*_accessKeys.csv` — Keeps local IAM key files untracked across `git add -A`.
- `*.tfvars`, `.terraform/`, `*.tfstate`, `*.tfstate.*` — Excludes sensitive variable overrides and local state caches.

**How it works**:
Adding these entries in Task 1 ensured `git log --all` stayed at `0` credential files throughout all Sprint v3 commits and pushes to the public GitHub repository.

---

### `next.config.mjs` & `src/app/api/health/route.ts`
**Purpose**: Configures Next.js standalone bundling for minimal Docker images and exposes an unauthenticated liveness endpoint for Docker and AWS ALB health checks.
**Key Symbols**:
- `nextConfig.output = "standalone"` (`next.config.mjs`) — Emits self-contained `.next/standalone/server.js` requiring no full `node_modules` tree at runtime.
- `GET()` (`src/app/api/health/route.ts`) — Returns `200` JSON `{ status: "ok", service: "paper2colab", timestamp }` with `Cache-Control: no-store`.

**How it works**:
Both the `Dockerfile` `HEALTHCHECK` and the AWS ALB target group poll `/api/health` on port `3000`. Setting `dynamic = "force-dynamic"` and `Cache-Control: no-store` ensures every probe hits the live Node.js process rather than a cached response.

---

### `src/lib/arxiv-parser.ts` & `src/lib/arxiv.ts`
**Purpose**: Parses arXiv URLs/IDs cleanly on both client and server and downloads paper PDFs with strict SSRF, redirect, timeout, size, and signature controls.
**Key Functions**:
- `parseArxivTarget(rawInput)` (`src/lib/arxiv-parser.ts`) — Accepts bare arXiv IDs (`2403.03507v2`, `arXiv:2403.03507v2`) or `arxiv.org` / `www.arxiv.org` `/abs/`, `/pdf/`, `/html/` URLs and returns a canonical `https://arxiv.org/pdf/<id>.pdf`.
- `fetchArxivPdf(rawInput, clientSignal)` (`src/lib/arxiv.ts`) — Fetches the canonical PDF URL using manual redirect pinning (`arxiv.org`, `www.arxiv.org`, `export.arxiv.org`), `15s` timeout (`combineAbortSignals`), `32 MB` streaming cap, and `%PDF-` magic-byte check.

**How it works**:
Splitting `parseArxivTarget` into `arxiv-parser.ts` keeps `next/server` imports out of client components while sharing identical ID validation rules. On the server, user input is never passed directly to `fetch()`: `parseArxivTarget` extracts only a regex-validated `paperId`, reconstructs `https://arxiv.org/pdf/${paperId}.pdf`, and verifies redirects manually so attackers cannot pivot to loopback or AWS instance metadata IPs (`169.254.169.254`):

```ts
const pathMatch = parsedUrl.pathname.match(
  /^\/(?:abs|pdf|html)\/(.+?)(?:\.pdf)?\/?$/
);
if (!pathMatch?.[1]) {
  throw new ArxivOperationalError(
    "Invalid arXiv URL path. Expected /abs/<id> or /pdf/<id>.",
    400
  );
}
return buildValidatedTarget(pathMatch[1]);
```

---

### `src/app/api/generate/route.ts`
**Purpose**: Accepts either multipart PDF uploads (`file`) or direct arXiv links (`arxivUrl`) in `POST /api/generate`.
**Key Updates**:
- Validates `parseArxivTarget(arxivUrl)` synchronously before reading options or making outbound requests (`400` on SSRF/malformed inputs).
- Calls `fetchArxivPdf(arxivUrl, request.signal)` when no `file` is supplied and feeds `{ pdfBuffer, filename }` into `streamPaperToColab`.

**How it works**:
Existing file-upload behavior remains unchanged (`validatePdfFile` + `validatePdfMagicBytes`), while `arxivUrl` runs through `parseArxivTarget` first so invalid URLs fail fast without consuming Gemini or arXiv bandwidth. Errors from `ArxivOperationalError` map cleanly to `400`, `404`, `413`, `502`, or `504`.

---

### `src/lib/notebook-builder.ts`, `src/components/ExportActions.tsx`, & `src/lib/prompts/paper-to-colab.ts`
**Purpose**: Guarantees every exported `.ipynb` file and Colab Gist contains an explicit AI-generated code safety disclaimer without breaking 1:1 section cell building.
**Key Symbols**:
- `SAFETY_DISCLAIMER_HEADING`, `hasSafetyDisclaimer()`, & `withSafetyDisclaimer()` (`src/lib/notebook-builder.ts`) — Idempotently prepends `cell-000-safety-disclaimer` markdown warning if no safety disclaimer cell exists.
- `triggerNotebookDownload()` & `handleOpenInColab()` (`src/components/ExportActions.tsx`) — Apply `withSafetyDisclaimer(result.notebook)` right before serialization or Gist upload.
- `buildPaperToColabInstructions()` (`src/lib/prompts/paper-to-colab.ts`) — Instructs Gemini to include a safety review reminder in Section 2 as well.

**How it works**:
Applying `withSafetyDisclaimer` at export/Gist boundaries guarantees the disclaimer appears at the top of every downloaded `.ipynb` even if the LLM omits it, while keeping `hasSafetyDisclaimer()` idempotent so multiple downloads never duplicate the cell.

---

### `src/components/PdfDropzone.tsx`, `src/hooks/useNotebookGenerator.ts`, `src/components/LiveProgressFeed.tsx`, & `src/app/page.tsx`
**Purpose**: Adds an `Upload PDF | arXiv URL / ID` switcher, client-side arXiv readiness indicator, spinning progress badge, and dual-source generation wiring.
**Key Components & Hooks**:
- `PdfDropzone` (`src/components/PdfDropzone.tsx`) — Renders `source-tab-pdf` (default) and `source-tab-arxiv` tabs, `arxiv-url-input`, `arxiv-ready-badge`, and `arxiv-error`.
- `useNotebookGenerator.generate` (`src/hooks/useNotebookGenerator.ts`) — Accepts `{ apiKey, file?, arxivUrl?, options }` and builds `FormData` accordingly.
- `LiveProgressFeed` (`src/components/LiveProgressFeed.tsx`) — Displays `data-testid="progress-spinner"` during active SSE synthesis.
- `HomePage` (`src/app/page.tsx`) — Validates `arxivUrl` via `useMemo(() => parseArxivTarget(...))` and enables `generate-button` when either input mode is valid.

**How it works**:
Keeping `"pdf"` as the default `sourceMode` preserves 100% compatibility with existing upload flows, while clicking `arXiv URL / ID` lets researchers paste either a paper URL or bare ID like `2403.03507v2` and see immediate canonical validation feedback before clicking Generate.

---

### `src/components/BrandLogo.tsx`, `src/app/icon.svg`, & `src/components/HeaderBar.tsx`
**Purpose**: Adds a custom geometric Paper2Colab SVG brand logo and matching Next.js App Router favicon aligned with the ARC Prize dark/yellow/magenta theme (merged via PR `#1`).
**Key Symbols**:
- `BrandLogo` (`src/components/BrandLogo.tsx`) — Renders a `44x44` inline SVG showing a yellow-outlined folded paper sheet overlapping a magenta Colab `>_` code cell (`data-testid="brand-logo"`).
- `src/app/icon.svg` — Served natively by Next.js App Router as the site's browser tab icon.
- `HeaderBar` (`src/components/HeaderBar.tsx`) — Positions `<BrandLogo />` beside the accent badges and `Paper2Colab` heading.

**How it works**:
Using an inline React SVG component plus `src/app/icon.svg` keeps all assets inside `src/` (requiring no extra external requests or relaxed CSP rules) and works identically across `next dev`, `next build`, and Docker standalone builds.

---

### `src/lib/notebook-quality.ts`, `scripts/real-quality-test.mjs`, `package.json`, & `sprints/v3/REAL_QUALITY_REPORT.md`
**Purpose**: Provides deterministic `.ipynb` quality validation and an interactive headed Chromium test runner that prompts the user for a live Gemini API key on a real research paper.
**Key Functions & Scripts**:
- `stripColabMagicsForSyntaxCheck()` & `validateNotebookStructure()` (`src/lib/notebook-quality.ts`) — Normalizes Colab `!`/`%` magics so Python `ast.parse` can check code cells cleanly, counts numbered sections, and checks safety disclaimer presence.
- `scripts/real-quality-test.mjs` (`npm run test:quality`) — Starts production Next.js (`127.0.0.1:3099`), opens visible Chromium with `D:\Colaberry\MSD\Day1\2403.03507v2.pdf` pre-loaded, waits for the user to enter their Gemini API key and click Generate, downloads `.ipynb`, runs `python -c "import ast..."` across all code cells, captures 4 screenshots, and writes `sprints/v3/REAL_QUALITY_REPORT.md`.

**How it works**:
Instead of storing API keys in environment variables or repo configs, the script opens a real Chromium window so the user enters their BYOK key directly in the UI. On `2403.03507v2.pdf`, live generation produced `nbformat=4.5` (`14` cells: `9` markdown, `5` code), all `8` tutorial sections, `0` Python syntax errors across `5` code cells, and the safety disclaimer cell (`PASS`):

```js
const pythonScript = [
  "import ast, json, sys",
  "cells = json.load(sys.stdin)",
  "errors = []",
  "for cell in cells:",
  "    try:",
  "        ast.parse(cell['source'], filename=cell['id'])",
  "    except SyntaxError as exc:",
  "        errors.append({'id': cell['id'], 'line': exc.lineno, 'msg': exc.msg})",
  "print(json.dumps({'checked': len(cells), 'errors': errors}))",
].join("\n");
```

---

### `Dockerfile`, `.dockerignore`, & `docker-compose.yml`
**Purpose**: Packages Paper2Colab into a minimal, non-root Node 22 Alpine container running the Next.js standalone server and verifiable locally via Docker Compose.
**Key Highlights**:
- Multi-stage `Dockerfile`: `deps` (`npm ci --ignore-scripts`) → `builder` (`next build` with `output: "standalone"`) → `runner` (`adduser nextjs`, `.next/standalone`, `.next/static`, `/api/health` `HEALTHCHECK`, `CMD ["node", "server.js"]`).
- `.dockerignore`: Excludes `node_modules`, `.next`, `.git`, `aws_access_key.md`, `*_accessKeys.csv`, `.terraform`, `*.tfvars`, and `tests/screenshots`.
- `docker-compose.yml`: Maps `3000:3000` with `NODE_ENV=production` and `/api/health` healthcheck.

**How it works**:
Copying only `package*.json`, config files, and `src/` into the builder guarantees local credential files and Terraform directories never enter any Docker image layer. Running `USER nextjs` adheres to least-privilege container security.

---

### `.github/workflows/ci.yml` & `.github/workflows/deploy.yml`
**Purpose**: Automates merge-blocking quality/security verification on PRs and pushes (`ci.yml`) and automatically deploys passing `main` builds to AWS ECS Fargate (`deploy.yml`).
**Key Jobs**:
- `ci.yml` (`CI`): Runs 3 parallel jobs on `ubuntu-latest` — `Typecheck, Vitest & Next Build`, `Playwright E2E Tests`, and `Security Scan (Semgrep & npm audit)`. Configured as strict required checks on `main` via GitHub branch protection.
- `deploy.yml` (`CD Deploy to AWS ECS Fargate`): Triggered by `workflow_run` (`workflows: ["CI"]`, `types: [completed]`) strictly when `push` to `main` concludes with `success` (plus `workflow_dispatch`); configures AWS credentials from GitHub Secrets, logs in to ECR, builds and pushes `:latest` + `:<sha>`, triggers `aws ecs update-service --force-new-deployment`, waits for `services-stable`, and curls `$ALB_URL/api/health` + `$ALB_URL/`.

**How it works**:
Guarding `deploy.yml` on `github.event.workflow_run.event == 'push' && github.event.workflow_run.head_branch == 'main' && github.event.workflow_run.conclusion == 'success'` guarantees unmerged PR commits never touch production ECS while every merged `main` commit deploys automatically after CI turns green.

---

### `infra/terraform/backend.tf`, `variables.tf`, `main.tf`, `outputs.tf`, & `.terraform.lock.hcl`
**Purpose**: Provisions and manages all AWS cloud infrastructure for Paper2Colab in `ap-southeast-2` with encrypted S3 remote state.
**Key Resources (`main.tf`, 19 resources total)**:
- Networking: Dedicated VPC (`10.20.0.0/16`), 2 public subnets across AZs (`us-east-1` was blocked by AWS Organization SCP `p-jqeoaksv`, whereas `ap-southeast-2` is permitted), Internet Gateway, route table, ALB security group (TCP `80`), and ECS task security group (TCP `3000` allowed strictly from the ALB SG).
- Compute, Registry & Logging: ECR repository `paper2colab` (`scan_on_push = true`, `AES256`, lifecycle retaining last 10 images), CloudWatch log group `/ecs/paper2colab` (14-day retention), `AmazonECSTaskExecutionRolePolicy` IAM role, ECS cluster `paper2colab-cluster`, Fargate task (`512` CPU / `1024` MiB, `X86_64`), ALB + `/api/health` target group (`200` matcher), and ECS Fargate service `paper2colab-service`.
- State (`backend.tf`): S3 bucket `paper2colab-tfstate-383741780353-ap-southeast-2` with `encrypt = true` and Terraform v1.17 native `use_lockfile = true` (requiring no DynamoDB permissions).

**How it works**:
Because the AWS Organization SCP permits `ap-southeast-2` and denies `us-east-1`, both AWS CLI defaults and Terraform target `ap-southeast-2`. Putting ECS tasks behind an ALB with ingress locked to `aws_security_group.alb.id` prevents direct public access to port `3000`.

---

### Sprint v3 Automated Tests (`tests/`)
**Purpose**: Verifies new Sprint v3 functionality, infrastructure configs, and end-to-end flows with minimal unit/integration tests and focused Playwright E2E checks.
**Key Test Files**:
- Unit: `tests/unit/arxiv.test.ts` (4 tests), `tests/unit/notebook-quality.test.ts` (3 tests).
- Integration: `tests/integration/api-health.test.ts` (2 tests), `tests/integration/api-arxiv-health.test.ts` (2 tests), `tests/integration/docker-config.test.ts` (3 tests), `tests/integration/ci-workflow.test.ts` (1 test), `tests/integration/terraform-config.test.ts` (3 tests), `tests/integration/cd-workflow.test.ts` (1 test).
- E2E: `tests/e2e/arxiv-flow.spec.ts` (1 full flow with 5 screenshots), `tests/e2e/brand-logo.spec.ts` (1 logo visibility + screenshot check).

## Data Flow
1. **User Input**: User opens `http://paper2colab-alb-1481059287.ap-southeast-2.elb.amazonaws.com` (or local `http://127.0.0.1:3000`), enters their BYOK Gemini API key, and selects either `Upload PDF` or `arXiv URL / ID`.
2. **arXiv / PDF Ingestion**: `HomePage` validates inputs client-side (`parseArxivTarget` / `%PDF-`) and `useNotebookGenerator` submits `FormData` to `POST /api/generate`. If `arxivUrl` is supplied, `fetchArxivPdf` downloads `https://arxiv.org/pdf/<id>.pdf` (`15s` timeout, `32 MB` cap, redirect-host allowlist, `%PDF-` check).
3. **Notebook Synthesis & Safety Disclaimer**: `streamPaperToColab` streams Gemini SSE events to `LiveProgressFeed` (spinner + stage logs), scans code cells via `scanGeneratedCodeCells`, and `ExportActions` applies `withSafetyDisclaimer()` before `.ipynb` download or Colab Gist creation.
4. **CI/CD & Production Delivery**: Every push/PR triggers `.github/workflows/ci.yml` (blocking merge on failure via branch protection). Merges to `main` automatically trigger `.github/workflows/deploy.yml`, pushing `:latest` & `:<sha>` to ECR and updating the Terraform-managed ECS Fargate service behind the ALB.

## Test Coverage
- **Unit (`tests/unit/`, 31 tests across 9 files — Vitest)**: Includes 24 Sprint v1/v2 tests plus 4 arXiv parser/SSRF/disclaimer tests (`arxiv.test.ts`) and 3 notebook quality validator tests (`notebook-quality.test.ts`).
- **Integration (`tests/integration/`, 36 tests across 13 files — Vitest)**: Includes 24 Sprint v1/v2 tests plus `/api/health` + standalone config (`2`), `/api/generate` arXiv ingestion (`2`), Docker config (`3`), CI YAML (`1`), Terraform HCL (`3`), and CD YAML (`1`).
- **E2E (`tests/e2e/`, 16 tests across 12 files — Playwright Chromium)**: All 14 Sprint v1/v2 E2E specs plus `arxiv-flow.spec.ts` (API key → arXiv URL → spinner → 8 sections → `.ipynb` download with safety disclaimer, 5 screenshots) and `brand-logo.spec.ts` (`BrandLogo` visibility + header preview screenshot).
- **Interactive Real-Quality Test (`scripts/real-quality-test.mjs` — live Gemini API)**: Headed Chromium run on `D:\Colaberry\MSD\Day1\2403.03507v2.pdf` with user-entered Gemini API key verified `nbformat=4.5`, `8` sections, `5/5` Python code cells passing `ast.parse` (`0` syntax errors), safety disclaimer cell, and 4 proof screenshots (`tests/screenshots/v3-task4-01..04-*.png`).

## Security Measures
- **Credential & Repo Hygiene**: `.gitignore` and `.dockerignore` block `aws_access_key.md`, `*_accessKeys.csv`, `*.tfvars`, `.terraform/`, and `*.tfstate*`; git history verified at `0` credential files; AWS deploy credentials stored strictly in GitHub Actions Secrets via `gh secret set`.
- **SSRF Protection (`src/lib/arxiv.ts` & `src/lib/arxiv-parser.ts`)**: Strict `arxiv.org` / `www.arxiv.org` host allowlist, regex-constrained arXiv IDs, no embedded URL credentials/ports, manual HTTPS redirect pinning, `15s` timeout, `32 MB` streaming cap, and `%PDF-` magic-byte check.
- **Guaranteed `.ipynb` Safety Disclaimer**: `withSafetyDisclaimer()` prepends an explicit code-review notice before every `.ipynb` download and Colab Gist export, complementing `scanGeneratedCodeCells` warnings.
- **Least-Privilege Containers & AWS Network**: Non-root `nextjs` user inside Alpine Docker container; ECS Fargate tasks only accept port `3000` from the ALB security group; ECR image scanning on push + AES256 encryption enabled; encrypted S3 state bucket with public access blocked.
- **Automated Gatekeeping (`ci.yml` + Branch Protection)**: `semgrep --config auto src/ scripts/real-quality-test.mjs` (`0` findings across `33` files) and `npm audit --audit-level=high` (`0` vulnerabilities) run on every push/PR and block merges on failure.

## Known Limitations
- **HTTP-Only ALB Endpoint (No HTTPS/ACM)**: The AWS ALB serves HTTP on port `80` (`http://paper2colab-alb-1481059287.ap-southeast-2.elb.amazonaws.com`); production BYOK API key entry over public networks should sit behind HTTPS (ACM certificate + Route53 domain + HTTP→HTTPS redirect).
- **Single-Instance In-Memory Rate Limiting**: `rate-limit.ts` remains in-memory per ECS task; scaling `desired_count > 1` without Redis/Upstash divides rate-limit enforcement across tasks.
- **Local `next dev` Hydration Warning on Browser Extensions / Playwright**: Dev-mode React hydration logs a benign `caret-color: transparent` style mismatch in local dev logs (does not appear in production `standalone` ECS builds or affect functionality).
- **Mocked External APIs in Automated CI**: Automated Vitest and Playwright CI tests mock Gemini, GitHub Gist, and arXiv HTTP responses for determinism and zero quota usage; live Gemini generation is covered via the manual interactive `npm run test:quality` runner.
- **AWS Resource Ongoing Cost**: ECS Fargate (`desired_count = 1`) and the Application Load Balancer remain running in `ap-southeast-2` and accrue hourly AWS charges until scaled to `0` or destroyed with `terraform destroy`.

## What's Next
- **v4 — Custom Domain HTTPS, Distributed Limits & Researcher Persistence**:
  - Provision Route53 + ACM TLS certificate on the ALB with port `80 -> 443` redirect and `Strict-Transport-Security` header.
  - Replace the in-memory rate limiter with Redis/ElastiCache or Upstash for multi-task ECS auto-scaling (`desired_count >= 2`).
  - Add user accounts / workspace persistence (saved generated `.ipynb` history) and Gemini Files API upload (`fileData`) for larger PDFs.
