import { z } from "zod";

export const MAX_COLAB_GIST_BODY_BYTES = 10 * 1024 * 1024; // 10 MB

export const GeminiModelSchema = z.enum([
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-3.5-flash-lite",
]);

export const ReasoningEffortSchema = z.enum(["medium", "high"]);

export const TargetFrameworkSchema = z.enum(["PyTorch", "JAX", "NumPy/SciPy"]);

export const GenerateOptionsFormSchema = z.object({
  model: GeminiModelSchema.default("gemini-3.8-flash"),
  reasoningEffort: ReasoningEffortSchema.default("high"),
  framework: TargetFrameworkSchema.default("PyTorch"),
  focusNotes: z
    .string()
    .max(1000, "Focus notes cannot exceed 1000 characters.")
    .default(""),
});

const JupyterMarkdownCellSchema = z.object({
  id: z.string().min(1),
  cell_type: z.literal("markdown"),
  metadata: z.record(z.string(), z.unknown()).default({}),
  source: z.array(z.string()),
});

const JupyterCodeCellSchema = z.object({
  id: z.string().min(1),
  cell_type: z.literal("code"),
  execution_count: z.number().int().nullable(),
  metadata: z.record(z.string(), z.unknown()).default({}),
  outputs: z.array(z.unknown()),
  source: z.array(z.string()),
});

export const JupyterNotebookSchema = z.object({
  nbformat: z.literal(4),
  nbformat_minor: z.number().int().min(0).max(10),
  metadata: z
    .object({
      colab: z.record(z.string(), z.unknown()).optional(),
      kernelspec: z.record(z.string(), z.unknown()).optional(),
      language_info: z.record(z.string(), z.unknown()).optional(),
    })
    .passthrough(),
  cells: z.array(z.union([JupyterMarkdownCellSchema, JupyterCodeCellSchema])),
});

export const ColabGistRequestSchema = z.object({
  githubToken: z
    .string()
    .trim()
    .min(10, "Please provide a valid GitHub token with gist scope.")
    .refine((val) => !/\s/.test(val), {
      message: "GitHub token cannot contain whitespace.",
    }),
  filename: z.string().max(200).optional(),
  description: z.string().max(200).optional(),
  notebook: JupyterNotebookSchema,
});

/**
 * Operational error whose message is already safe to expose to the browser.
 */
export class SafeOperationalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SafeOperationalError";
  }
}

/**
 * Maps upstream HTTP statuses to sanitized, user-safe messages without leaking raw upstream bodies.
 */
export function sanitizeUpstreamError(
  provider: "gemini" | "github",
  status: number
): string {
  if (provider === "gemini") {
    if (status === 400) {
      return "Gemini API rejected the request payload or parameters (400).";
    }
    if (status === 401 || status === 403) {
      return `Gemini API key was rejected or lacks permission for this model (${status}).`;
    }
    if (status === 404) {
      return "Requested Gemini model is unavailable for this project (404).";
    }
    if (status === 429) {
      return "Gemini rate limit or free-tier quota exceeded (429).";
    }
    if (status >= 500) {
      return `Gemini service is temporarily unavailable (${status}).`;
    }
    return `Gemini API request failed (${status}).`;
  }

  if (status === 401) {
    return "GitHub token was rejected (401). Please verify your personal access token.";
  }
  if (status === 403) {
    return "GitHub token lacks gist permission or hit rate limits (403).";
  }
  if (status === 422) {
    return "GitHub rejected the Gist payload (422).";
  }
  if (status >= 500) {
    return `GitHub Gist service is temporarily unavailable (${status}).`;
  }
  return `GitHub Gist request failed (${status}).`;
}

/**
 * Returns a sanitized error message suitable for SSE error events.
 */
export function toSafeStreamErrorMessage(err: unknown): string {
  if (err instanceof SafeOperationalError) {
    return err.message;
  }
  if (err instanceof Error && err.name === "TimeoutError") {
    return "Gemini request timed out. Try Medium thinking level or a smaller PDF.";
  }
  if (err instanceof SyntaxError) {
    return "Model returned malformed JSON while synthesizing the notebook. Please retry.";
  }
  return "Unexpected error during notebook generation.";
}
