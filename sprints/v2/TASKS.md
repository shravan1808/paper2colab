# Sprint v2 — Tasks

## Status: Complete

- [x] Task 1: Install `zod` and `katex` dependencies and configure HTTP security headers in `next.config.mjs` (P0)
  - Acceptance: `zod`, `katex`, and `@types/katex` installed with `npm audit` clean (`0` vulnerabilities); `next.config.mjs` configures `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, and `Permissions-Policy`
  - Files: package.json, package-lock.json, next.config.mjs
  - Completed: 2026-12-16 — Installed zod, katex, @types/katex, and @types/node@^22.12.0; added CSP, X-Frame-Options, nosniff, Referrer-Policy, and Permissions-Policy headers in next.config.mjs; verified via 19 Vitest tests, 11 Playwright E2E tests, semgrep (0 findings), and npm audit (0 vulnerabilities).

- [x] Task 2: Add `%PDF-` magic-byte header validation on client and server PDF ingestion (P0)
  - Acceptance: Files missing the `%PDF-` magic-byte signature (`0x25 0x50 0x44 0x46 0x2D`) are rejected with a clear error even when renamed to `.pdf` with `application/pdf` MIME type
  - Files: src/lib/pdf-validation.ts, src/components/PdfDropzone.tsx, src/app/api/generate/route.ts
  - Completed: 2026-12-16 — Added hasPdfMagicBytes and validatePdfMagicBytes in pdf-validation.ts and enforced %PDF- header checks in PdfDropzone and POST /api/generate; verified via 22 Vitest tests, 11 Playwright E2E tests, semgrep (0 findings), and npm audit (0 vulnerabilities).

- [x] Task 3: Enforce strict Zod schemas, payload caps, and sanitized upstream errors on API routes (P0)
  - Acceptance: Invalid `model`/`reasoningEffort`/`framework` enum values return `400` in `/api/generate` (no silent fallback); `/api/colab-gist` enforces a payload size limit and strict `JupyterNotebook` Zod validation; upstream API errors are mapped cleanly without leaking raw internal payloads
  - Files: src/lib/validation/api-schemas.ts, src/lib/gemini-stream.ts, src/app/api/generate/route.ts, src/app/api/colab-gist/route.ts
  - Completed: 2026-12-16 — Added GenerateOptionsFormSchema, ColabGistRequestSchema (10 MB cap + strict nbformat cell validation), SafeOperationalError, and sanitizeUpstreamError in api-schemas.ts; wired into /api/generate, /api/colab-gist, and gemini-stream.ts; verified via 30 Vitest tests, 11 Playwright E2E tests, semgrep (0 findings), and npm audit (0 vulnerabilities).

- [x] Task 4: Add per-IP sliding-window rate limiting and upstream `AbortSignal.timeout` (P0)
  - Acceptance: Exceeding the per-IP request threshold on `/api/generate` or `/api/colab-gist` returns `429` with `Retry-After` header; outbound Gemini and GitHub `fetch` calls enforce server-side timeouts combined with `request.signal`
  - Files: src/lib/rate-limit.ts, src/lib/gemini-stream.ts, src/app/api/generate/route.ts, src/app/api/colab-gist/route.ts
  - Completed: 2026-12-16 — Implemented SlidingWindowRateLimiter, getClientIp, enforceRateLimit (429 + Retry-After), and combineAbortSignals in rate-limit.ts; wired 120s Gemini and 15s GitHub timeouts; verified via 36 Vitest tests, 11 Playwright E2E tests, semgrep (0 findings), and npm audit (0 vulnerabilities).

- [x] Task 5: Harden `paper-to-colab.ts` prompts against indirect PDF and focusNotes prompt injection (P0)
  - Acceptance: `filename` and `focusNotes` are wrapped in explicit data delimiters, and system instructions explicitly instruct Gemini to ignore embedded PDF directives and never emit shell downloads, credential access, or exfiltration code
  - Files: src/lib/prompts/paper-to-colab.ts
  - Completed: 2026-12-16 — Added sanitizePromptData (strips control chars and escapes XML angle brackets), wrapped filename/focusNotes in <pdf_filename>/<user_focus_notes> delimiters, and added mandatory prompt-injection & shell/exfiltration guardrails; verified via 38 Vitest tests, 11 Playwright E2E tests, semgrep (0 findings), and npm audit (0 vulnerabilities).

- [x] Task 6: Implement static Python cell safety scanner (`code-safety.ts`) and surface warnings in previewer (P0)
  - Acceptance: Generated code cells are scanned for risky patterns (`!`, `%%bash`, `subprocess`, `os.system`, `curl`, `wget`, `eval`, `exec`); `GenerationResult.safetyFindings` is returned in `complete` SSE event and displayed as a warning banner + per-cell badges in `NotebookPreviewer` and `NotebookCell`
  - Files: src/lib/code-safety.ts, src/types/notebook.ts, src/lib/gemini-stream.ts, src/components/NotebookPreviewer.tsx, src/components/NotebookCell.tsx
  - Completed: 2026-12-16 — Implemented scanGeneratedCodeCells in code-safety.ts (avoiding false positives on model.eval() and standard pip install), wired safetyFindings into gemini-stream.ts, and added safety-warning-banner + cell-safety-badge/details in NotebookPreviewer and NotebookCell; verified via 41 Vitest tests, 12 Playwright E2E tests, semgrep (0 findings), and npm audit (0 vulnerabilities).

- [x] Task 7: Render inline and display LaTeX math with KaTeX in `NotebookCell` previewer (P1)
  - Acceptance: Markdown cells render `$...$` inline and `$$...$$` display math cleanly using local `katex` (`trust: false`, `strict: false`) without external CDN scripts or XSS risk, styled cleanly for the `#0E0C0C` ARC Prize theme
  - Files: src/components/NotebookCell.tsx, src/app/layout.tsx, src/app/globals.css
  - Completed: 2026-12-17 — Created markdown-math.ts tokenizer/block parser, imported local katex CSS in layout.tsx, styled dark KaTeX math in globals.css, and rendered $...$/$$...$$ safely via katex.render (trust: false) in NotebookCell; verified via 43 Vitest tests, 13 Playwright E2E tests, semgrep (0 findings), and npm audit (0 vulnerabilities).

