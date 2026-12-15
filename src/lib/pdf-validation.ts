export const MAX_PDF_SIZE_MB = 32;
export const MAX_PDF_SIZE_BYTES = MAX_PDF_SIZE_MB * 1024 * 1024;

export interface PdfFileSummary {
  name: string;
  type: string;
  size: number;
}

export interface PdfValidationResult {
  valid: boolean;
  error: string | null;
}

/**
 * Validates that an uploaded file is a non-empty PDF within the allowed size limit.
 */
export function validatePdfFile(file: PdfFileSummary): PdfValidationResult {
  const lowerName = file.name.toLowerCase();
  const isPdfMime =
    file.type === "application/pdf" || file.type === "application/x-pdf";
  const isPdfExtension = lowerName.endsWith(".pdf");

  if (!isPdfMime && !isPdfExtension) {
    return {
      valid: false,
      error: "Unsupported file type. Please upload a valid PDF research paper (.pdf).",
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      error: "The selected PDF file is empty (0 bytes).",
    };
  }

  if (file.size > MAX_PDF_SIZE_BYTES) {
    return {
      valid: false,
      error: `PDF exceeds the ${MAX_PDF_SIZE_MB} MB limit (${formatFileSize(file.size)}).`,
    };
  }

  return { valid: true, error: null };
}

/**
 * Formats a byte count into human-readable B, KB, or MB strings.
 */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Derives a clean filename slug from a PDF filename.
 */
export function slugifyPaperFilename(filename: string): string {
  const base = filename.replace(/\.pdf$/i, "");
  const slug = base
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "research-paper-tutorial";
}
