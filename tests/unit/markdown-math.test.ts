import { describe, it, expect } from "vitest";
import {
  parseMarkdownBlocks,
  tokenizeInlineContent,
} from "@/lib/markdown-math";

describe("v2 Task 7: markdown-math parser", () => {
  it("tokenizes inline $...$ math while preserving inline `code` and currency", () => {
    const tokens = tokenizeInlineContent(
      "Loss $\\mathcal{L}(\\theta)$ costs $100 and uses `x + $y$` safely."
    );

    expect(tokens).toEqual([
      { type: "text", value: "Loss " },
      { type: "inline-math", value: "\\mathcal{L}(\\theta)" },
      { type: "text", value: " costs $100 and uses " },
      { type: "inline-code", value: "x + $y$" },
      { type: "text", value: " safely." },
    ]);
  });

  it("parses single-line and multi-line $$...$$ display math blocks alongside headings, lists, and code fences", () => {
    const md = [
      "# Attention Mechanism",
      "",
      "$$",
      "\\text{Attention}(Q, K, V) = \\text{softmax}\\left(\\frac{QK^T}{\\sqrt{d_k}}\\right)V",
      "$$",
      "",
      "Single line $$E = mc^2$$ equation.",
      "- Item with $x_i$",
      "```python",
      "x = '$not_math$'",
      "```",
    ].join("\n");

    const blocks = parseMarkdownBlocks(md);
    expect(blocks.some((b) => b.type === "heading" && b.level === 1)).toBe(
      true
    );
    const mathBlocks = blocks.filter((b) => b.type === "display-math");
    expect(mathBlocks).toHaveLength(2);
    expect(mathBlocks[0]).toEqual({
      type: "display-math",
      value:
        "\\text{Attention}(Q, K, V) = \\text{softmax}\\left(\\frac{QK^T}{\\sqrt{d_k}}\\right)V",
    });
    expect(mathBlocks[1]).toEqual({
      type: "display-math",
      value: "E = mc^2",
    });
    expect(blocks.some((b) => b.type === "code-block")).toBe(true);
    expect(blocks.some((b) => b.type === "list-item")).toBe(true);
  });
});
