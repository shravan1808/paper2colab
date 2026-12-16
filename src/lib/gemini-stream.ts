import { scanGeneratedCodeCells } from "@/lib/code-safety";
import { buildColabNotebook } from "@/lib/notebook-builder";
import { slugifyPaperFilename } from "@/lib/pdf-validation";
import {
  buildPaperToColabInstructions,
  buildPaperToColabUserPrompt,
  GEMINI_NOTEBOOK_RESPONSE_SCHEMA,
} from "@/lib/prompts/paper-to-colab";
import { combineAbortSignals } from "@/lib/rate-limit";
import {
  SafeOperationalError,
  sanitizeUpstreamError,
} from "@/lib/validation/api-schemas";
import type {
  GeneratedNotebookSpec,
  GenerationOptions,
  GenerationStreamEvent,
} from "@/types/notebook";

const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const GEMINI_FETCH_TIMEOUT_MS = 120_000;

const FREE_TIER_FALLBACK_CHAIN = [
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-3.5-flash-lite",
  "gemini-2.5-flash-lite",
] as const;

/**
 * Validates and parses the structured JSON returned by Gemini into a GeneratedNotebookSpec.
 */
export function parseNotebookSpec(rawText: string): GeneratedNotebookSpec {
  const parsed = JSON.parse(rawText) as Partial<GeneratedNotebookSpec>;
  if (
    !parsed ||
    typeof parsed.title !== "string" ||
    typeof parsed.paperTitle !== "string" ||
    typeof parsed.summary !== "string" ||
    !Array.isArray(parsed.sections) ||
    parsed.sections.length === 0
  ) {
    throw new SafeOperationalError(
      "Model returned an incomplete notebook specification."
    );
  }

  for (const section of parsed.sections) {
    if (!section.title || !Array.isArray(section.cells)) {
      throw new SafeOperationalError(
        "Notebook section is missing title or cells."
      );
    }
    for (const cell of section.cells) {
      if (
        (cell.cellType !== "markdown" && cell.cellType !== "code") ||
        typeof cell.source !== "string"
      ) {
        throw new SafeOperationalError(
          "Notebook cell has invalid cellType or source."
        );
      }
    }
  }

  return parsed as GeneratedNotebookSpec;
}

function buildGeminiRequestBody(
  filename: string,
  base64Pdf: string,
  options: GenerationOptions,
  includeThinkingConfig: boolean
) {
  const generationConfig: Record<string, unknown> = {
    responseMimeType: "application/json",
    responseSchema: GEMINI_NOTEBOOK_RESPONSE_SCHEMA,
    temperature: 0.2,
    maxOutputTokens: 65536,
  };

  if (includeThinkingConfig) {
    generationConfig.thinkingConfig = {
      includeThoughts: true,
      thinkingLevel: options.reasoningEffort === "medium" ? "MEDIUM" : "HIGH",
    };
  }

  return {
    systemInstruction: {
      parts: [{ text: buildPaperToColabInstructions(options) }],
    },
    contents: [
      {
        role: "user",
        parts: [
          {
            inlineData: {
              mimeType: "application/pdf",
              data: base64Pdf,
            },
          },
          {
            text: buildPaperToColabUserPrompt(filename, options),
          },
        ],
      },
    ],
    generationConfig,
  };
}

export interface StreamPaperParams {
  apiKey: string;
  pdfBuffer: ArrayBuffer;
  filename: string;
  options: GenerationOptions;
  signal?: AbortSignal;
  emit: (event: GenerationStreamEvent) => void;
}

interface GeminiStreamPart {
  thought?: boolean;
  text?: string;
}

interface GeminiStreamChunk {
  candidates?: Array<{
    content?: {
      parts?: GeminiStreamPart[];
    };
    finishReason?: string;
  }>;
  error?: {
    message?: string;
  };
}

/**
 * Streams a research paper PDF through Google Gemini's streamGenerateContent SSE API
 * with automatic free-tier fallback on 429/404, emitting live stage updates,
 * thinking deltas, and the final assembled .ipynb notebook.
 */
