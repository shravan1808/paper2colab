import { describe, it, expect } from "vitest";
import {
  validatePdfFile,
  hasPdfMagicBytes,
  validatePdfMagicBytes,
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

  it("detects %PDF- magic bytes accurately", () => {
    const valid = new TextEncoder().encode("%PDF-1.7\n1 0 obj");
    const fakeHtml = new TextEncoder().encode("<html>not a pdf</html>");
    const tooShort = new Uint8Array([0x25, 0x50, 0x44]);

    expect(hasPdfMagicBytes(valid)).toBe(true);
    expect(hasPdfMagicBytes(fakeHtml)).toBe(false);
    expect(hasPdfMagicBytes(tooShort)).toBe(false);
  });

  it("rejects spoofed .pdf File lacking %PDF- header via validatePdfMagicBytes", async () => {
    const spoofed = new File(["MZ\x90\x00fake exe"], "spoofed.pdf", {
      type: "application/pdf",
    });
    const realPdf = new File(["%PDF-1.4\n%%EOF"], "real.pdf", {
      type: "application/pdf",
    });

    const badRes = await validatePdfMagicBytes(spoofed);
    expect(badRes.valid).toBe(false);
    expect(badRes.error).toContain("%PDF-");

    const goodRes = await validatePdfMagicBytes(realPdf);
    expect(goodRes.valid).toBe(true);
    expect(goodRes.error).toBeNull();
  });
});
