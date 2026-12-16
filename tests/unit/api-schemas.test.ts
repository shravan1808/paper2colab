import { describe, it, expect } from "vitest";
import {
  GenerateOptionsFormSchema,
  ColabGistRequestSchema,
  sanitizeUpstreamError,
} from "@/lib/validation/api-schemas";

describe("api-schemas", () => {
  it("applies defaults for omitted GenerateOptions fields and rejects invalid enums", () => {
    const valid = GenerateOptionsFormSchema.safeParse({});
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.model).toBe("gemini-3.8-flash");
      expect(valid.data.reasoningEffort).toBe("high");
      expect(valid.data.framework).toBe("PyTorch");
      expect(valid.data.focusNotes).toBe("");
    }

    const badModel = GenerateOptionsFormSchema.safeParse({ model: "gpt-99" });
    expect(badModel.success).toBe(false);

    const badEffort = GenerateOptionsFormSchema.safeParse({
      reasoningEffort: "extreme",
    });
    expect(badEffort.success).toBe(false);

    const badFramework = GenerateOptionsFormSchema.safeParse({
      framework: "TensorFlow1",
    });
    expect(badFramework.success).toBe(false);

    const tooLongNotes = GenerateOptionsFormSchema.safeParse({
      focusNotes: "a".repeat(1001),
    });
    expect(tooLongNotes.success).toBe(false);
  });

  it("validates strict JupyterNotebook cells inside ColabGistRequestSchema", () => {
    const valid = ColabGistRequestSchema.safeParse({
      githubToken: "ghp_validtoken1234567890",
      filename: "paper.ipynb",
      notebook: {
        nbformat: 4,
        nbformat_minor: 5,
        metadata: {
          kernelspec: { name: "python3", display_name: "Python 3" },
          language_info: { name: "python" },
        },
        cells: [
          {
            id: "cell-001",
            cell_type: "code",
            execution_count: null,
            metadata: {},
            outputs: [],
            source: ["print(1)"],
          },
        ],
      },
    });
    expect(valid.success).toBe(true);

    const badCell = ColabGistRequestSchema.safeParse({
      githubToken: "ghp_validtoken1234567890",
      notebook: {
        nbformat: 4,
        nbformat_minor: 5,
        metadata: {},
        cells: [{ cell_type: "code", source: "not-an-array" }],
      },
    });
    expect(badCell.success).toBe(false);
  });

  it("sanitizes upstream error responses without leaking internal details", () => {
    const msg = sanitizeUpstreamError("gemini", 401);
    expect(msg).toContain("401");
    expect(msg).not.toContain("secret-project-id");

    const ghMsg = sanitizeUpstreamError("github", 403);
    expect(ghMsg).toContain("403");
  });
});
