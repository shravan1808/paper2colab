# Sprint v2 — Walkthrough: Security Hardening & KaTeX Math Rendering

## Summary
Hardened **Paper2Colab** for public BYOK (Bring Your Own Key) deployment by eliminating the security and validation gaps identified after Sprint v1 and upgrading the notebook previewer with local KaTeX LaTeX math rendering. Added HTTP security headers (CSP, `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`), `Origin` validation on `POST` routes, `%PDF-` magic-byte header verification, strict `zod` request schemas, per-IP sliding-window rate limiting, `AbortSignal.timeout` bounds, prompt-injection data delimiters, a static Python cell safety scanner with previewer warnings, and a clean React 19 upgrade.

## Architecture Overview

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                 Browser (Next.js 16 + React 19 + CSP Headers)                │
│                                                                              │
│  PdfDropzone (%PDF- magic-byte check) + ApiKeyInput (BYOK, sessionStorage)   │
│                                   │                                          │
│                                   ▼                                          │
│  NotebookPreviewer ──▶ SafetyBanner (flagged cells summary)                  │
│                    └─▶ NotebookCell                                          │
│                          ├─ MathExpression (local KaTeX, trust: false)       │
│                          └─ Per-cell Review badges + finding alerts          │
└───────────────────────────────────┬──────────────────────────────────────────┘
                                    │ POST /api/generate | /api/colab-gist
                                    ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│                   Hardened Next.js Route Handlers (Node.js)                  │
│                                                                              │
│  1. verifySameOrigin() ──▶ 403 on cross-origin / malformed Origin            │
│  2. enforceRateLimit() ──▶ 429 + Retry-After (10/min generate, 20/min gist)  │
│  3. Zod Schemas + 10 MB / 32 MB caps + validatePdfMagicBytes() ──▶ 400 / 413 │
│  4. Prompt Delimiters (<pdf_filename>, <user_focus_notes>) + Sanitized Errors│
│  5. combineAbortSignals(clientSignal, 120s / 15s timeout)                    │
│  6. scanGeneratedCodeCells() ──▶ safetyFindings in complete SSE event        │
└──────────────────────────────────────────────────────────────────────────────┘
```

## Files Created/Modified

### `package.json` & `package-lock.json`
**Purpose**: Added `zod`, `katex`, and `@types/katex`, aligned `@types/node` to `^22.20.8`, and upgraded React from v18 to v19.
**Key Dependencies**:
- `zod` (`^4.6.7`) — Runtime schema validation for API inputs and Jupyter notebook payloads.
- `katex` (`^0.19.1`) & `@types/katex` (`^0.16.8`) — Local LaTeX math rendering without third-party CDN scripts.
- `react` & `react-dom` (`^19.3.1`) — Eliminated the Next.js 16 React 18 deprecation warning while keeping `npm audit` at `0` vulnerabilities.

**How it works**:
`next build` previously emitted a React 18 deprecation warning on Next.js 16.5.1, and `vitest@5.1.2` expected Node 22+ types. Upgrading `@types/node` and React 19 together resolved all peer warnings cleanly with zero `--force` or `--legacy-peer-deps` overrides.

---

### `next.config.mjs`
**Purpose**: Applies defense-in-depth HTTP security headers globally across every route (`/(.*)`).
**Key Symbols**:
- `cspDirectives` — Builds environment-aware `Content-Security-Policy` directives (`'unsafe-eval'` included only outside `production`).
- `nextConfig.headers()` — Attaches `Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, and `Permissions-Policy`.

**How it works**:
Every page and API response includes strict framing (`frame-ancestors 'none'` and `X-Frame-Options: DENY`), MIME-sniffing protection (`nosniff`), `Referrer-Policy: no-referrer`, and disabled camera/microphone/geolocation permissions. Local KaTeX stylesheets and bundled fonts satisfy `style-src 'self' 'unsafe-inline'` and `font-src 'self' data:` without relaxing `default-src 'self'` or `object-src 'none'`:

```js
const cspDirectives = [
  "default-src 'self'",
  isProd
    ? "script-src 'self' 'unsafe-inline'"
    : "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
].join("; ");
```

---

### `src/lib/security/origin-check.ts`
**Purpose**: Blocks cross-origin browser `POST` requests to API endpoints with HTTP `403`.
**Key Functions**:
- `verifySameOrigin(request)` — Compares the `Origin` header's `host` against `x-forwarded-host`, `host`, or the request URL host.

