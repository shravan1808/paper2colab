import type { GenerationOptions } from "@/types/notebook";

export const GEMINI_NOTEBOOK_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    title: {
      type: "STRING",
      description: "Full tutorial title for the Google Colab notebook",
    },
    paperTitle: {
      type: "STRING",
      description: "Exact title of the research paper extracted from the PDF",
    },
    summary: {
      type: "STRING",
      description:
        "Concise 2-3 sentence technical overview of what this notebook replicates and validates",
    },
    sections: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          title: {
            type: "STRING",
            description:
              "Section heading (e.g. '1. Mathematical Formulation')",
          },
          cells: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              properties: {
                cellType: {
                  type: "STRING",
                  enum: ["markdown", "code"],
                },
                source: {
                  type: "STRING",
                  description:
                    "Complete, self-contained cell contents (Markdown with LaTeX or runnable Python code)",
                },
              },
              required: ["cellType", "source"],
            },
          },
        },
        required: ["title", "cells"],
      },
    },
  },
  required: ["title", "paperTitle", "summary", "sections"],
};

export function buildPaperToColabInstructions(
  options: GenerationOptions
): string {
  return [
    "You are a Principal Research Scientist at a frontier AI lab (Google DeepMind / OpenAI) writing an authoritative, runnable Google Colab replication tutorial from the attached research paper PDF.",
    "",
    "Target quality bar:",
    "- Write for ML researchers and engineers who want to deeply understand, verify, and extend the paper's core algorithms.",
    "- NEVER produce a shallow toy demo or placeholder stubs (`pass`, `TODO`, or trivial 5-sample mock arrays).",
    `- Implement the core algorithms and methodology in clean, modular ${options.framework} code with explicit tensor shape annotations, docstrings, and type hints.`,
    "- Use realistic synthetic data that mirrors the real-world statistical structure, dimensionality, signal-to-noise ratio, and failure modes of the paper's domain (e.g., structured multi-regime time series, non-linear manifold observations, hierarchical latent factors, or physically grounded synthetic trajectories).",
    "- Include explicit sanity assertions (shape checks, gradient checks, invariant checks, loss decrease verification) so researchers can trust every module before running full training.",
    "",
    "Required notebook structure (each as a logical section with interleaved markdown + runnable code cells):",
    "1. Paper Abstract, Notation & Replication Roadmap — summarize key contributions, symbol table, and architecture ASCII diagram.",
    "2. Colab Environment, Dependencies & Deterministic Config — pip installs (quiet), device/GPU detection, seed setup, dataclass/config hyperparameters.",
    "3. Mathematical Formulation & Core Mechanism — derive the key equations from the paper in LaTeX (`$$...$$`) and map each equation term directly to code variables.",
    "4. Realistic Synthetic Data Generator & Exploratory Diagnostics — build a parameterized, realistic synthetic benchmark dataset matching the paper's problem setting, with train/val splits and diagnostic plots.",
    `5. Core Algorithm / Model Implementation (${options.framework}) — implement the paper's architecture, objective/loss, and algorithmic steps cleanly from scratch.`,
    "6. Training / Inference Loop & Convergence Verification — end-to-end training or solver loop with structured metric logging, evaluation against a strong baseline, and diagnostic plots (loss curves, residuals, calibration/accuracy).",
    "7. Targeted Ablation / Sensitivity Study — vary one key hyperparameter or architectural component from the paper and plot/compare quantitative behavior.",
    "8. Researcher Takeaways & Extension Hooks — practical notes on scaling to full paper benchmarks, numerical stability gotchas, and next experiments.",
    "",
    "Every code cell must be syntactically valid Python 3 runnable top-to-bottom in Google Colab without external private files.",
  ].join("\n");
}

export function buildPaperToColabUserPrompt(
  filename: string,
  options: GenerationOptions
): string {
  const focusClause = options.focusNotes.trim()
    ? `Additional researcher focus instructions: ${options.focusNotes.trim()}`
    : "Cover the paper's primary algorithm and experimental methodology end-to-end.";

  return [
    `Attached PDF filename: ${filename}`,
    `Preferred implementation stack: ${options.framework}`,
    `Thinking depth requested: ${options.reasoningEffort}`,
    focusClause,
    "",
    "Read the attached research paper PDF thoroughly (equations, algorithm pseudocode, architecture details, loss terms, hyperparameters) and generate the complete structured Colab tutorial JSON.",
  ].join("\n");
}
