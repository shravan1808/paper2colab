# Sprint v1 — PRD: Paper2Colab (Research Paper to Colab Tutorial Generator)

## Overview
Build **Paper2Colab**, a dark-mode research web application styled after the ARC Prize (`arcprize.org/arc-agi`) aesthetic that takes an uploaded research paper PDF and a user-supplied OpenAI API key, uses `gpt-5.4` with streaming progress feedback to synthesize a deeply structured, researcher-grade Google Colab tutorial notebook (`.ipynb`) using realistic synthetic data, and lets the user preview, download, or open it in Google Colab.

## Goals
- User can open the web app, enter their OpenAI API key in the frontend, and upload a research paper PDF.
- Backend streams live progress updates and synthesis commentary to the UI while `gpt-5.4` analyzes the paper and generates the notebook so the user stays engaged during generation.
- Generated `.ipynb` notebook implements the paper's core algorithms, math/architecture explanations, and methodology using realistic synthetic data (not a toy example), structured for ML researchers at labs like OpenAI/DeepMind.
- User can inspect the generated notebook cell-by-cell in an interactive previewer, download the valid `.ipynb` file, and launch an **Open in Colab** workflow.
- UI follows the ARC Prize (`arcprize.org/arc-agi`) visual theme: `#0E0C0C` deep charcoal background, `#E3E1DF` primary text, `#FFD84D` primary accent, `#E53AA3` secondary accent, crisp grid borders, and technical sans-serif + monospace typography.

## User Stories
- As an ML researcher, I want to upload a research paper PDF and supply my own OpenAI API key, so that I can replicate the paper's core algorithm without setting up backend accounts.
- As a user waiting for `gpt-5.4` reasoning, I want to see live streaming progress text describing what stage and algorithm is being built, so that I remain engaged and confident the system is working.
- As a researcher, I want the generated notebook to implement the paper's methodology on realistic synthetic data with clear equations, modular PyTorch/Python code, training loops, and diagnostics, so that I can accelerate replication workflows.
- As a user, I want to preview the generated notebook cells in the browser, download the `.ipynb` file, and click **Open in Colab**, so that I can immediately execute the notebook on Colab GPUs.

## Technical Architecture

### Tech Stack
- **Frontend**: Next.js 14 (App Router, TypeScript) + Tailwind CSS
- **Typography & Theme**: ARC Prize-inspired dark palette (`#0E0C0C` bg, `#161313` surface, `#E3E1DF` text, `#FFD84D` yellow accent, `#E53AA3` magenta accent, `#2A2626` borders), `Inter` / system sans-serif + `JetBrains Mono` monospace
- **Backend / API**: Next.js Route Handlers (`POST /api/generate`, `POST /api/colab-gist`)
- **LLM Engine**: OpenAI Responses API (`gpt-5.4`) with native PDF `input_file` ingestion, high reasoning effort, structured JSON output, and Server-Sent Events (SSE) streaming
- **Notebook Assembly**: Deterministic `nbformat` v4.5 TypeScript builder (produces Colab-compatible `.ipynb` JSON with GPU accelerator metadata)
- **Colab Integration**: One-click `.ipynb` download + optional GitHub Gist publish (`POST /api/colab-gist` -> `https://colab.research.google.com/gist/...`) with fallback direct Colab upload launch

### Component Diagram

```text
┌──────────────────────────────────────────────────────────────────────┐
│                         Browser (Next.js UI)                         │
│                                                                      │
│  ┌──────────────────┐  ┌──────────────────┐  ┌────────────────────┐  │
│  │  ApiKeyHeader    │  │   PdfDropzone    │  │ GenerationOptions  │  │
│  │  (OpenAI Key +   │  │ (Drag/drop PDF,  │  │ (Reasoning effort, │  │
│  │   optional Gist  │  │  size/type check)│  │  framework, scope) │  │
│  │   PAT)           │  └────────┬─────────┘  └─────────┬──────────┘  │
│  └────────┬─────────┘           │                      │             │
│           └─────────────────────┼──────────────────────┘             │
│                                 ▼                                    │
│  ┌────────────────────────────────────────────────────────────────┐  │
│  │                 LiveProgressFeed (SSE Stream)                  │  │
│  │   Stage logs, reasoning status, section synthesis previews     │  │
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
│  /api/generate ──▶ OpenAI Responses API (gpt-5.4, stream + PDF)      │
│                         │                                            │
│                         ▼                                            │
│                   nbformat v4.5 Builder (.ipynb JSON + Colab meta)   │
│                                                                      │
│  /api/colab-gist ──▶ GitHub Gists API ──▶ colab.research.google.com  │
└──────────────────────────────────────────────────────────────────────┘
```

### Data Flow
1. User opens the web app and enters their OpenAI API key (held in browser state / optional `sessionStorage`, never persisted on the server).
2. User drags and drops a research paper PDF (and optionally selects framework/reasoning preferences).
3. Frontend submits `FormData` (PDF file, OpenAI key, options) to `POST /api/generate`.
4. `/api/generate` encodes the PDF as base64 `input_file` and opens a streaming request to OpenAI's Responses API using `gpt-5.4` with a researcher-grade tutorial prompt.
5. As OpenAI streams events, `/api/generate` emits SSE progress events (e.g., *"Ingesting paper PDF..."*, *"Extracting core algorithms & equations..."*, *"Designing realistic synthetic benchmark data..."*, *"Synthesizing modular implementation cells..."*) so the UI displays engaging live status text.
6. Upon completion, the server validates and assembles the structured response into a valid `nbformat` v4.5 `.ipynb` JSON document and emits the final `complete` SSE event containing the notebook JSON and metadata.
7. Frontend renders the interactive cell-by-cell preview and enables **Download `.ipynb`** and **Open in Colab** (via one-click GitHub Gist -> Colab URL when a GitHub PAT is supplied, or downloading `.ipynb` + opening Colab's upload workspace).

## Out of Scope (v2+)
- User authentication, accounts, and login/signup flows
- Database persistence, saved notebook history, or user workspaces
- Usage tracking, billing, quotas, and server-side rate limiting
- Multi-user deployment hardening, server-managed OpenAI key vault, and formal security/penetration testing (planned for v2/v3)
- arXiv URL scraping, multi-PDF batch comparison, and interactive cell execution inside the browser

## Dependencies
- Node.js 18+ and npm
- User-provided OpenAI API key with access to `gpt-5.4`
- Optional GitHub Personal Access Token (`gist` scope) for direct one-click Gist-backed **Open in Colab** links
