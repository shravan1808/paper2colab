# Sprint v1 — Walkthrough: Paper2Colab

## Summary
Built **Paper2Colab**, a dark-mode research web application styled after the ARC Prize (`arcprize.org/arc-agi`) aesthetic that accepts an uploaded research paper PDF and a user-supplied Google Gemini API key, streams paper analysis and Gemini thinking commentary over Server-Sent Events (SSE), and synthesizes a researcher-grade, Colab-ready `.ipynb` replication tutorial (`nbformat` v4.5) using realistic synthetic data. Users can configure the Gemini free-tier model, thinking level, and target framework (`PyTorch`, `JAX`, `NumPy/SciPy`), preview generated Markdown/Code cells with sticky section outline navigation, download the `.ipynb` file, and launch **Open in Colab** (either directly via an unlisted GitHub Gist or via `.ipynb` download + Colab upload).

## Architecture Overview

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                        Browser (Next.js App Router UI)                       │
│                                                                              │
│  src/app/page.tsx                                                            │
│  ┌────────────────────┐  ┌────────────────────┐  ┌────────────────────────┐  │
│  │   ApiKeyInput      │  │    PdfDropzone     │  │   GenerationOptions    │  │
│  │ (AQ./AIza key +    │  │ (.pdf validation,  │  │ (gemini-3.8-flash /    │  │
│  │  sessionStorage)   │  │  32 MB cap, meta)  │  │  3.6-flash / 3.5-lite, │  │
│  └─────────┬──────────┘  └─────────┬──────────┘  │  thinking, stack)      │  │
│            └───────────────────────┼─────────────┴───────────┬────────────┘  │
│                                    ▼                         │               │
│                        useNotebookGenerator (Hook) ◀─────────┘               │
│                         │                   ▲                                │
│                         │ FormData POST     │ SSE stream (stage/delta/done)  │
│                         ▼                   │                                │
│  ┌──────────────────────────────────────────┴─────────────────────────────┐  │
│  │  LiveProgressFeed ──▶ NotebookPreviewer + SectionOutline + ExportActions│ │
│  │  (stage log, stream)  (NotebookCell, Copy, Download .ipynb, Open Colab) │ │
│  └──────────────────────────────────────────┬─────────────────────────────┘  │
└─────────────────────────────────────────────┼────────────────────────────────┘
                                              │
          POST /api/generate (multipart/SSE)  │  POST /api/colab-gist (JSON)
                                              ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│                       Next.js Route Handlers (Node.js)                       │
│                                                                              │
│  src/app/api/generate/route.ts                                               │
│    └─▶ src/lib/gemini-stream.ts                                              │
│          ├─ inlineData PDF + thinkingConfig + GEMINI_NOTEBOOK_RESPONSE_SCHEMA│
│          ├─ Free-tier 429/404 fallback chain (3.8-flash → 3.6 → 3.5-lite)    │
│          └─▶ src/lib/notebook-builder.ts ──▶ nbformat v4.5 (.ipynb JSON)     │
│                                                                              │
│  src/app/api/colab-gist/route.ts                                             │
│    └─▶ GitHub Gists API (unlisted Gist) ──▶ colab.research.google.com/gist/  │
└──────────────────────────────────────────────────────────────────────────────┘
```

## Files Created/Modified

### `package.json`, `tsconfig.json`, `tailwind.config.ts`, `next.config.mjs`, `postcss.config.mjs`
**Purpose**: Project build, TypeScript, Tailwind CSS, and Next.js App Router configuration with ARC Prize design tokens.
**Key Configuration**:
- `package.json` — Next.js `^16.5.1`, React `^18.3.1`, Tailwind CSS `^3.4.14`, TypeScript `^5.6.3`, Vitest `^5.1.2`, Playwright `^1.49.0`.
- `tailwind.config.ts` — Defines the `arc` palette (`bg: #0E0C0C`, `surface: #161313`, `surfaceElevated: #1E1A1A`, `border: #2A2626`, `text: #E3E1DF`, `muted: #9E9A96`, `yellow: #FFD84D`, `magenta: #E53AA3`, `pink: #FF5FAE`) and `sans`/`mono` CSS variable bindings.
- `vitest.config.mts` & `playwright.config.ts` — Test runner configurations for unit/integration tests and Chromium E2E tests.