export async function streamPaperToColab({
  apiKey,
  pdfBuffer,
  filename,
  options,
  signal,
  emit,
}: StreamPaperParams): Promise<void> {
  const startedAt = Date.now();
  const elapsed = () => Date.now() - startedAt;

  emit({
    type: "stage",
    stage: "ingest",
    message: `Encoding ${filename} and dispatching to Gemini (${options.model}, ${options.reasoningEffort} thinking)...`,
    elapsedMs: elapsed(),
  });

  const base64Pdf = Buffer.from(pdfBuffer).toString("base64");
  const candidateModels = [
    options.model,
    ...FREE_TIER_FALLBACK_CHAIN.filter((m) => m !== options.model),
  ];

  let response: Response | null = null;
  let activeModel: string = options.model;
  let lastErrorMessage = "";

  for (let i = 0; i < candidateModels.length; i += 1) {
    const model = candidateModels[i];
    const supportsThinking = !model.includes("flash-lite");
    const endpoint = `${GEMINI_API_BASE}/${encodeURIComponent(
      model
    )}:streamGenerateContent?alt=sse`;

    const upstreamSignal = combineAbortSignals(signal, GEMINI_FETCH_TIMEOUT_MS);

    let res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey.trim(),
      },
      body: JSON.stringify(
        buildGeminiRequestBody(filename, base64Pdf, options, supportsThinking)
      ),
      signal: upstreamSignal,
    });

    if (res.status === 400 && supportsThinking) {
      const checkText = await res.text().catch(() => "");
      if (checkText.toLowerCase().includes("thinking")) {
        res = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey.trim(),
          },
          body: JSON.stringify(
            buildGeminiRequestBody(filename, base64Pdf, options, false)
          ),
          signal: combineAbortSignals(signal, GEMINI_FETCH_TIMEOUT_MS),
        });
      } else {
        throw new SafeOperationalError(
          sanitizeUpstreamError("gemini", res.status)
        );
      }
    }

    if (res.ok && res.body) {
      response = res;
      activeModel = model;
      break;
    }

    await res.text().catch(() => "");
    lastErrorMessage = sanitizeUpstreamError("gemini", res.status);

    const isQuotaOrMissingModel = res.status === 429 || res.status === 404;
    if (!isQuotaOrMissingModel) {
      throw new SafeOperationalError(lastErrorMessage);
    }

    const nextModel = candidateModels[i + 1];
    if (nextModel) {
      emit({
        type: "stage",
        stage: "fallback",
        message: `${model} hit quota/availability limit (${res.status}); falling back to free-tier model ${nextModel}...`,
        elapsedMs: elapsed(),
      });
    }
  }

  if (!response || !response.body) {
    throw new SafeOperationalError(
      `${lastErrorMessage} All free-tier Gemini Flash/Flash-Lite fallback models exhausted quota. Check your project limits at https://aistudio.google.com/rate-limit or wait for quota reset.`
    );
  }

  emit({
    type: "stage",
    stage: "reasoning",
    message: `Reading paper equations and algorithm pseudocode with ${activeModel}...`,
    elapsedMs: elapsed(),
  });

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let sseBuffer = "";
  let accumulatedOutput = "";
  let announcedSynthesis = false;
  let lastFinishReason = "";

  const processEventBlock = (block: string) => {
    const dataLines = block
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trim());

    if (dataLines.length === 0) return;
    const rawData = dataLines.join("\n");
    if (rawData === "[DONE]") return;

    let chunk: GeminiStreamChunk;
    try {
      chunk = JSON.parse(rawData) as GeminiStreamChunk;
    } catch {
      return;
    }

    if (chunk.error?.message) {
      throw new SafeOperationalError(
        "Gemini stream interrupted by an upstream error."
      );
    }

    const candidate = chunk.candidates?.[0];
    if (candidate?.finishReason) {
      lastFinishReason = candidate.finishReason;
    }

    const parts = candidate?.content?.parts ?? [];
    for (const part of parts) {
      if (typeof part.text !== "string" || !part.text) continue;

      if (part.thought) {
        emit({ type: "delta", text: part.text });
      } else {
        if (!announcedSynthesis) {
          announcedSynthesis = true;
          emit({
            type: "stage",
            stage: "synthesize",
            message: `Synthesizing ${options.framework} implementation cells and realistic synthetic data pipeline...`,
            elapsedMs: elapsed(),
          });
        }
        accumulatedOutput += part.text;
      }
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    sseBuffer = (sseBuffer + decoder.decode(value, { stream: true })).replace(
      /\r\n/g,
      "\n"
    );

    let boundary = sseBuffer.indexOf("\n\n");
    while (boundary !== -1) {
      const block = sseBuffer.slice(0, boundary).trim();
      sseBuffer = sseBuffer.slice(boundary + 2);
      if (block) {
        processEventBlock(block);
      }
      boundary = sseBuffer.indexOf("\n\n");
    }
  }

  const trailing = sseBuffer.trim();
  if (trailing) {
    for (const block of trailing.split(/\n{2,}/)) {
      if (block.trim()) {
        processEventBlock(block.trim());
      }
    }
  }

  emit({
    type: "stage",
    stage: "assemble",
    message:
      "Validating notebook structure and assembling nbformat v4.5 Colab file...",
    elapsedMs: elapsed(),
  });

  const trimmedOutput = accumulatedOutput
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");

  if (!trimmedOutput) {
    throw new SafeOperationalError(
      `Gemini returned an empty notebook response (finishReason: ${
        lastFinishReason || "unknown"
      }). Please retry or switch to Medium thinking level.`
    );
  }

  let spec: GeneratedNotebookSpec;
  try {
    spec = parseNotebookSpec(trimmedOutput);
  } catch (err) {
    if (lastFinishReason === "MAX_TOKENS") {
      throw new SafeOperationalError(
        `Gemini hit the output token limit (${activeModel}) before finishing the notebook JSON. Try switching Gemini Thinking Level to Medium or narrowing Researcher Focus Notes.`
      );
    }
    throw err;
  }

  const notebook = buildColabNotebook(spec);
  const safetyFindings = scanGeneratedCodeCells(spec);
  const outFilename = `${slugifyPaperFilename(filename)}.ipynb`;

  emit({
    type: "complete",
    result: {
      spec,
      notebook,
      filename: outFilename,
      safetyFindings,
    },
  });
}