**How it works**:
Browsers always send an `Origin` header on cross-site `fetch`/form `POST` requests. If `Origin` is absent (such as direct CLI calls or unit tests), `verifySameOrigin` returns `null`; if `Origin` is present, malformed, uses a non-HTTP(S) scheme, or does not match the server's host, it rejects the request immediately with `403` before rate-limit buckets are consumed.

---

### `src/lib/rate-limit.ts`
**Purpose**: Provides in-memory per-IP sliding-window rate limiting and combined client/server abort signals.
**Key Functions**:
- `createRateLimiter(config)` — Tracks per-IP request timestamps within `windowMs`, pruning stale keys once the map exceeds `2000` entries.
- `getClientIp(request)` — Extracts the leading IP from `x-forwarded-for`, falls back to `x-real-ip`, or returns `"local"`.
- `enforceRateLimit(request, limiter)` — Returns a `429` JSON response with a `Retry-After` header when a client exceeds its quota.
- `combineAbortSignals(clientSignal, timeoutMs)` — Combines `request.signal` and `AbortSignal.timeout(timeoutMs)` using `AbortSignal.any()`.

**How it works**:
Two pre-configured limiters protect the backend (`generateRateLimiter`: `10` requests/min; `colabGistRateLimiter`: `20` requests/min). Keeping a sliding-window timestamp array per key lets the limiter compute an exact `Retry-After` delay (`Math.ceil((oldest + windowMs - now) / 1000)`), while `combineAbortSignals` guarantees hung upstream connections abort even if the browser never disconnects.

---

### `src/lib/validation/api-schemas.ts`
**Purpose**: Centralizes strict `zod` request schemas, the `10 MB` Gist body cap, operational error tagging, and upstream error sanitization.
**Key Symbols**:
- `GenerateOptionsFormSchema` — Validates `model`, `reasoningEffort`, `framework`, and `focusNotes` (`<= 1000` chars) with strict enums (no silent fallback on invalid strings).
- `JupyterNotebookSchema` & `ColabGistRequestSchema` — Validates `nbformat: 4`, `nbformat_minor`, metadata, typed `markdown`/`code` cells, and non-whitespace GitHub PAT (`>= 10` chars).
- `SafeOperationalError`, `sanitizeUpstreamError(provider, status)`, & `toSafeStreamErrorMessage(err)` — Maps upstream HTTP errors and timeouts to clean messages without forwarding raw GCP/GitHub error payloads.

**How it works**:
Previously, invalid enum strings fell back silently to defaults and upstream error JSON (`error.message`) was forwarded verbatim to the client. Tagging only vetted operational messages with `SafeOperationalError` and mapping external statuses through `sanitizeUpstreamError` ensures unexpected internal errors collapse to `"Unexpected error during notebook generation."` while preserving actionable status guidance (`401`/`403`/`429`/`504`).

---

### `src/lib/pdf-validation.ts` & `src/components/PdfDropzone.tsx`
**Purpose**: Adds `%PDF-` magic-byte header verification alongside extension, MIME, and `32 MB` size checks on both client and server.
**Key Functions**:
- `hasPdfMagicBytes(bytes)` — Verifies the first 5 bytes equal `[0x25, 0x50, 0x44, 0x46, 0x2D]` (`%PDF-`).
- `validatePdfMagicBytes(source)` — Reads only the first 5 bytes via `source.slice(0, 5)` so invalid files are rejected without loading large binaries.

**How it works**:
A renamed HTML file or executable claiming `application/pdf` previously passed validation. `PdfDropzone` now awaits `validatePdfMagicBytes(candidate)` inside `handleCandidateFile` (using a `selectionVersionRef` counter to discard stale async reads if the user clears or swaps files quickly), and `POST /api/generate` enforces the exact same check server-side before streaming to Gemini.

---

### `src/lib/prompts/paper-to-colab.ts`
**Purpose**: Isolates untrusted `filename` and `focusNotes` strings and instructs Gemini to ignore prompt-injection payloads inside uploaded PDFs.
**Key Functions**:
- `sanitizePromptData(value, collapseNewlines)` — Strips ASCII control characters and escapes `<`/`>` (`&lt;`/`&gt;`) to neutralize tag-breakout attempts.
- `buildPaperToColabInstructions(options)` & `buildPaperToColabUserPrompt(filename, options)` — Adds mandatory security guardrails and wraps inputs in `<pdf_filename>` and `<user_focus_notes>` delimiters.