**How it works**:
Next.js App Router compiles `src/app/` with TypeScript strict mode and the `@/*` path alias mapped to `./src/*`. Tailwind utility classes reference the `arc-*` palette so every component shares consistent contrast, borders, and monospace technical hierarchy without duplicating hex codes.

---

### `src/app/globals.css` & `src/app/layout.tsx`
**Purpose**: Global ARC Prize theme styling, font variable definitions, grid background texture, smooth scrolling, and root HTML layout.
**Key Symbols**:
- `RootLayout` — Wraps pages in `<html lang="en" className="dark">` with `bg-arc-bg text-arc-text`.
- `.arc-grid-bg` — 32px technical grid overlay matching the ARC Prize aesthetic.

**How it works**:
Instead of fetching external Google Fonts at build time (which fails in offline environments), `--font-sans` and `--font-mono` map to clean system and developer monospace stacks (`"JetBrains Mono", ui-monospace, ...`). `globals.css` enforces `overflow-x: hidden`, smooth anchor scrolling for section jump links, and dark custom scrollbars.

---

### `src/types/notebook.ts`
**Purpose**: Shared TypeScript contracts for notebook specifications, `nbformat` v4.5 Jupyter structures, Gemini model options, and SSE stream events.
**Key Types**:
- `GeneratedNotebookSpec`, `NotebookSectionSpec`, `NotebookCellSpec` — Structured intermediate schema returned by Gemini.
- `JupyterNotebook`, `JupyterCodeCell`, `JupyterMarkdownCell` — Strict Jupyter `nbformat` v4.5 schema with Colab GPU metadata.
- `GeminiModelId`, `GenerationOptions`, `GenerationStreamEvent` — Union types for `gemini-3.8-flash` | `gemini-3.6-flash` | `gemini-3.5-flash-lite`, thinking effort, framework, and typed SSE frames (`stage`, `delta`, `complete`, `error`).

**How it works**:
Separating `GeneratedNotebookSpec` from `JupyterNotebook` keeps the LLM output focused purely on tutorial content (`title`, `paperTitle`, `summary`, `sections[]`) while `notebook-builder.ts` guarantees deterministic Jupyter schema compliance.

---

### `src/lib/gemini-key.ts`
**Purpose**: Shared Gemini API key format validator used identically by both the browser UI and `POST /api/generate`.
**Key Functions**:
- `validateGeminiKeyFormat(key)` — Checks that the trimmed key is non-empty, contains no whitespace, and has at least `MIN_GEMINI_KEY_LENGTH` (`10`) characters.

**How it works**:
Google AI Studio transitioned from legacy `AIza...` keys to modern `AQ....` authentication keys. Rather than rejecting valid keys on a brittle prefix check, this single shared helper validates basic structural integrity and lets Google's `generativelanguage.googleapis.com` endpoint perform authoritative credential verification.

---

### `src/lib/pdf-validation.ts`
**Purpose**: Client- and server-shared PDF validation, byte-size formatting, and filename slugification utilities.
**Key Functions**:
- `validatePdfFile(file)` — Rejects non-`.pdf` files, 0-byte files, and files exceeding `MAX_PDF_SIZE_BYTES` (`32 MB`).
- `formatFileSize(bytes)` — Formats raw byte counts as `B`, `KB`, or `MB`.
- `slugifyPaperFilename(filename)` — Converts an uploaded PDF filename into a lowercase URL/download-safe slug.

**How it works**:
Using the same validation helper inside `PdfDropzone.tsx` and `POST /api/generate` prevents invalid or empty uploads before base64 encoding, while `slugifyPaperFilename` ensures downloaded `.ipynb` filenames are clean across operating systems.

