import { buildColabNotebook } from "@/lib/notebook-builder";
import { slugifyPaperFilename } from "@/lib/pdf-validation";
import {
  buildPaperToColabInstructions,
  buildPaperToColabUserPrompt,
  GEMINI_NOTEBOOK_RESPONSE_SCHEMA,
} from "@/lib/prompts/paper-to-colab";
import type {
  GeneratedNotebookSpec,
  GenerationOptions,
  GenerationStreamEvent,
} from "@/types/notebook";

const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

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
    throw new Error("Model returned an incomplete notebook specification.");
  }

  for (const section of parsed.sections) {
    if (!section.title || !Array.isArray(section.cells)) {
      throw new Error("Notebook section is missing title or cells.");
    }
    for (const cell of section.cells) {
      if (
        (cell.cellType !== "markdown" && cell.cellType !== "code") ||
        typeof cell.source !== "string"
      ) {
        throw new Error("Notebook cell has invalid cellType or source.");
      }
    }
  }

  return parsed as GeneratedNotebookSpec;
}

function extractGeminiErrorMessage(bodyText: string, status: number): string {
  try {
    const parsed = JSON.parse(bodyText) as { error?: { message?: string } };
    if (parsed?.error?.message) {
      return `Gemini API error (${status}): ${parsed.error.message}`;
    }
  } catch {
    // Non-JSON error body
  }
  return `Gemini API request failed with status ${status}.`;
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
  }>;
  error?: {
    message?: string;
  };
}

/**
 * Streams a research paper PDF through Google Gemini's streamGenerateContent SSE API
 * and emits live stage updates, thinking deltas, and the final assembled .ipynb notebook.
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
  const requestBody = {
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
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: GEMINI_NOTEBOOK_RESPONSE_SCHEMA,
      temperature: 0.2,
      thinkingConfig: {
        includeThoughts: true,
        thinkingLevel: options.reasoningEffort === "medium" ? "MEDIUM" : "HIGH",
      },
    },
  };

  const endpoint = `${GEMINI_API_BASE}/${encodeURIComponent(
    options.model
  )}:streamGenerateContent?alt=sse`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey.trim(),
    },
    body: JSON.stringify(requestBody),
    signal,
  });

  if (!response.ok || !response.body) {
    const errorText = await response.text().catch(() => "");
    throw new Error(extractGeminiErrorMessage(errorText, response.status));
  }

  emit({
    type: "stage",
    stage: "reasoning",
    message:
      "Reading paper equations, algorithm pseudocode, and experimental setup...",
    elapsedMs: elapsed(),
  });

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let sseBuffer = "";
  let accumulatedOutput = "";
  let announcedSynthesis = false;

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
      throw new Error(`Gemini streaming error: ${chunk.error.message}`);
    }

    const parts = chunk.candidates?.[0]?.content?.parts ?? [];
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
    sseBuffer += decoder.decode(value, { stream: true });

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

  if (sseBuffer.trim()) {
    processEventBlock(sseBuffer.trim());
  }

  emit({
    type: "stage",
    stage: "assemble",
    message:
      "Validating notebook structure and assembling nbformat v4.5 Colab file...",
    elapsedMs: elapsed(),
  });

  const spec = parseNotebookSpec(accumulatedOutput);
  const notebook = buildColabNotebook(spec);
  const outFilename = `${slugifyPaperFilename(filename)}.ipynb`;

  emit({
    type: "complete",
    result: {
      spec,
      notebook,
      filename: outFilename,
    },
  });
}
