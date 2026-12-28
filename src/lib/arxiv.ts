import {
  MAX_PDF_SIZE_BYTES,
  MAX_PDF_SIZE_MB,
  formatFileSize,
  validatePdfMagicBytes,
} from "@/lib/pdf-validation";
import { combineAbortSignals } from "@/lib/rate-limit";
import { SafeOperationalError } from "@/lib/validation/api-schemas";

const ARXIV_FETCH_TIMEOUT_MS = 15_000;
const MAX_REDIRECTS = 3;

const ALLOWED_INPUT_HOSTS = new Set(["arxiv.org", "www.arxiv.org"]);
const ALLOWED_REDIRECT_HOSTS = new Set([
  "arxiv.org",
  "www.arxiv.org",
  "export.arxiv.org",
]);

// Matches modern (YYMM.NNNNN[vN]) and legacy (archive[.SS]/YYMMNNN[vN]) arXiv IDs.
const ARXIV_ID_REGEX =
  /^(?:\d{4}\.\d{4,5}(?:v\d+)?|[a-z-]+(?:\.[A-Z]{2})?\/\d{7}(?:v\d+)?)$/;

export interface ParsedArxivTarget {
  paperId: string;
  canonicalPdfUrl: string;
  filename: string;
}

export interface FetchedArxivPdf {
  paperId: string;
  canonicalPdfUrl: string;
  filename: string;
  pdfBuffer: ArrayBuffer;
}

export class ArxivOperationalError extends SafeOperationalError {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "ArxivOperationalError";
    this.status = status;
  }
}

function buildValidatedTarget(paperId: string): ParsedArxivTarget {
  if (!ARXIV_ID_REGEX.test(paperId)) {
    throw new ArxivOperationalError(
      "Invalid arXiv identifier. Expected an arxiv.org/abs/<id> or arxiv.org/pdf/<id> URL, or an arXiv ID such as 2403.03507v2.",
      400
    );
  }

  return {
    paperId,
    canonicalPdfUrl: `https://arxiv.org/pdf/${paperId}.pdf`,
    filename: `${paperId.replace(/\//g, "-")}.pdf`,
  };
}

/**
 * Parses an arXiv abs/pdf URL or paper ID into a canonical, SSRF-safe HTTPS arxiv.org PDF URL.
 */
export function parseArxivTarget(rawInput: string): ParsedArxivTarget {
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length > 300) {
    throw new ArxivOperationalError(
      "Please enter a valid arXiv URL or paper ID (for example: https://arxiv.org/abs/2403.03507v2).",
      400
    );
  }

  if (!trimmed.includes("://")) {
    const bareId = trimmed
      .replace(/^arxiv:/i, "")
      .replace(/\.pdf$/i, "")
      .trim();
    return buildValidatedTarget(bareId);
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(trimmed);
  } catch {
    throw new ArxivOperationalError(
      "Invalid arXiv URL format. Expected https://arxiv.org/abs/<id> or https://arxiv.org/pdf/<id>.",
      400
    );
  }

  if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
    throw new ArxivOperationalError(
      "Unsupported URL scheme for arXiv paper. Only https://arxiv.org URLs are allowed.",
      400
    );
  }

  if (parsedUrl.username || parsedUrl.password || parsedUrl.port) {
    throw new ArxivOperationalError(
      "arXiv URL must not include embedded credentials or custom ports.",
      400
    );
  }

  const host = parsedUrl.hostname.toLowerCase();
  if (!ALLOWED_INPUT_HOSTS.has(host)) {
    throw new ArxivOperationalError(
      "Only arxiv.org and www.arxiv.org URLs are allowed for arXiv ingestion.",
      400
    );
  }

  const pathMatch = parsedUrl.pathname.match(
    /^\/(?:abs|pdf|html)\/(.+?)(?:\.pdf)?\/?$/
  );
  if (!pathMatch?.[1]) {
    throw new ArxivOperationalError(
      "Invalid arXiv URL path. Expected /abs/<id> or /pdf/<id>.",
      400
    );
  }

  return buildValidatedTarget(pathMatch[1]);
}

function buildPinnedRedirectUrl(locationHeader: string, baseHost: string): string {
  const resolved = new URL(locationHeader, `https://${baseHost}`);
  if (resolved.protocol !== "https:") {
    throw new ArxivOperationalError(
      "Blocked insecure arXiv redirect target.",
      502
    );
  }
  const redirectHost = resolved.hostname.toLowerCase();
  if (
    !ALLOWED_REDIRECT_HOSTS.has(redirectHost) ||
    resolved.username ||
    resolved.password ||
    resolved.port
  ) {
    throw new ArxivOperationalError(
      "Blocked non-arXiv redirect target during PDF fetch.",
      502
    );
  }

  const originPrefix =
    redirectHost === "export.arxiv.org"
      ? "https://export.arxiv.org"
      : redirectHost === "www.arxiv.org"
        ? "https://www.arxiv.org"
        : "https://arxiv.org";

  return `${originPrefix}${resolved.pathname}${resolved.search}`;
}

