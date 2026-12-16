# Sprint v2 — PRD: Paper2Colab Security Hardening & KaTeX Math Rendering

## Overview
Harden **Paper2Colab** for public BYOK (Bring Your Own Key) deployment by addressing every High, Medium, and Low finding from the Sprint v1 security review—adding `%PDF-` magic-byte checks, strict Zod schemas, rate limiting, upstream timeouts, HTTP security headers (CSP), prompt-injection delimiters, and generated Python cell safety scanning—while upgrading the notebook previewer with native KaTeX LaTeX math rendering.

## Goals
- Eliminate input validation and configuration gaps across `/api/generate` and `/api/colab-gist` (`%PDF-` magic-byte checks, strict Zod validation, origin verification, and HTTP security headers including CSP).
- Protect the server from abuse and resource exhaustion via per-IP rate limiting, request payload caps, and upstream `AbortSignal.timeout` bounds while keeping BYOK Gemini API key flow.
- Mitigate indirect prompt-injection and unsafe Colab execution risks by isolating untrusted prompt inputs and scanning generated Python cells for risky shell/network primitives before download or Colab export.
- Render inline (`$...$`) and display (`$$...$$`) LaTeX equations cleanly with KaTeX inside `NotebookCell` so researcher-grade mathematical derivations are immediately legible in the previewer.
- Verify all hardening controls and KaTeX rendering with automated unit, integration, and Playwright E2E regression tests alongside clean `semgrep` and `npm audit` scans.

## User Stories
- As a security-conscious researcher, I want uploaded files verified as real PDFs (`%PDF-`) and API responses protected with CSP and security headers, so that malformed inputs and browser attacks cannot compromise my session or API keys.
- As an operator hosting Paper2Colab publicly with BYOK keys, I want per-IP rate limiting, strict payload validation, and upstream fetch timeouts on API routes, so that abusive traffic cannot exhaust server memory or hang workers.
- As a researcher downloading a generated `.ipynb`, I want risky shell or network patterns (`!curl`, `subprocess`, `os.system`, etc.) flagged visibly in the previewer before I run code in Google Colab, so that prompt-injected PDFs cannot trick me into executing harmful commands.
- As a researcher reading paper derivations in the browser previewer, I want LaTeX equations rendered cleanly with KaTeX, so that I can verify the mathematical formulation before opening Google Colab.

## Technical Architecture

### Tech Stack Additions
- **Validation**: `zod` for strict schema validation on `/api/generate` options and `/api/colab-gist` notebook payloads
- **Math Rendering**: `katex` (loaded locally from `node_modules/katex/dist/katex.min.css`, rendered safely with `trust: false` and `strict: false` — no external CDN script execution)
- **Rate Limiting & Timeouts**: In-memory sliding-window rate limiter (`src/lib/rate-limit.ts`) returning `429` + `Retry-After`, paired with `AbortSignal.timeout()` combined with `request.signal` via `AbortSignal.any()`
- **Security Headers & Origin Guard**: Next.js `headers()` in `next.config.mjs` (CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`) + `Origin` check helper for `POST` routes
- **Code Safety Scanner**: Deterministic static pattern analyzer (`src/lib/code-safety.ts`) inspecting generated Python cells for shell escapes, subprocess execution, dynamic `eval`/`exec`, and outbound network helpers

### Component Diagram

```text
┌──────────────────────────────────────────────────────────────────────┐
│                   Browser (Next.js UI + CSP Headers)                 │
│                                                                      │
│  PdfDropzone (%PDF- header check) + ApiKeyInput (BYOK, no server log)│
│                                 │                                    │
│                                 ▼                                    │
│  NotebookPreviewer ──▶ SafetyBanner (flagged cells summary)          │
│                    └─▶ NotebookCell (KaTeX math + per-cell warnings) │
└─────────────────────────────────┬────────────────────────────────────┘
                                  │ POST /api/generate | /api/colab-gist
                                  ▼
┌──────────────────────────────────────────────────────────────────────┐
│                Hardened Next.js Route Handlers (Node.js)             │
│                                                                      │
│  1. Origin Guard (403 on cross-origin mismatch)                      │
│  2. Sliding-Window Rate Limiter (429 + Retry-After)                  │
│  3. Zod Schema + %PDF- Magic-Byte + Size Validation (400)            │
│  4. Prompt-Injection Delimiters + Gemini Stream (AbortSignal.timeout)│
│  5. Code Safety Scanner (code-safety.ts) ──▶ safetyFindings metadata │
└──────────────────────────────────────────────────────────────────────┘
```

### Data Flow
1. Browser loads with strict CSP and security headers configured in `next.config.mjs`.
2. `PdfDropzone` validates both file metadata and `%PDF-` magic bytes locally before enabling generation.
3. On submit, `POST /api/generate` checks `Origin` header, applies per-IP rate limiting, validates `FormData` fields strictly with Zod (`400` on invalid model/thinking/framework), and verifies `%PDF-` bytes server-side.
4. `streamPaperToColab` wraps `filename` and `focusNotes` inside explicit prompt delimiters, enforces `AbortSignal.any([request.signal, AbortSignal.timeout(...)])`, and scans every generated `code` cell with `scanGeneratedCodeCells` before emitting the `complete` SSE event (`GenerationResult.safetyFindings`).
5. `NotebookPreviewer` and `NotebookCell` render KaTeX equations cleanly and display clear warning badges if any generated cell contains flagged shell/network patterns.
6. `POST /api/colab-gist` validates `Origin`, rate limits requests, enforces a payload size cap and full `JupyterNotebook` Zod schema, and uses `AbortSignal.timeout()` when calling GitHub.

## Out of Scope (v3+)
- User authentication, login/signup accounts, and database-backed saved notebook history
- Server-managed Gemini API key vault, billing, and multi-tenant usage dashboards
- Migrating PDF uploads from `inlineData` to Gemini Files API (`media.upload`)
- Direct arXiv URL fetching and interactive in-browser Python execution sandbox

## Dependencies
- Completed Sprint v1 codebase ([sprints/v1/WALKTHROUGH.md](file:///d:/Colaberry/MSD/Day3-PRD/sprints/v1/WALKTHROUGH.md))
- `zod` and `katex` (`@types/katex`) npm packages
- React 19 upgrade (`react`, `react-dom`, `@types/react`, `@types/react-dom`) compatible with Next.js `16.5.1`
