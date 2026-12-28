import { NextResponse } from "next/server";
import {
  ArxivOperationalError,
  fetchArxivPdf,
  parseArxivTarget,
} from "@/lib/arxiv";
import { validateGeminiKeyFormat } from "@/lib/gemini-key";
import { streamPaperToColab } from "@/lib/gemini-stream";
import {
  validatePdfFile,
  validatePdfMagicBytes,
} from "@/lib/pdf-validation";
import { enforceRateLimit, generateRateLimiter } from "@/lib/rate-limit";
import { verifySameOrigin } from "@/lib/security/origin-check";
import {
  GenerateOptionsFormSchema,
  toSafeStreamErrorMessage,
} from "@/lib/validation/api-schemas";
import type { GenerationStreamEvent } from "@/types/notebook";

export const runtime = "nodejs";

function optionalStringField(entry: FormDataEntryValue | null): string | undefined {
  if (typeof entry !== "string") return undefined;
  const trimmed = entry.trim();
  return trimmed === "" ? undefined : trimmed;
}

export async function POST(request: Request) {
  const originBlocked = verifySameOrigin(request);
  if (originBlocked) {
    return originBlocked;
  }

  const rateLimited = enforceRateLimit(request, generateRateLimiter);
  if (rateLimited) {
    return rateLimited;
  }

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
  const arxivUrl = optionalStringField(formData.get("arxivUrl"));

  const hasFile = fileEntry instanceof File && fileEntry.size > 0;
  if (!(fileEntry instanceof File) && !arxivUrl) {
    return NextResponse.json(
      { error: "Please upload a research paper PDF file or enter an arXiv URL." },
      { status: 400 }
    );
  }

  if (fileEntry instanceof File) {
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
  } else if (arxivUrl) {
    try {
      parseArxivTarget(arxivUrl);
    } catch (err) {
      if (err instanceof ArxivOperationalError) {
        return NextResponse.json({ error: err.message }, { status: err.status });
      }
      return NextResponse.json(
        { error: "Invalid arXiv URL or identifier." },
        { status: 400 }
      );
    }
  }

  const rawFocusNotes = formData.get("focusNotes");
  if (rawFocusNotes !== null && typeof rawFocusNotes !== "string") {
    return NextResponse.json(
      { error: "Invalid focusNotes field." },
      { status: 400 }
    );
  }

  const parsedOptions = GenerateOptionsFormSchema.safeParse({
    model: optionalStringField(formData.get("model")),
    reasoningEffort: optionalStringField(formData.get("reasoningEffort")),
    framework: optionalStringField(formData.get("framework")),
    focusNotes: typeof rawFocusNotes === "string" ? rawFocusNotes : undefined,
  });

  if (!parsedOptions.success) {
    const firstIssue = parsedOptions.error.issues[0];
    return NextResponse.json(
      {
        error: `Invalid generation options (${firstIssue?.path.join(".") || "input"}): ${firstIssue?.message ?? "validation failed"}`,
      },
      { status: 400 }
    );
  }

  let pdfBuffer: ArrayBuffer;
  let filename: string;

  if (hasFile && fileEntry instanceof File) {
    pdfBuffer = await fileEntry.arrayBuffer();
    const magicValidation = await validatePdfMagicBytes(pdfBuffer);
    if (!magicValidation.valid) {
      return NextResponse.json(
        { error: magicValidation.error ?? "Invalid PDF file signature." },
        { status: 400 }
      );
    }
    filename = fileEntry.name;
  } else if (arxivUrl) {
    try {
      const fetched = await fetchArxivPdf(arxivUrl, request.signal);
      pdfBuffer = fetched.pdfBuffer;
      filename = fetched.filename;
    } catch (err) {
      if (err instanceof ArxivOperationalError) {
        return NextResponse.json({ error: err.message }, { status: err.status });
      }
      return NextResponse.json(
        { error: "Failed to download the PDF from arXiv.org." },
        { status: 502 }
      );
    }
  } else {
    return NextResponse.json(
      { error: "The selected PDF file is empty (0 bytes)." },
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
          filename,
          options: parsedOptions.data,
          signal: request.signal,
          emit,
        });
      } catch (err) {
        emit({ type: "error", message: toSafeStreamErrorMessage(err) });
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