---

### `src/lib/notebook-builder.ts`
**Purpose**: Deterministically converts a `GeneratedNotebookSpec` into a valid, Colab-compatible `nbformat` v4.5 `.ipynb` JSON document.
**Key Functions**:
- `normalizeCellSource(source)` — Normalizes `\r\n` to `\n` and splits into a Jupyter line array where every line except the last ends with `\n`.
- `buildColabNotebook(spec)` — Generates sequential cell IDs (`cell-001`, ...), attaches `execution_count: null` and `outputs: []` to code cells, and embeds `metadata.colab.accelerator = "GPU"`.
- `serializeNotebook(notebook)` — Pretty-prints the notebook JSON (`JSON.stringify(notebook, null, 2)`).

**How it works**:
Asking an LLM to emit raw `.ipynb` JSON directly often produces missing `outputs`, invalid `execution_count`, or malformed `source` line arrays. By generating cells through a small structured schema and assembling the Jupyter envelope deterministically in TypeScript:

```ts
if (cell.cellType === "markdown") {
  cells.push({ id, cell_type: "markdown", metadata: {}, source });
} else {
  cells.push({
    id,
    cell_type: "code",
    execution_count: null,
    metadata: {},
    outputs: [],
    source,
  });
}
```

Google Colab and Jupyter open every generated file without schema warnings.

---

### `src/lib/prompts/paper-to-colab.ts`
**Purpose**: Defines the researcher-grade system instructions, user prompt builder, and Gemini `responseSchema` for paper-to-notebook synthesis.
**Key Exports**:
- `GEMINI_NOTEBOOK_RESPONSE_SCHEMA` — OpenAPI-style Gemini schema (`OBJECT`, `ARRAY`, `STRING`) enforcing `title`, `paperTitle`, `summary`, and `sections[].cells[]`.
- `buildPaperToColabInstructions(options)` — Instructs the model to act as a frontier-lab research scientist, derive LaTeX equations, build realistic non-toy synthetic benchmarks, include tensor shape/gradient sanity assertions, and run an ablation study.
- `buildPaperToColabUserPrompt(filename, options)` — Passes the PDF filename, target stack (`PyTorch` / `JAX` / `NumPy/SciPy`), thinking depth, and optional focus notes.

**How it works**:
Enforcing `responseMimeType: "application/json"` with `GEMINI_NOTEBOOK_RESPONSE_SCHEMA` guarantees the model returns valid structured sections instead of conversational prose wrapped around code blocks, while the 8-part required structure ensures every notebook covers derivations, realistic synthetic data, core implementation, convergence plots, and ablations.

---

### `src/lib/gemini-stream.ts`
**Purpose**: Calls Google Gemini's `streamGenerateContent?alt=sse` endpoint with native PDF `inlineData`, handles free-tier fallback, parses streamed SSE chunks, and emits `GenerationStreamEvent`s.
**Key Functions**:
- `parseNotebookSpec(rawText)` — Validates that the parsed JSON contains non-empty sections and valid `markdown`/`code` cells.
- `streamPaperToColab(params)` — Dispatches the base64 PDF to Gemini, manages the free-tier fallback chain, normalizes `\r\n` SSE frames, forwards `thought: true` parts as `delta` events, and assembles the final `.ipynb`.

**How it works**:
Free-tier Gemini keys frequently hit `429` quota limits or `404` availability errors on specific model variants, and Gemini's API gateway emits `\r\n\r\n` CRLF-delimited SSE blocks. `streamPaperToColab` iterates through a free-tier fallback chain (`gemini-3.8-flash` → `gemini-3.6-flash` → `gemini-3.5-flash-lite` → `gemini-2.5-flash-lite`), disables `thinkingConfig` for `flash-lite` or when a model rejects thinking parameters, requests `maxOutputTokens: 65536` so thinking tokens do not truncate large notebooks, and normalizes `\r\n` across chunk boundaries:

```ts
while (true) {
  const { value, done } = await reader.read();
  if (done) break;
  sseBuffer = (sseBuffer + decoder.decode(value, { stream: true })).replace(
    /\r\n/g,
    "\n"
  );
  // split on "\n\n" and inspect candidates[0].content.parts
}
```

If `candidates[0].finishReason === "MAX_TOKENS"`, it surfaces an actionable message recommending `Medium` thinking or narrower focus notes rather than a raw JSON parse failure.

---

### `src/app/api/generate/route.ts`
**Purpose**: Next.js `POST /api/generate` Node.js Route Handler that validates `multipart/form-data` inputs and streams SSE events to the browser.
**Key Symbols**:
- `POST(request)` — Validates the Gemini key (`validateGeminiKeyFormat`), PDF file (`validatePdfFile`), model ID, thinking level, framework, and focus notes (capped at 1000 chars), then streams `streamPaperToColab` output over `text/event-stream`.

**How it works**:
The API key is read per request from `FormData`, passed in the `x-goog-api-key` header to Google's API, and never persisted or logged. All runtime errors inside the stream are caught and emitted as `{ type: "error", message }` SSE events before closing the `ReadableStream`.

---

### `src/app/api/colab-gist/route.ts`
**Purpose**: Next.js `POST /api/colab-gist` Route Handler that publishes a generated `.ipynb` to an unlisted GitHub Gist and returns a direct Google Colab URL.
**Key Symbols**:
- `sanitizeNotebookFilename(raw)` — Strips path separators and unsafe characters before appending `.ipynb`.
- `POST(request)` — Validates the optional GitHub PAT and `nbformat === 4` payload, calls `POST https://api.github.com/gists` (`public: false`), and builds `https://colab.research.google.com/gist/{owner}/{gistId}/{filename}`.

**How it works**:
Google Colab cannot open a local browser blob via URL alone without hosting. When a user supplies an optional GitHub PAT (`gist` scope), this endpoint creates an unlisted Gist with the serialized notebook and encodes owner, Gist ID, and sanitized filename into a 1-click Colab launch URL.

---

### `src/hooks/useNotebookGenerator.ts`
**Purpose**: React hook managing SSE request lifecycle, elapsed timer ticks, stage logs, live thinking stream text, cancellation, and result state.
**Key Exports**:
- `useNotebookGenerator()` — Exposes `{ status, stages, liveCommentary, elapsedMs, error, result, generate, cancel, reset }`.

**How it works**:
Submits `FormData` to `/api/generate` with an `AbortController` so users can cancel mid-flight. A 200ms interval drives the live elapsed timer while generating, and incoming SSE frames are normalized (`\r\n` → `\n`) and flushed at stream end so the final `complete` event is never dropped.

---

### `src/app/page.tsx` & `src/components/HeaderBar.tsx`
**Purpose**: Main two-column researcher workbench layout and ARC Prize-styled header bar.
**Key Components**:
- `HeaderBar` — Displays the `ARC-INSPIRED RESEARCH WORKBENCH` (`#FFD84D`), `GEMINI REASONING ENGINE` (`#E53AA3`), `Paper2Colab` title, and CLI command badge.
- `HomePage` — Coordinates `ApiKeyInput`, `PdfDropzone`, `GenerationOptions`, the `Generate Colab Tutorial (.ipynb)` button, `LiveProgressFeed`, and `NotebookPreviewer` + `ExportActions`.

**How it works**:
Left column (`lg:col-span-5`) collects credentials, PDF input, and synthesis controls; right column (`lg:col-span-7`) streams live thinking telemetry and transitions into the interactive notebook preview once generation completes. Both columns use `min-w-0` so wide code blocks scroll inside `<pre>` containers instead of breaking mobile layouts.

---

### `src/components/ApiKeyInput.tsx`
**Purpose**: Secure-feeling Gemini API key input supporting masking, clearing, format validation, and optional `sessionStorage` persistence.
**Key Component**:
- `ApiKeyInput` — Uses `validateGeminiKeyFormat` and optionally stores the key in `window.sessionStorage` (`paper2colab_gemini_key`) when `Remember in session` is checked.