- [x] Task 8: Add `Origin` validation on `POST` routes and upgrade React 18 to React 19 (P1)
  - Acceptance: Cross-origin `POST` requests with mismatched `Origin` header return `403`; React 19 builds cleanly with zero Next.js 16 deprecation warnings and `npm audit` clean (`0` vulnerabilities)
  - Files: src/lib/security/origin-check.ts, src/app/api/generate/route.ts, src/app/api/colab-gist/route.ts, package.json
  - Completed: 2026-12-17 — Implemented verifySameOrigin in origin-check.ts (403 on mismatched/malformed Origin) wired into /api/generate and /api/colab-gist, and upgraded react/react-dom/@types/react/@types/react-dom to v19 (eliminating Next.js 16 deprecation warning); verified via 47 Vitest tests, 13 Playwright E2E tests, semgrep (0 findings), and npm audit (0 vulnerabilities).

- [x] Task 9: Add Sprint v2 security & KaTeX regression test suite and run full verification (P2)
  - Acceptance: All unit, integration, and Playwright E2E tests (covering security headers, `%PDF-` rejection, `429` rate limits, `403` origin check, code-safety warning UI, and KaTeX rendering) pass; `semgrep --config auto src/` reports `0` findings and `npm audit` reports `0` vulnerabilities
  - Files: tests/unit/code-safety.test.ts, tests/integration/security-hardening.test.ts, tests/e2e/v2-security-katex.spec.ts
  - Completed: 2026-12-17 — Added consolidated security-hardening.test.ts and v2-security-katex.spec.ts regression tests; verified 48 Vitest tests (14 files), 14 Playwright E2E tests against next start, React 19 production build (0 deprecation warnings), tsc --noEmit, semgrep --config auto src/ (0 findings), and npm audit (0 vulnerabilities).
