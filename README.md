# Paper2Colab

Turn research paper PDFs and arXiv papers into runnable, 8-section **Google Colab** replication tutorials powered by **Google Gemini** reasoning models.

Built across three structured engineering sprints (`v1` MVP → `v2` Security Hardening & KaTeX → `v3` Production Readiness, arXiv Ingestion, Real-Paper Quality Testing, Docker, GitHub Actions CI/CD, and AWS ECS Fargate Terraform).

---

## Table of Contents

- [Features](#features)
- [Architecture](#architecture)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Quick Start (Local Development)](#quick-start-local-development)
- [Testing & Quality Verification](#testing--quality-verification)
- [Docker & Docker Compose](#docker--docker-compose)
- [CI/CD (GitHub Actions)](#cicd-github-actions)
- [AWS ECS Fargate Deployment (Terraform)](#aws-ecs-fargate-deployment-terraform)
- [Security Controls](#security-controls)
- [Sprint History](#sprint-history)

---

## Features

- **Bring Your Own Gemini API Key (BYOK)**: Supports modern `AQ.` and classic `AIza...` Google AI Studio keys (`sessionStorage`-optional, never persisted server-side) with automatic free-tier model fallback (`gemini-3.8-flash` → `gemini-3.6-flash` → `gemini-3.5-flash-lite` → `gemini-2.5-flash-lite`).
- **Dual Paper Input (`Upload PDF` | `arXiv URL / ID`)**:
  - Drag-and-drop or browse local `.pdf` files (`<= 32 MB`, client and server `%PDF-` magic-byte header verification).
  - Paste an `arxiv.org/abs/<id>`, `arxiv.org/pdf/<id>`, or bare arXiv ID (e.g. `2403.03507v2`) for SSRF-safe server fetching.
- **Structured 8-Section Colab Synthesis**:
  1. Paper Abstract, Notation & Replication Roadmap
  2. Colab Environment, Dependencies & Deterministic Config
  3. Mathematical Formulation & Core Mechanism
  4. Realistic Synthetic Data Generator & Exploratory Diagnostics
  5. Core Algorithm / Model Implementation (`PyTorch`, `JAX`, or `NumPy/SciPy`)
  6. Training / Inference Loop & Convergence Verification
  7. Targeted Ablation / Sensitivity Study
  8. Researcher Takeaways & Extension Hooks
- **Live Synthesis Stream & Local KaTeX Previewer**: Real-time SSE progress stages, thinking delta feed, section jump outline, and offline/local KaTeX rendering (`$...$` inline and `$$...$$` display math).
- **One-Click `.ipynb` & Google Colab Export**: Downloads valid `nbformat v4.5` JSON guaranteed to include an explicit AI-generated code safety disclaimer cell, or publishes an unlisted GitHub Gist to launch directly in Google Colab.

---

## Architecture

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                Browser (Next.js 16 + React 19 + ARC Dark UI)                 │
│                                                                              │
│  HeaderBar (BrandLogo) + ApiKeyInput (BYOK, sessionStorage optional)         │
│  PdfDropzone [Upload PDF | arXiv URL/ID] + GenerationOptions                 │
│  LiveProgressFeed (SSE + spinner) ──▶ NotebookPreviewer (KaTeX + Safety UI)  │
│  ExportActions (Download .ipynb with Safety Disclaimer | Open in Colab)      │
└───────────────────────────────────┬──────────────────────────────────────────┘
                                    │ POST /api/generate | /api/colab-gist
                                    ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│                     Next.js Route Handlers (Node.js)                         │
│                                                                              │
│  • verifySameOrigin() (403) + SlidingWindowRateLimiter (429 + Retry-After)   │
│  • Zod Request Schemas + %PDF- Magic-Byte Check + 10 MB / 32 MB Payload Caps │
│  • fetchArxivPdf() (arxiv.org allowlist, manual redirects, 15s timeout)      │
│  • streamPaperToColab() (prompt delimiters, 120s timeout, fallback chain)    │
│  • scanGeneratedCodeCells() (Python safety scanner -> safetyFindings SSE)    │
│  • GET /api/health (liveness probe for Docker & AWS ALB)                     │
└──────────────────────────────────────────────────────────────────────────────┘
```

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Framework & UI** | Next.js `16.5.1` (App Router, `output: "standalone"`), React `19.3.1`, TypeScript `5.6`, Tailwind CSS `3.4` |
| **Validation & Math** | `zod` (`^4.6.7`), `katex` (`^0.19.1`, bundled locally without external CDNs) |
| **AI & APIs** | Google Gemini REST `streamGenerateContent?alt=sse`, GitHub Gists API, `arxiv.org` PDF endpoint |
| **Testing & SAST** | `vitest` (`^5.1.2`), `@playwright/test` (`^1.49.0`), Python `ast.parse` quality validator, `semgrep`, `npm audit` |
| **Containers & Cloud** | Docker (Node 22 Alpine), Docker Compose, GitHub Actions CI/CD, Terraform + AWS ECS Fargate / ALB / ECR / S3 |

---

## Project Structure

```text
.
├── .github/workflows/
│   ├── ci.yml                     # Merge-blocking CI: tsc, Vitest, next build, Playwright, Semgrep, npm audit
│   └── deploy.yml                 # Auto-CD to AWS ECR & ECS Fargate after main CI passes
├── infra/terraform/
│   ├── backend.tf                 # Encrypted S3 remote state + native lockfile (ap-southeast-2)
│   ├── main.tf                    # VPC, subnets, SGs, ECR, ALB (/api/health), CloudWatch, IAM, ECS Fargate
│   ├── variables.tf               # Region, app name, image tag, CPU/memory variables
│   └── outputs.tf                 # ALB URL, ECR URI, ECS cluster/service names
├── scripts/
│   └── real-quality-test.mjs      # Interactive headed Chromium quality test on live Gemini + Python AST check
├── sprints/
│   ├── v1/                        # MVP PRD, TASKS, WALKTHROUGH
│   ├── v2/                        # Security Hardening & KaTeX PRD, TASKS, WALKTHROUGH
│   └── v3/                        # Production Readiness PRD, TASKS, REAL_QUALITY_REPORT, WALKTHROUGH
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── colab-gist/        # POST GitHub Gist publisher (10 MB cap, Zod, 15s timeout)
│   │   │   ├── generate/          # POST PDF or arXiv URL -> Gemini SSE notebook synthesis
│   │   │   └── health/            # GET health check endpoint
│   │   ├── globals.css            # ARC Prize dark palette + KaTeX styles
│   │   ├── icon.svg               # SVG favicon
│   │   ├── layout.tsx             # Root layout importing local KaTeX CSS
│   │   └── page.tsx               # Workbench page
│   ├── components/                # BrandLogo, HeaderBar, ApiKeyInput, PdfDropzone, GenerationOptions, LiveProgressFeed, NotebookPreviewer, NotebookCell, SectionOutline, ExportActions
│   ├── hooks/                     # useNotebookGenerator SSE consumer hook
│   ├── lib/                       # arxiv, arxiv-parser, code-safety, gemini-key, gemini-stream, markdown-math, notebook-builder, notebook-quality, pdf-validation, rate-limit, prompts/, security/, validation/
│   └── types/                     # TypeScript interfaces for notebook specs, SSE events, and safety findings
├── tests/
│   ├── unit/                      # Vitest unit tests (31 tests across 9 files)
│   ├── integration/               # Vitest integration tests (36 tests across 13 files)
│   └── e2e/                       # Playwright Chromium E2E specs + screenshot proof (16 tests across 12 files)
├── Dockerfile                     # Multi-stage Node 22 Alpine build (non-root nextjs user)
├── docker-compose.yml             # Local production container runner on port 3000
└── next.config.mjs                # Standalone output + global CSP & security headers
```

---

## Quick Start (Local Development)

### Prerequisites
- **Node.js 22+** and **npm**
- **Python 3.10+** (only needed for `npm run test:quality` AST verification)
- A **Google AI Studio Gemini API Key** (`AQ...` or `AIza...`) entered in the browser UI when generating notebooks

### Run Locally

```bash
# 1. Install dependencies
npm ci --ignore-scripts

# 2. Start the Next.js development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), enter your Gemini API key, upload a research paper PDF (or switch to **arXiv URL / ID**), and click **Generate Colab Tutorial (.ipynb)**.

### Production Standalone Build

```bash
npm run build
node .next/standalone/server.js
```

> **Note**: Because `next.config.mjs` enables `output: "standalone"`, run the production bundle with `node .next/standalone/server.js` (or copy `.next/static` if running outside Docker).

---

## Testing & Quality Verification

```bash
# TypeScript type check
npx tsc --noEmit

# Unit & integration tests (Vitest — 22 files, 67 tests)
npm run test:unit

# End-to-end browser tests (Playwright Chromium — 12 files, 16 tests)
npx playwright install chromium
npm run test:e2e

# Dependency vulnerability audit
npm audit --audit-level=high

# Static security scan (Semgrep)
semgrep --config auto --error src/ scripts/real-quality-test.mjs
```

### Interactive Real-Paper Quality Test
To run a live end-to-end check against `D:\Colaberry\MSD\Day1\2403.03507v2.pdf` (or set `QUALITY_PDF_PATH=/path/to/paper.pdf`):

```bash
npm run build
npm run test:quality
```

This opens a visible Chromium browser, prompts you to enter your real Gemini API key in the UI, downloads the generated `.ipynb`, verifies `nbformat: 4`, `8` sections, Python AST validity across every code cell, and the safety disclaimer cell, and writes a report to [sprints/v3/REAL_QUALITY_REPORT.md](sprints/v3/REAL_QUALITY_REPORT.md).

---

## Docker & Docker Compose

```bash
# Build and start the containerized standalone app on http://localhost:3000
docker compose up -d --build

# Verify health endpoint
curl http://localhost:3000/api/health

# Stop and remove containers
docker compose down
```

---

## CI/CD (GitHub Actions)

1. **CI (`.github/workflows/ci.yml`)**: Runs on every `push` and `pull_request` to `main` across 3 parallel jobs:
   - `Typecheck, Vitest & Next Build`
   - `Playwright E2E Tests`
   - `Security Scan (Semgrep & npm audit)`
   Branch protection on `main` blocks merging if any of the 3 checks fail.
2. **CD (`.github/workflows/deploy.yml`)**: Runs automatically after `CI` passes on a `push` to `main` (or manually via `workflow_dispatch`), builds and pushes the image to Amazon ECR, triggers `aws ecs update-service --force-new-deployment`, waits for ECS stability, and checks `/api/health` and `/` on the ALB.
   - Required GitHub Actions Secrets: `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`, `ECR_REPOSITORY`, `ECS_CLUSTER`, `ECS_SERVICE`, `ALB_URL`.

---

## AWS ECS Fargate Deployment (Terraform)

Infrastructure definitions live in `infra/terraform/` (configured for `ap-southeast-2`):

```bash
# Bootstrap S3 Terraform state bucket (one-time)
aws s3api create-bucket --bucket paper2colab-tfstate-<account-id>-ap-southeast-2 --region ap-southeast-2 --create-bucket-configuration LocationConstraint=ap-southeast-2

# Initialize and provision ECR, VPC, ALB, CloudWatch, IAM, and ECS Fargate
cd infra/terraform
terraform init
terraform apply
```

### Stopping / Destroying AWS Resources (Avoid Ongoing Credits)
To eliminate all hourly AWS charges (`ALB` + `ECS Fargate`), run:

```bash
cd infra/terraform
terraform destroy
```

If using GitHub Actions CD, you can also keep the auto-deploy workflow paused while offline:

```bash
gh workflow disable "CD Deploy to AWS ECS Fargate"
```

---

## Security Controls

- **HTTP Security Headers (`next.config.mjs`)**: `Content-Security-Policy` (`default-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, and `Permissions-Policy`.
- **Origin & Rate Limits**: `verifySameOrigin()` blocks cross-origin `POST` requests (`403`); per-IP sliding-window limiters enforce `10 req/min` on `/api/generate` and `20 req/min` on `/api/colab-gist` (`429` + `Retry-After`).
- **SSRF & Input Validation**: Strict `zod` schemas, `%PDF-` magic-byte checks, `32 MB` PDF cap, `10 MB` Gist cap, and allowlisted `arxiv.org` fetching (`15s` timeout, manual HTTPS redirect validation).
- **Prompt & Output Safety**: XML data delimiters (`<pdf_filename>`, `<user_focus_notes>`), anti-exfiltration system instructions, static Python code-safety scanning (`code-safety.ts`), safe KaTeX (`trust: false`), and automatic `.ipynb` safety disclaimers (`withSafetyDisclaimer`).
- **Credential Hygiene**: Local AWS key files (`aws_access_key.md`, `*_accessKeys.csv`) and Terraform state/vars are ignored in `.gitignore` and `.dockerignore`.

---

## Sprint History

- **Sprint v1**: [PRD](sprints/v1/PRD.md) · [Tasks](sprints/v1/TASKS.md) · [Walkthrough](sprints/v1/WALKTHROUGH.md)
- **Sprint v2**: [PRD](sprints/v2/PRD.md) · [Tasks](sprints/v2/TASKS.md) · [Walkthrough](sprints/v2/WALKTHROUGH.md)
- **Sprint v3**: [PRD](sprints/v3/PRD.md) · [Tasks](sprints/v3/TASKS.md) · [Real Quality Report](sprints/v3/REAL_QUALITY_REPORT.md) · [Walkthrough](sprints/v3/WALKTHROUGH.md)
