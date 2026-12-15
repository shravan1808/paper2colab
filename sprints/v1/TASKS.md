# Sprint v1 — Tasks

## Status: Complete

- [x] Task 1: Initialize Next.js (App Router, TypeScript) project with Tailwind CSS and ARC Prize design tokens (P0)
  - Acceptance: `npm run dev` starts without errors; Tailwind renders `#0E0C0C` dark background, `#E3E1DF` text, `#FFD84D` primary accent, `#E53AA3` secondary accent, and sans/mono font variables
  - Files: package.json, tsconfig.json, tailwind.config.ts, src/app/layout.tsx, src/app/globals.css
  - Completed: 2026-12-15 — Initialized Next.js App Router + TypeScript + Tailwind CSS with ARC Prize theme tokens (`#0E0C0C`, `#E3E1DF`, `#FFD84D`, `#E53AA3`, sans/mono CSS vars), verified via `npm run build` and Playwright E2E (`1 passed`), and upgraded Next.js/Vitest via `npm audit fix --force` for 0 npm vulnerabilities.

- [x] Task 2: Create main researcher workbench layout and Gemini API key input bar (P0)
  - Acceptance: User can enter, mask/unmask, clear, and optionally remember (in `sessionStorage`) their Gemini API key (`AQ...`, `AIza...`, etc.) with clear format validation feedback
  - Files: src/app/page.tsx, src/components/HeaderBar.tsx, src/components/ApiKeyInput.tsx
  - Completed: 2026-12-15 — Updated workbench header and ApiKeyInput for Gemini API keys (shared format validation supporting modern AQ. and legacy AIza keys, sessionStorage persistence, show/hide, clear); verified via Playwright E2E.

- [x] Task 3: Build PDF upload dropzone with validation and paper metadata preview (P0)
  - Acceptance: Drag-and-drop or file picker accepts `.pdf` files (rejects non-PDF or oversized files with helpful error), displays file name/size, and allows replacing or clearing the PDF
  - Files: src/components/PdfDropzone.tsx, src/lib/pdf-validation.ts
  - Completed: 2026-12-15 — Implemented pdf-validation utilities and PdfDropzone component with drag-and-drop, file picker, metadata display, and replace/clear actions; verified via 5 unit tests and 3 Playwright E2E tests, npm audit clean.

- [x] Task 4: Implement nbformat v4.5 notebook builder and schema types (P0)
  - Acceptance: Given structured markdown and code cell definitions, builder outputs valid Jupyter/Colab `.ipynb` JSON (`nbformat: 4`, `nbformat_minor: 5`, Colab GPU metadata, normalized line arrays)
  - Files: src/types/notebook.ts, src/lib/notebook-builder.ts
  - Completed: 2026-12-15 — Created notebook TypeScript schemas and deterministic nbformat v4.5 Colab builder; verified with 8 passing unit tests and clean npm audit.

- [x] Task 5: Implement `POST /api/generate` SSE streaming endpoint using Gemini `streamGenerateContent` API (P0)
  - Acceptance: Endpoint reads uploaded PDF + user Gemini key, calls selected free-tier Gemini model (`gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.5-flash-lite`) with automatic `429` fallback, `inlineData` PDF, `thinkingConfig`, and `responseSchema`, streams live stage/thought SSE events, and returns assembled `.ipynb` JSON in final event
  - Files: src/app/api/generate/route.ts, src/lib/prompts/paper-to-colab.ts, src/lib/gemini-stream.ts
  - Completed: 2026-12-15 — Implemented Gemini streamGenerateContent?alt=sse integration with free-tier Flash/Flash-Lite default and automatic 429/404 fallback chain, verified via mocked integration tests.

- [x] Task 6: Build live generation progress feed UI for engaging wait experience (P0)
  - Acceptance: During generation, UI streams live stage indicators, Gemini thinking/synthesis commentary, elapsed time, and graceful error/cancel handling
  - Files: src/components/LiveProgressFeed.tsx, src/hooks/useNotebookGenerator.ts
  - Completed: 2026-12-15 — Updated useNotebookGenerator and LiveProgressFeed for Gemini thinking stream and model dispatch telemetry; verified via Playwright E2E.

- [x] Task 7: Build interactive Jupyter notebook cell previewer (P0)
  - Acceptance: After generation, UI displays notebook title, section summary, and ordered Markdown and Code cells with clean formatting, cell index badges, and per-cell copy buttons
  - Files: src/components/NotebookPreviewer.tsx, src/components/NotebookCell.tsx
  - Completed: 2026-12-15 — Implemented NotebookPreviewer and NotebookCell with safe Markdown/Code rendering, section grouping, cell index badges, and clipboard copy; verified via 6 Playwright E2E tests and 11 Vitest tests.

- [x] Task 8: Implement `.ipynb` download and "Open in Colab" integration (P1)
  - Acceptance: Clicking "Download .ipynb" downloads `[paper-slug].ipynb`; clicking "Open in Colab" either publishes via `POST /api/colab-gist` (when optional GitHub PAT is provided) to open `https://colab.research.google.com/gist/...` directly or downloads `.ipynb` and opens Google Colab upload flow with clear instructions
  - Files: src/app/api/colab-gist/route.ts, src/components/ExportActions.tsx
  - Completed: 2026-12-15 — Implemented POST /api/colab-gist and ExportActions with one-click .ipynb download, GitHub Gist -> Colab URL publishing, and fallback Colab upload workflow; verified via 2 integration tests (13 Vitest) and 8 Playwright E2E tests.

- [x] Task 9: Add researcher generation controls (Gemini model, thinking level, framework, focus notes) (P1)
  - Acceptance: User can select free-tier Gemini model (`gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.5-flash-lite`), thinking level (`medium`/`high`), target framework (`PyTorch`, `JAX`, `NumPy/SciPy`), and focus notes before generating, and these options are passed into `/api/generate`
  - Files: src/components/GenerationOptions.tsx, src/app/page.tsx, src/app/api/generate/route.ts
  - Completed: 2026-12-15 — Added Gemini Free-Tier Model selector (3.8 Flash default, 3.6 Flash, 3.5 Flash-Lite) alongside Thinking Level, stack selector, and focus notes wired to /api/generate; verified via Playwright E2E and Vitest.

- [x] Task 10: Polish ARC Prize research UI, empty/error states, and cell outline navigation (P2)
  - Acceptance: Responsive layout on desktop/mobile, sticky section outline jump links in the notebook previewer, and crisp loading/empty/error states with ARC Prize grid styling
  - Files: src/components/SectionOutline.tsx, src/components/NotebookPreviewer.tsx, src/app/globals.css
  - Completed: 2026-12-15 — Implemented sticky SectionOutline jump navigation, full-width previewer action bar, smooth scrolling/custom scrollbars, and responsive overflow fixes; verified via full Vitest (13 passed), npm run build, tsc --noEmit, and full Playwright E2E (10 passed across desktop and mobile).
