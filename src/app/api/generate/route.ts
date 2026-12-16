import { NextResponse } from "next/server";
import { validateGeminiKeyFormat } from "@/lib/gemini-key";
import { streamPaperToColab } from "@/lib/gemini-stream";
import {
  validatePdfFile,
  validatePdfMagicBytes,
} from "@/lib/pdf-validation";
import type {
  GeminiModelId,
  GenerationOptions,
  GenerationStreamEvent,
  ReasoningEffort,
  TargetFramework,
} from "@/types/notebook";

export const runtime = "nodejs";

function parseGeminiModel(raw: FormDataEntryValue | null): GeminiModelId {
  if (raw === "gemini-3.6-flash" || raw === "gemini-3.5-flash-lite") {
    return raw;
  }
  return "gemini-3.8-flash";
}

function parseReasoningEffort(raw: FormDataEntryValue | null): ReasoningEffort {
  return raw === "medium" ? "medium" : "high";
}

function parseFramework(raw: FormDataEntryValue | null): TargetFramework {
  if (raw === "JAX" || raw === "NumPy/SciPy") {
    return raw;
  }
  return "PyTorch";
}

export async function POST(request: Request) {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid multipart/form-data." },
      { status: 400 }
    );
  }

  const rawKey = formData.get("apiKey");
  const apiKey = typeof rawKey === "string" ? rawKey.trim() : "";
  const keyValidation = validateGeminiKeyFormat(apiKey);
  if (!keyValidation.isValid) {
    return NextResponse.json(
      { error: keyValidation.message },
      { status: 400 }
    );
  }

  const fileEntry = formData.get("file");
  if (!(fileEntry instanceof File)) {
    return NextResponse.json(
      { error: "Please upload a research paper PDF file." },
      { status: 400 }
    );
  }

  const validation = validatePdfFile({
    name: fileEntry.name,
    type: fileEntry.type,
    size: fileEntry.size,
  });
  if (!validation.valid) {
    return NextResponse.json(
      { error: validation.error ?? "Invalid PDF file." },
      { status: 400 }
    );
  }

  const rawNotes = formData.get("focusNotes");
  const options: GenerationOptions = {
    model: parseGeminiModel(formData.get("model")),
    reasoningEffort: parseReasoningEffort(formData.get("reasoningEffort")),
    framework: parseFramework(formData.get("framework")),
    focusNotes: typeof rawNotes === "string" ? rawNotes.slice(0, 1000) : "",
  };

  const pdfBuffer = await fileEntry.arrayBuffer();
  const magicValidation = await validatePdfMagicBytes(pdfBuffer);
  if (!magicValidation.valid) {
    return NextResponse.json(
      { error: magicValidation.error ?? "Invalid PDF file signature." },
      { status: 400 }
    );
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const emit = (event: GenerationStreamEvent) => {
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify(event)}\n\n`)
        );
      };

      try {
        await streamPaperToColab({
          apiKey,
          pdfBuffer,
          filename: fileEntry.name,
          options,
          signal: request.signal,
          emit,
        });
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Unexpected error during notebook generation.";
        emit({ type: "error", message });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