**How it works**:
Because uploaded PDFs and focus notes come from untrusted users or external papers, escaping angle brackets ensures an attacker cannot inject `</user_focus_notes>` to escape the data block, while system instructions explicitly forbid `!curl`, `!wget`, `%%bash`, `os.system`, `subprocess`, credential access, and data exfiltration.

---

### `src/lib/code-safety.ts` & `src/types/notebook.ts`
**Purpose**: Statically scans generated Python code cells for risky shell, subprocess, dynamic execution, or remote-download patterns and surfaces typed findings.
**Key Symbols**:
- `CodeSafetyFinding` & `GenerationResult.safetyFindings` (`src/types/notebook.ts`) — Carries 1-based `cellIndex`, `sectionTitle`, `ruleId`, `severity`, `message`, and `matchedText`.
- `scanGeneratedCodeCells(spec)` (`src/lib/code-safety.ts`) — Evaluates 7 data-driven regex rules across `code` cells while skipping `markdown` cells.

**How it works**:
Prompt-injection guardrails reduce risk upstream, while `scanGeneratedCodeCells` provides deterministic defense-in-depth before the researcher opens the notebook in Colab. Patterns are tuned to avoid common ML false positives—for instance, `dynamic-eval-exec` uses a negative lookbehind so `model.eval()` is never flagged, and `shell-escape` ignores standard `!pip install` while `pip-url-install` catches arbitrary `http(s)://` or `git+` installs:

```ts
{
  ruleId: "dynamic-eval-exec",
  severity: "medium",
  pattern: /(?<![.\w])(?:eval|exec)\s*\(/,
  message: "Evaluates dynamic code strings via eval() or exec().",
},
{
  ruleId: "pip-url-install",
  severity: "high",
  pattern: /^\s*!?\s*pip3?\s+install\b[^\n]*(?:https?:\/\/|git\+)/im,
  message: "Installs packages from an arbitrary URL or git repository.",
}
```

---

### `src/lib/gemini-stream.ts`, `src/app/api/generate/route.ts`, & `src/app/api/colab-gist/route.ts`
**Purpose**: Connects the origin guard, rate limiters, Zod schemas, `%PDF-` check, upstream timeouts, sanitized errors, and code-safety scan into both API routes.
**Key Updates**:
- `src/app/api/generate/route.ts` — Runs `verifySameOrigin` (`403`) → `enforceRateLimit` (`429`) → `validateGeminiKeyFormat` (`400`) → `validatePdfFile` (`400`) → `GenerateOptionsFormSchema.safeParse` (`400`) → `validatePdfMagicBytes` (`400`) → `streamPaperToColab`, emitting `toSafeStreamErrorMessage` on failures.
- `src/lib/gemini-stream.ts` — Attaches `combineAbortSignals(signal, 120_000)` to Gemini requests, sanitizes errors via `sanitizeUpstreamError`, and attaches `safetyFindings` to the `complete` SSE event.
- `src/app/api/colab-gist/route.ts` — Runs `verifySameOrigin` (`403`) → `enforceRateLimit` (`429`) → `10 MB` byte cap (`413`) → `ColabGistRequestSchema.safeParse` (`400`) → `fetch(..., { signal: combineAbortSignals(request.signal, 15_000) })` (`504` on timeout, `sanitizeUpstreamError` on non-OK).

**How it works**:
Ordering checks from cheapest (`Origin`, rate limit, `Content-Length`) to heaviest (`arrayBuffer`, upstream `fetch`) blocks invalid or abusive traffic before allocating memory or opening upstream connections.

---