**How it works**:
Defaults to `type="password"` with `autoComplete="off"`, lets the user toggle visibility or clear storage with one click, and displays live validation feedback in `#FFD84D` (valid) or `#FF5FAE` (invalid).

---

### `src/components/PdfDropzone.tsx`
**Purpose**: Drag-and-drop and file-picker PDF upload zone with validation and file metadata display.
**Key Component**:
- `PdfDropzone` — Accepts `.pdf` drops/selections, validates via `validatePdfFile`, shows file name and formatted size, and provides `Replace` and `Clear` controls.

**How it works**:
Rejects non-PDF or oversized files immediately on drop/selection with an accessible `role="alert"` banner and clears the underlying `<input type="file">` value on reset so re-uploading the same file triggers `onChange` cleanly.

---

### `src/components/GenerationOptions.tsx`
**Purpose**: Controls for selecting the free-tier Gemini model, thinking depth, target ML framework, and optional researcher focus notes.
**Key Component**:
- `GenerationOptions` — Renders selectors for `gemini-3.8-flash` (Recommended), `gemini-3.6-flash`, and `gemini-3.5-flash-lite`; `High`/`Medium` thinking level; `PyTorch`/`JAX`/`NumPy/SciPy`; and a focus-notes textarea.

**How it works**:
Updates lifted `GenerationOptions` state in `HomePage`, disabling all controls while `status === "generating"` so mid-stream edits cannot desync parameters from the active request.

---

### `src/components/LiveProgressFeed.tsx`
**Purpose**: Engaging wait-experience panel showing live stage timestamps, Gemini's streamed thinking commentary, elapsed time, cancel button, and error banners.
**Key Component**:
- `LiveProgressFeed` — Renders numbered `[01]`, `[02]` stage rows, a `Gemini Live Thinking Stream` box, and rotating contextual hints before the first thinking delta arrives.

**How it works**:
Keeps researchers informed during multi-second PDF reasoning by pairing deterministic server stage timestamps with Gemini's native `thought` stream and an explicit `Cancel` trigger.

---

### `src/components/NotebookPreviewer.tsx`, `src/components/NotebookCell.tsx`, & `src/components/SectionOutline.tsx`
**Purpose**: Interactive cell-by-cell notebook viewer with sticky section jump links, safe Markdown/Code rendering, and per-cell clipboard copy.
**Key Components**:
- `NotebookPreviewer` — Renders notebook title, paper title, summary, cell counts, `ExportActions`, sticky `SectionOutline`, and ordered section blocks.
- `SectionOutline` — Sticky navigation bar of `#nb-section-{idx}` jump links.
- `NotebookCell` — Renders `Code [N]` blocks in monospace `<pre>` and `Markdown [N]` blocks via safe line-by-line React elements (`h2`/`h3`/`h4`, bullet lists, fenced code blocks, paragraphs) plus a `Copy` button.

**How it works**:
Markdown cells are parsed into pure React elements (`renderMarkdownBlocks`) without `dangerouslySetInnerHTML`, eliminating XSS risk from model-generated markdown while keeping headings, bullets, and inline code fences crisp.

---

### `src/components/ExportActions.tsx`
**Purpose**: Provides one-click `.ipynb` download and dual-mode **Open in Colab** export (direct Gist link or fallback upload flow).
**Key Functions & Component**:
- `triggerNotebookDownload(result)` — Serializes `result.notebook` into an `application/x-ipynb+json` Blob and triggers browser download.
- `ExportActions` — Offers `Download .ipynb`, `Open in Colab`, and an optional `Gist PAT (Optional)` toggle.

**How it works**:
If the user provides an optional GitHub PAT, `Open in Colab` calls `POST /api/colab-gist`, displays a direct `colab.research.google.com/gist/...` link, and opens it in a new tab with `noopener,noreferrer`. Without a PAT, it downloads `[paper-slug].ipynb`, opens `https://colab.research.google.com/#create=true`, and shows a 1-step `File → Upload notebook` notice.

