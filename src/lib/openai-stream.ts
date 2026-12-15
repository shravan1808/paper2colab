import { buildColabNotebook } from "@/lib/notebook-builder";
import { slugifyPaperFilename } from "@/lib/pdf-validation";
import {
  buildPaperToColabInstructions,
  buildPaperToColabUserPrompt,
  NOTEBOOK_RESPONSE_FORMAT,
} from "@/lib/prompts/paper-to-colab";
import type {
  GeneratedNotebookSpec,
  GenerationOptions,
  GenerationStreamEvent,
} from "@/types/notebook";

const OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses";

/**
 * Validates and parses the structured JSON returned by gpt-5.4 into a GeneratedNotebookSpec.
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

function extractErrorMessage(bodyText: string, status: number): string {
  try {
    const parsed = JSON.parse(bodyText) as { error?: { message?: string } };
    if (parsed?.error?.message) {
      return `OpenAI API error (${status}): ${parsed.error.message}`;
    }
  } catch {
    // Non-JSON error body
  }
  return `OpenAI API request failed with status ${status}.`;
}

export interface StreamPaperParams {
  apiKey: string;
  pdfBuffer: ArrayBuffer;
  filename: string;
  options: GenerationOptions;
  signal?: AbortSignal;
  emit: (event: GenerationStreamEvent) => void;
}

/**
 * Streams a research paper PDF through OpenAI's gpt-5.4 Responses API and emits
 * live stage updates, reasoning/output deltas, and the final assembled .ipynb notebook.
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
    message: `Encoding ${filename} and dispatching to gpt-5.4 (${options.reasoningEffort} reasoning)...`,
    elapsedMs: elapsed(),
  });

  const base64Pdf = Buffer.from(pdfBuffer).toString("base64");
  const requestBody = {
    model: "gpt-5.4",
    reasoning: {
      effort: options.reasoningEffort,
      summary: "auto",
    },
    instructions: buildPaperToColabInstructions(options),
    input: [
      {
        role: "user",
        content: [
          {
            type: "input_file",
            filename,
            file_data: `data:application/pdf;base64,${base64Pdf}`,
          },
          {
            type: "input_text",
            text: buildPaperToColabUserPrompt(filename, options),
          },
        ],
      },
    ],
    text: {
      format: NOTEBOOK_RESPONSE_FORMAT,
    },
    stream: true,
  };

  const response = await fetch(OPENAI_RESPONSES_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey.trim()}`,
    },
    body: JSON.stringify(requestBody),
    signal,
  });

  if (!response.ok || !response.body) {
    const errorText = await response.text().catch(() => "");
    throw new Error(extractErrorMessage(errorText, response.status));
  }

  emit({
    type: "stage",
    stage: "reasoning",
    message: "Reading paper equations, algorithm pseudocode, and experimental setup...",
    elapsedMs: elapsed(),
  });

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let sseBuffer = "";
  let accumulatedOutput = "";
  let completedOutputText = "";
  let announcedSynthesis = false;

  const processEventBlock = (block: string) => {
    const lines = block.split(/\r?\n/);
    let eventName = "";
    const dataLines: string[] = [];

    for (const line of lines) {
      if (line.startsWith("event:")) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trim());
      }
    }

    if (dataLines.length === 0) return;
    const rawData = dataLines.join("\n");
    if (rawData === "[DONE]") return;

    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(rawData) as Record<string, unknown>;
    } catch {
      return;
    }

    const type = String(payload.type ?? eventName);

    if (type === "response.reasoning_summary_text.delta") {
      const delta = typeof payload.delta === "string" ? payload.delta : "";
      if (delta) {
        emit({ type: "delta", text: delta });
      }
      return;
    }

    if (type === "response.output_text.delta") {
      if (!announcedSynthesis) {
        announcedSynthesis = true;
        emit({
          type: "stage",
          stage: "synthesize",
          message: `Synthesizing ${options.framework} implementation cells and realistic synthetic data pipeline...`,
          elapsedMs: elapsed(),
        });
      }
      const delta = typeof payload.delta === "string" ? payload.delta : "";
      accumulatedOutput += delta;
      return;
    }

    if (type === "response.output_text.done" && typeof payload.text === "string") {
      completedOutputText = payload.text;
      return;
    }

    if (type === "response.completed") {
      const resp = payload.response as
        | { output_text?: string; output?: Array<{ content?: Array<{ text?: string }> }> }
        | undefined;
      if (resp?.output_text) {
        completedOutputText = resp.output_text;
      } else if (Array.isArray(resp?.output)) {
        const joined = resp.output
          .flatMap((item) => item.content ?? [])
          .map((c) => c.text ?? "")
          .join("");
        if (joined) {
          completedOutputText = joined;
        }
      }
      return;
    }

    if (type === "response.failed" || type === "error") {
      const errObj = payload.error as { message?: string } | undefined;
      throw new Error(errObj?.message || "OpenAI streaming generation failed.");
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
    message: "Validating notebook structure and assembling nbformat v4.5 Colab file...",
    elapsedMs: elapsed(),
  });

  const finalJson = completedOutputText || accumulatedOutput;
  const spec = parseNotebookSpec(finalJson);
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