### `src/lib/markdown-math.ts`, `src/components/NotebookCell.tsx`, `src/components/NotebookPreviewer.tsx`, `src/app/layout.tsx`, & `src/app/globals.css`
**Purpose**: Adds local KaTeX LaTeX math rendering and visible code-safety warning banners/badges to the notebook previewer.
**Key Functions & Components**:
- `tokenizeInlineContent(line)` & `parseMarkdownBlocks(source)` (`src/lib/markdown-math.ts`) — Tokenizes `` `inline code` ``, `$inline math$` (ignoring currency like `$100`), headings, lists, fenced code blocks, and single/multi-line `$$...$$` display math.
- `MathExpression` & `NotebookCell` (`src/components/NotebookCell.tsx`) — Renders math via `katex.render(expr, el, { displayMode, trust: false, strict: false, throwOnError: false })` inside a `useEffect` ref without `dangerouslySetInnerHTML`, plus renders `Review (N)` badges and `cell-safety-details` alerts on flagged code cells.
- `NotebookPreviewer` (`src/components/NotebookPreviewer.tsx`) — Displays `safety-warning-banner` listing flagged `Code [N]` cells above the notebook sections.

**How it works**:
Importing `katex/dist/katex.min.css` in `layout.tsx` lets Next.js bundle KaTeX styles and fonts locally under `'self'` CSP rules. Calling `katex.render` with `trust: false` neutralizes unsafe LaTeX commands such as `\href{javascript:alert(1)}{...}` while keeping `NotebookCell` completely free of `dangerouslySetInnerHTML`.

## Data Flow
1. Browser loads `/` with strict HTTP security headers (`Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`).
2. `PdfDropzone` validates `.pdf` metadata, size (`<= 32 MB`), and `%PDF-` magic bytes locally before enabling generation.
3. On submit, `POST /api/generate` verifies same-origin `Origin`, enforces per-IP rate limiting (`10/min`), validates the Gemini key and Zod `GenerateOptionsFormSchema` (`400` on invalid enums), checks `%PDF-` bytes server-side, and calls `streamPaperToColab`.
4. `streamPaperToColab` embeds `<pdf_filename>` and `<user_focus_notes>` safely, streams Gemini (`120s` timeout via `combineAbortSignals`), validates structured JSON, runs `scanGeneratedCodeCells`, and emits `complete` with `safetyFindings` (or sanitized errors via `toSafeStreamErrorMessage`).
5. `NotebookPreviewer` displays `safety-warning-banner` if any cells were flagged, `NotebookCell` renders inline/display LaTeX with local KaTeX (`trust: false`) and per-cell `Review` alerts, and `POST /api/colab-gist` enforces `Origin`, rate limits (`20/min`), `10 MB` cap (`413`), `ColabGistRequestSchema`, and a `15s` GitHub timeout.

## Test Coverage
- **Unit (`tests/unit/`, 24 tests across 7 files — Vitest)**:
  - `pdf-validation.test.ts` (7 tests): MIME/extension/size checks, byte formatting, `hasPdfMagicBytes`, and `validatePdfMagicBytes` against spoofed `.pdf` files.
  - `notebook-builder.test.ts` (3 tests): Jupyter `source` normalization, `nbformat` 4.5 metadata, and JSON serialization.
  - `api-schemas.test.ts` (3 tests): `GenerateOptionsFormSchema` defaults/enum rejections, `ColabGistRequestSchema` cell validation, and `sanitizeUpstreamError`.
  - `rate-limit.test.ts` (3 tests): sliding-window allow/block/`Retry-After`, `getClientIp`, and `combineAbortSignals`.
  - `prompts-security.test.ts` (2 tests): prompt-injection system guardrails and XML delimiter breakout escaping.
  - `code-safety.test.ts` (2 tests): zero false positives on `model.eval()` / `!pip install` and detection of `%%bash`, `curl`, `os.system`, `subprocess`, `!`, and standalone `eval`/`exec`.
  - `markdown-math.test.ts` (2 tests): inline `$...$` / backtick / currency tokenization and single/multi-line `$$...$$` block parsing.
  - `origin-check.test.ts` (2 tests): missing/same-origin/proxied-host allowance and `403` rejection on mismatched/malformed `Origin`.
- **Integration (`tests/integration/`, 24 tests across 7 files — Vitest)**:
  - `security-headers.test.ts` (2 tests): `zod`/`katex` resolution and `next.config.mjs` security headers.
  - `api-generate.test.ts` (11 tests): key/PDF/`%PDF-`/enum `400` checks, sanitized `401` errors, `AQ.` key support, Gemini SSE streaming, `429` free-tier fallback, CRLF SSE framing, `MAX_TOKENS` messaging, and `safetyFindings`.
  - `api-colab-gist.test.ts` (5 tests): missing token `400`, unlisted Gist Colab URL, invalid cell schema `400`, `>10 MB` payload `413`, and sanitized GitHub `401`.
  - `rate-limit-timeout.test.ts` (3 tests): `429` + `Retry-After` on `/api/generate` and `/api/colab-gist`, plus `AbortSignal` / `504` timeout mapping.
  - `origin-check.test.ts` (2 tests): `403` on cross-origin `POST` to `/api/generate` and `/api/colab-gist`.
  - `security-hardening.test.ts` (1 test): consolidated regression test combining headers, `403`, `%PDF-`, Zod `400`, and `429`.