## Data Flow
1. User enters their Gemini API key (`AQ...` or `AIza...`) in `ApiKeyInput` (validated via `validateGeminiKeyFormat`) and drops a `.pdf` paper into `PdfDropzone` (validated via `validatePdfFile`).
2. User chooses a Gemini model (`gemini-3.8-flash` default), thinking level (`high`/`medium`), framework (`PyTorch`/`JAX`/`NumPy/SciPy`), and optional focus notes in `GenerationOptions`, then clicks **Generate Colab Tutorial (.ipynb)**.
3. `useNotebookGenerator` sends `FormData` via `POST /api/generate` (`src/app/api/generate/route.ts`).
4. `streamPaperToColab` (`src/lib/gemini-stream.ts`) base64-encodes the PDF as `inlineData` and streams `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:streamGenerateContent?alt=sse` with `x-goog-api-key`, `thinkingConfig`, `maxOutputTokens: 65536`, and `GEMINI_NOTEBOOK_RESPONSE_SCHEMA` (falling back across free-tier Flash/Flash-Lite models on `429`/`404`).
5. Gemini SSE chunks (`\r\n` normalized) are parsed into `stage` updates and `delta` (`thought: true`) strings, which `LiveProgressFeed` renders in real time alongside the elapsed timer.
6. When streaming completes, `parseNotebookSpec` validates the structured JSON and `buildColabNotebook` produces the `nbformat` v4.5 `.ipynb` object, emitted in the `complete` SSE event.
7. `NotebookPreviewer` + `SectionOutline` + `NotebookCell` render the cells, and `ExportActions` lets the user download `[paper-slug].ipynb` or launch **Open in Colab** (directly via `/api/colab-gist` or via Colab upload).

## Test Coverage
- **Unit (`tests/unit/`, 8 tests — Vitest)**:
  - `pdf-validation.test.ts` (5 tests): valid PDF acceptance, non-PDF rejection, empty file rejection, >32 MB rejection, and byte size formatting (`B`/`KB`/`MB`).
  - `notebook-builder.test.ts` (3 tests): Jupyter `source` line-array normalization (`\r\n` and trailing `\n`), `nbformat` 4.5 + Colab GPU metadata assembly, and JSON serialization.
- **Integration (`tests/integration/`, 9 tests — Vitest with mocked `fetch`)**:
  - `api-generate.test.ts` (7 tests): invalid/malformed Gemini key `400`, non-PDF `400`, modern `AQ.` key acceptance, `streamGenerateContent?alt=sse` thought + JSON streaming, automatic `429` free-tier fallback to `gemini-3.6-flash`, CRLF (`\r\n\r\n`) SSE frame parsing + `maxOutputTokens: 65536` assertion, and `MAX_TOKENS` error messaging.
  - `api-colab-gist.test.ts` (2 tests): missing GitHub token `400` and unlisted Gist creation returning `https://colab.research.google.com/gist/...`.
- **E2E (`tests/e2e/`, 10 tests — Playwright Chromium against `next start`, with `/api/generate` and `/api/colab-gist` mocked)**:
  - `theme-setup.spec.ts` (1 test): verifies `#0E0C0C` background, `#E3E1DF` text, `#FFD84D` primary accent, `#E53AA3` secondary accent, and sans/mono fonts.
  - `api-key-workbench.spec.ts` (1 test): verifies `AQ.` key acceptance, short/invalid feedback, password mask/unmask, `sessionStorage` reload persistence, and clear button.
  - `pdf-dropzone.spec.ts` (1 test): verifies invalid file rejection, valid PDF metadata preview, and clear flow.
  - `live-progress.spec.ts` (2 tests): verifies streamed stage logs, thinking commentary, completion state, and API error display.
  - `notebook-previewer.spec.ts` (1 test): verifies notebook title, section headings, cell count, and per-cell clipboard copy.
  - `export-colab.spec.ts` (2 tests): verifies `.ipynb` browser download, fallback Colab popup + instructions, and Gist-backed direct Colab link.
  - `generation-options.spec.ts` (1 test): verifies selecting `gemini-3.5-flash-lite`, `medium` thinking, `JAX`, and focus notes in the submitted `FormData`.
  - `section-outline-polish.spec.ts` (1 test): verifies sticky `SectionOutline` jump links and zero horizontal overflow on mobile (`390x844`).