async function readResponseWithSizeCap(response: Response): Promise<ArrayBuffer> {
  const contentLengthHeader = response.headers.get("content-length");
  if (contentLengthHeader) {
    const parsedLength = Number(contentLengthHeader);
    if (Number.isFinite(parsedLength) && parsedLength > MAX_PDF_SIZE_BYTES) {
      throw new ArxivOperationalError(
        `arXiv PDF exceeds the ${MAX_PDF_SIZE_MB} MB limit (${formatFileSize(parsedLength)}).`,
        413
      );
    }
  }

  if (!response.body) {
    const buf = await response.arrayBuffer();
    if (buf.byteLength > MAX_PDF_SIZE_BYTES) {
      throw new ArxivOperationalError(
        `arXiv PDF exceeds the ${MAX_PDF_SIZE_MB} MB limit.`,
        413
      );
    }
    return buf;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (!value) continue;

    totalBytes += value.byteLength;
    if (totalBytes > MAX_PDF_SIZE_BYTES) {
      await reader.cancel();
      throw new ArxivOperationalError(
        `arXiv PDF exceeds the ${MAX_PDF_SIZE_MB} MB limit.`,
        413
      );
    }
    chunks.push(value);
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged.buffer;
}

/**
 * Fetches an arXiv paper PDF safely using an allowlisted arxiv.org URL, bounded timeout, size cap, and %PDF- signature check.
 */
export async function fetchArxivPdf(
  rawInput: string,
  clientSignal?: AbortSignal
): Promise<FetchedArxivPdf> {
  const target = parseArxivTarget(rawInput);
  const signal = combineAbortSignals(clientSignal, ARXIV_FETCH_TIMEOUT_MS);

  let currentUrl = target.canonicalPdfUrl;
  let currentHost = "arxiv.org";
  let response: Response | null = null;

  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const candidateResponse = await fetch(currentUrl, {
        method: "GET",
        redirect: "manual",
        headers: {
          Accept: "application/pdf",
          "User-Agent": "Paper2Colab/1.0 (+https://arxiv.org)",
        },
        signal,
      });

      if (
        candidateResponse.status >= 300 &&
        candidateResponse.status < 400
      ) {
        const location = candidateResponse.headers.get("location");
        if (!location || hop === MAX_REDIRECTS) {
          throw new ArxivOperationalError(
            "Too many or invalid redirects while fetching arXiv PDF.",
            502
          );
        }
        currentUrl = buildPinnedRedirectUrl(location, currentHost);
        currentHost = new URL(currentUrl).hostname.toLowerCase();
        continue;
      }

      response = candidateResponse;
      break;
    }
  } catch (err) {
    if (err instanceof ArxivOperationalError) {
      throw err;
    }
    if (err instanceof Error && err.name === "TimeoutError") {
      throw new ArxivOperationalError(
        "Timed out while downloading the PDF from arXiv.org (15s limit).",
        504
      );
    }
    if (err instanceof Error && err.name === "AbortError") {
      throw err;
    }
    throw new ArxivOperationalError(
      "Unable to reach arXiv.org to download the requested paper PDF.",
      502
    );
  }

  if (!response) {
    throw new ArxivOperationalError(
      "Failed to receive a response from arXiv.org.",
      502
    );
  }

  if (response.status === 404) {
    throw new ArxivOperationalError(
      `arXiv paper "${target.paperId}" was not found (404).`,
      404
    );
  }

  if (!response.ok) {
    throw new ArxivOperationalError(
      `arXiv.org returned HTTP ${response.status} while downloading "${target.paperId}".`,
      502
    );
  }

  const pdfBuffer = await readResponseWithSizeCap(response);
  if (pdfBuffer.byteLength === 0) {
    throw new ArxivOperationalError(
      "Downloaded arXiv PDF file was empty (0 bytes).",
      502
    );
  }

  const magicCheck = await validatePdfMagicBytes(pdfBuffer);
  if (!magicCheck.valid) {
    throw new ArxivOperationalError(
      magicCheck.error ??
        "Downloaded arXiv resource does not have a valid %PDF- signature.",
      502
    );
  }

  return {
    paperId: target.paperId,
    canonicalPdfUrl: target.canonicalPdfUrl,
    filename: target.filename,
    pdfBuffer,
  };
}
