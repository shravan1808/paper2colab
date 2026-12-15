import { describe, it, expect } from "vitest";
import {
  validatePdfFile,
  formatFileSize,
  MAX_PDF_SIZE_BYTES,
} from "@/lib/pdf-validation";

describe("pdf-validation", () => {
  it("accepts a valid .pdf file under the size limit", () => {
    const result = validatePdfFile({
      name: "attention-is-all-you-need.pdf",
      type: "application/pdf",
      size: 2 * 1024 * 1024,
    });
    expect(result.valid).toBe(true);
    expect(result.error).toBeNull();
  });

  it("rejects non-PDF files with a clear error", () => {
    const result = validatePdfFile({
      name: "notes.txt",
      type: "text/plain",
      size: 1024,
    });
    expect(result.valid).toBe(false);
    expect(result.error).toContain("PDF");
  });

  it("rejects empty files", () => {
    const result = validatePdfFile({
      name: "empty.pdf",
      type: "application/pdf",
      size: 0,
    });
    expect(result.valid).toBe(false);
    expect(result.error).toContain("empty");
  });

  it("rejects oversized PDF files", () => {
    const result = validatePdfFile({
      name: "huge-paper.pdf",
      type: "application/pdf",
      size: MAX_PDF_SIZE_BYTES + 1,
    });
    expect(result.valid).toBe(false);
    expect(result.error).toContain("MB");
  });

  it("formats file sizes cleanly", () => {
    expect(formatFileSize(512)).toBe("512 B");
    expect(formatFileSize(1536)).toBe("1.5 KB");
    expect(formatFileSize(2 * 1024 * 1024)).toBe("2.00 MB");
  });
});