## Security Measures
- **No Server-Side Credential Storage**: User Gemini API keys and optional GitHub PATs are sent per-request (`x-goog-api-key` / `Authorization: Bearer`) and never written to disk, databases, or logs; browser persistence is strictly opt-in via `sessionStorage`.
- **No Raw HTML Injection**: `NotebookCell.tsx` renders Markdown cells using pure React elements (`renderMarkdownBlocks`) with zero `dangerouslySetInnerHTML` or `innerHTML` usage.
- **Filename & Input Bounds**: `colab-gist/route.ts` strips path separators and unsafe characters from Gist filenames (`sanitizeNotebookFilename`); `generate/route.ts` enforces the 32 MB PDF cap and slices `focusNotes` to 1000 characters; external Colab links open with `rel="noopener noreferrer"`.
- **Clean Dependency Audit**: Upgraded Next.js (`^16.5.1`) and Vitest (`^5.1.2`) during Task 1 via `npm audit fix --force`, achieving `0` reported npm vulnerabilities.

## Known Limitations
- **Mocked LLM & GitHub Calls in Automated Tests**: All integration and Playwright E2E tests mock `generativelanguage.googleapis.com` and `api.github.com` (`fetch` stubs / `page.route`), because live Gemini API execution requires a real user API key with active quota and internet access.
- **No End-to-End Python Execution Sandbox**: The app generates and previews `.ipynb` files statically; it does not run Python/PyTorch/JAX code inside the browser to verify runtime execution prior to opening in Google Colab.
- **Basic Markdown & LaTeX Rendering in Previewer**: `NotebookCell.tsx` renders headings, bullet lists, paragraphs, and fenced code blocks cleanly, but displays inline/display LaTeX equations (`$...$`, `$$...$$`) as plain text rather than rendering KaTeX math in the previewer (equations render normally once opened in Google Colab).
- **Large PDF Inline Payload Ceiling**: PDFs up to 32 MB are base64-encoded inline via `inlineData` rather than uploaded through the Gemini Files API (`media.upload`), which increases request payload size by ~33% for very large papers.
- **React 18 Deprecation Warning on Next.js 16**: `next build` emits a deprecation warning recommending an upgrade from React `18.3.1` to React 19 before Next.js 17.
- **Semgrep Unavailable Natively on Windows**: Static pattern scans and `tsc --noEmit` passed, while `semgrep` CLI could not run natively in this Windows environment.
- **Single-User / No Rate Limiting or Auth**: By v1 design (`PRD.md` Out of Scope), there is no user authentication, saved notebook history, or server-side abuse/rate-limit protection.

## What's Next
- **v2 — Security, Auth & Production Hardening**:
  - Add user authentication and per-user usage tracking/rate limiting on `/api/generate` and `/api/colab-gist`.
  - Add Zod request/response validation schemas, strict CSP & CORS headers, and run `semgrep` in Linux/WSL CI.
  - Migrate large PDF uploads (>10–20 MB) to the Gemini Files API (`fileData` URI) instead of base64 `inlineData`.
  - Upgrade React `18.3.1` to React 19 to align cleanly with Next.js 16+.
- **v3 — Researcher Experience & Execution Quality**:
  - Add KaTeX math rendering and syntax highlighting in `NotebookCell.tsx`.
  - Support direct arXiv URL ingestion alongside local PDF uploads.
  - Save generated notebook history and add optional Colab/sandbox smoke validation of generated code cells.
