# Sprint v1 — PRD: Paper2Colab (Research Paper to Colab Tutorial Generator)

## Overview
Build **Paper2Colab**, a dark-mode research web application styled after the ARC Prize (`arcprize.org/arc-agi`) aesthetic that takes an uploaded research paper PDF and a user-supplied Google Gemini API key, uses free-tier-compatible Gemini reasoning models (`gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.5-flash-lite`) with automatic fallback and streaming thinking/progress feedback to synthesize a deeply structured, researcher-grade Google Colab tutorial notebook (`.ipynb`) using realistic synthetic data, and lets the user preview, download, or open it in Google Colab.

## Goals
- User can open the web app, enter their Gemini API key in the frontend, and upload a research paper PDF.
- Backend streams live progress updates and Gemini thinking commentary to the UI while Gemini analyzes the paper and generates the notebook so the user stays engaged during generation.
- Generated `.ipynb` notebook implements the paper's core algorithms, math/architecture explanations, and methodology using realistic synthetic data (not a toy example), structured for ML researchers at labs like Google DeepMind / OpenAI.
- User can inspect the generated notebook cell-by-cell in an interactive previewer, download the valid `.ipynb` file, and launch an **Open in Colab** workflow.
- UI follows the ARC Prize (`arcprize.org/arc-agi`) visual theme: `#0E0C0C` deep charcoal background, `#E3E1DF` primary text, `#FFD84D` primary accent, `#E53AA3` secondary accent, crisp grid borders, and technical sans-serif + monospace typography.

## User Stories
- As an ML researcher, I want to upload a research paper PDF and supply my own Gemini API key, so that I can replicate the paper's core algorithm without setting up backend accounts.
- As a user waiting for Gemini reasoning, I want to see live streaming progress text and thinking summaries describing what stage and algorithm is being built, so that I remain engaged and confident the system is working.
- As a researcher, I want the generated notebook to implement the paper's methodology on realistic synthetic data with clear equations, modular PyTorch/JAX/NumPy code, training loops, and diagnostics, so that I can accelerate replication workflows.
- As a user, I want to preview the generated notebook cells in the browser, download the `.ipynb` file, and click **Open in Colab**, so that I can immediately execute the notebook on Colab GPUs.

## Technical Architecture

### Tech Stack
- **Frontend**: Next.js (App Router, TypeScript) + Tailwind CSS
- **Typography & Theme**: ARC Prize-inspired dark palette (`#0E0C0C` bg, `#161313` surface, `#E3E1DF` text, `#FFD84D` yellow accent, `#E53AA3` magenta accent, `#2A2626` borders), `Inter` / system sans-serif + `JetBrains Mono` monospace
- **Backend / API**: Next.js Route Handlers (`POST /api/generate`, `POST /api/colab-gist`)
- **LLM Engine**: Google Gemini REST API (`streamGenerateContent?alt=sse`) defaulting to free-tier `gemini-3.8-flash` (with `gemini-3.6-flash` and `gemini-3.5-flash-lite` options + automatic `429` fallback) using native PDF `inlineData`, `thinkingConfig`, and structured JSON `responseSchema`
- **Notebook Assembly**: Deterministic `nbformat` v4.5 TypeScript builder (produces Colab-compatible `.ipynb` JSON with GPU accelerator metadata)
- **Colab Integration**: One-click `.ipynb` download + optional GitHub Gist publish (`POST /api/colab-gist` -> `https://colab.research.google.com/gist/...`) with fallback direct Colab upload launch

### Component Diagram

```text
┌──────────────────────────────────────────────────────────────────────┐
│                         Browser (Next.js UI)                         │
│                                                                      │
│  ┌──────────────────┐  ┌──────────────────┐  ┌────────────────────┐  │
│  │  ApiKeyHeader    │  │   PdfDropzone    │  │ GenerationOptions  │  │
│  │  (Gemini Key     │  │ (Drag/drop PDF,  │  │ (Gemini model,     │  │
│  │   AIza... input) │  │  size/type check)│  │  thinking, stack)  │  │
│  └────────┬─────────┘  └────────┬─────────┘  └─────────┬──────────┘  │
│           └─────────────────────┼──────────────────────┘             │
│                                 ▼                                    │
│  ┌────────────────────────────────────────────────────────────────┐  │
│  │                 LiveProgressFeed (SSE Stream)                  │  │
│  │   Stage logs, Gemini thinking stream, section previews         │  │
│  └──────────────────────────────┬─────────────────────────────────┘  │
│                                 ▼                                    │
│  ┌────────────────────────────────────────────────────────────────┐  │
│  │             NotebookPreviewer + ExportActions                  │  │
│  │   Markdown/Code cell renderer │ Download .ipynb │ Open Colab   │  │
│  └────────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────┬────────────────────────────────────┘
                                  │ POST /api/generate (multipart/SSE)
                                  │ POST /api/colab-gist (JSON)
                                  ▼
┌──────────────────────────────────────────────────────────────────────┐
│                      Next.js Route Handlers                          │
│                                                                      │
│  /api/generate ──▶ Gemini streamGenerateContent (PDF + thinking)     │
│                         │                                            │
│                         ▼                                            │
│                   nbformat v4.5 Builder (.ipynb JSON + Colab meta)   │
│                                                                      │
│  /api/colab-gist ──▶ GitHub Gists API ──▶ colab.research.google.com  │
└──────────────────────────────────────────────────────────────────────┘
```

### Data Flow
1. User opens the web app and enters their Gemini API key (`AIza...`, held in browser state / optional `sessionStorage`, never persisted on the server).
2. User drags and drops a research paper PDF and selects a Gemini model, thinking level, and target framework.
3. Frontend submits `FormData` (PDF file, Gemini key, options) to `POST /api/generate`.
4. `/api/generate` encodes the PDF as base64 `inlineData` (`application/pdf`) and opens a streaming request to Gemini's `streamGenerateContent?alt=sse` endpoint with `thinkingConfig.includeThoughts = true` and `responseSchema`.
5. As Gemini streams SSE chunks, `/api/generate` emits stage events and `thought` deltas so the UI displays engaging live reasoning text.
6. Upon completion, the server validates and assembles the structured response into a valid `nbformat` v4.5 `.ipynb` JSON document and emits the final `complete` SSE event containing the notebook JSON and metadata.
7. Frontend renders the interactive cell-by-cell preview and enables **Download `.ipynb`** and **Open in Colab** (via one-click GitHub Gist -> Colab URL when a GitHub PAT is supplied, or downloading `.ipynb` + opening Colab's upload workspace).

## Out of Scope (v2+)
- User authentication, accounts, and login/signup flows
- Database persistence, saved notebook history, or user workspaces
- Usage tracking, billing, quotas, and server-side rate limiting
- Multi-user deployment hardening, server-managed Gemini key vault, and formal security/penetration testing (planned for v2/v3)
- arXiv URL scraping, multi-PDF batch comparison, and interactive cell execution inside the browser

## Dependencies
- Node.js 18+ and npm
- User-provided Google Gemini API key (`AIza...`) with access to Gemini 3 reasoning models
- Optional GitHub Personal Access Token (`gist` scope) for direct one-click Gist-backed **Open in Colab** links