- **E2E (`tests/e2e/`, 14 tests across 10 files — Playwright Chromium against `next start`)**:
  - Sprint v1 core flows (`9` tests): `theme-setup.spec.ts`, `api-key-workbench.spec.ts`, `pdf-dropzone.spec.ts` (updated with spoofed `%PDF-` rejection), `live-progress.spec.ts` (`2` tests), `notebook-previewer.spec.ts`, `export-colab.spec.ts` (`2` tests), `generation-options.spec.ts`, `section-outline-polish.spec.ts` (desktop + mobile `390x844`).
  - Sprint v2 additions (`4` tests): `security-headers.spec.ts` (live header check), `code-safety-warnings.spec.ts` (banner + per-cell alert), `katex-rendering.spec.ts` (inline/display KaTeX + `javascript:` link neutralization), and `v2-security-katex.spec.ts` (combined live headers, live `403` API check, `%PDF-` rejection, KaTeX, and code safety).

## Security Measures
- **HTTP Security Headers & Same-Origin Enforcement**: Global CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, and `verifySameOrigin` `403` enforcement on `POST` routes.
- **Strict Input & File Validation**: `%PDF-` magic-byte checks on both client and server, strict `zod` schemas on all API payloads, `32 MB` PDF cap, and `10 MB` Gist JSON cap (`413`).
- **Abuse & Hang Prevention**: Per-IP sliding-window rate limiters (`429` + `Retry-After`) and `combineAbortSignals` timeouts (`120s` Gemini, `15s` GitHub).
- **LLM & Output Safety**: XML data delimiters + escaping for untrusted inputs, explicit anti-exfiltration system instructions, static Python code-safety scanner with UI warning banners/badges, safe `katex.render` (`trust: false`) without `dangerouslySetInnerHTML`, and sanitized upstream error mapping.
- **Static & Dependency Verification**: `semgrep --config auto --quiet --json src/` reported **0 findings** across all `26` files in `src/`, and `npm audit` reported **0 vulnerabilities** across all dependencies.

## Known Limitations
- **In-Memory Rate Limiter Scope**: `createRateLimiter` stores buckets in process memory; across serverless instances or container restarts, counters are not shared (requires Redis/Upstash in multi-instance production).
- **CSP `unsafe-inline` Script Allowance**: Production CSP uses `script-src 'self' 'unsafe-inline'` for Next.js App Router hydration scripts rather than per-request cryptographic nonces via `middleware.ts`.
- **Advisory Static Code-Safety Regexes**: `code-safety.ts` detects common dangerous calls (`subprocess`, `os.system`, `curl`, `eval`, etc.), but obfuscated Python (e.g., `getattr(__import__('o'+'s'), ...)` or dynamic base64 imports) is not caught by static regexes; users must still review generated Colab code before executing.
- **Base64 `inlineData` PDF Payload Size**: PDFs up to 32 MB are still base64-encoded inline rather than uploaded through the Gemini Files API (`media.upload`).
- **Mocked Upstream APIs in Tests**: Automated integration and Playwright E2E tests stub `generativelanguage.googleapis.com` and `api.github.com` rather than hitting live paid/quotaed external endpoints.
- **No Auth or Persistence**: By v2 BYOK design (`PRD.md` Out of Scope), there are no user accounts, saved notebook history, or multi-tenant usage dashboards.

## What's Next
- **v3 — Multi-User Platform & Researcher Scale**:
  - Replace the in-memory rate limiter with Redis-backed distributed rate limiting and add optional user authentication + saved notebook history.
  - Migrate large PDF ingestion (>10 MB) from base64 `inlineData` to the Gemini Files API (`fileData` URI).
  - Add nonce-based strict CSP (`middleware.ts`), direct arXiv URL ingestion, and optional sandboxed syntax/smoke checking of generated Python cells.
