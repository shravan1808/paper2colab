import { SafeOperationalError } from "@/lib/validation/api-schemas";

const ARXIV_ID_REGEX =
  /^(?:\d{4}\.\d{4,5}(?:v\d+)?|[a-z-]+(?:\.[A-Z]{2})?\/\d{7}(?:v\d+)?)$/;

const ALLOWED_INPUT_HOSTS = new Set(["arxiv.org", "www.arxiv.org"]);

export interface ParsedArxivTarget {
  paperId: string;
  canonicalPdfUrl: string;
  filename: string;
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
