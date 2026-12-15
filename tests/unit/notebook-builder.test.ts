import { describe, it, expect } from "vitest";
import {
  buildColabNotebook,
  normalizeCellSource,
  serializeNotebook,
} from "@/lib/notebook-builder";
import type { GeneratedNotebookSpec } from "@/types/notebook";

describe("notebook-builder (nbformat v4.5)", () => {
  const sampleSpec: GeneratedNotebookSpec = {
    title: "Attention Is All You Need — Replication Tutorial",
    paperTitle: "Attention Is All You Need",
    summary:
      "End-to-end scaled dot-product and multi-head attention replication on realistic synthetic sequence-to-sequence tasks.",
    sections: [
      {
        title: "1. Environment & Paper Setup",
        cells: [
          {
            cellType: "markdown",
            source: "# Attention Replication\n\nImplemented from scratch.",
          },
          {
            cellType: "code",
            source: "import torch\nimport torch.nn as nn\nprint(torch.__version__)",
          },
        ],
      },
      {
        title: "2. Multi-Head Attention",
        cells: [
          {
            cellType: "code",
            source: "class MultiHeadAttention(nn.Module):\n    pass",
          },
        ],
      },
    ],
  };

  it("normalizes source strings into Jupyter line arrays with trailing newlines except last line", () => {
    expect(normalizeCellSource("a\nb\nc")).toEqual(["a\n", "b\n", "c"]);
    expect(normalizeCellSource("single")).toEqual(["single"]);
    expect(normalizeCellSource("a\r\nb")).toEqual(["a\n", "b"]);
  });

  it("builds a valid nbformat 4.5 notebook with Colab metadata and GPU hint", () => {
    const nb = buildColabNotebook(sampleSpec);

    expect(nb.nbformat).toBe(4);
    expect(nb.nbformat_minor).toBe(5);
    expect(nb.metadata.colab?.name).toContain("Attention Is All You Need");
    expect(nb.metadata.colab?.accelerator).toBe("GPU");
    expect(nb.metadata.kernelspec.name).toBe("python3");
    expect(nb.cells).toHaveLength(3);

    expect(nb.cells[0].cell_type).toBe("markdown");
    expect(nb.cells[0].source).toEqual([
      "# Attention Replication\n",
      "\n",
      "Implemented from scratch.",
    ]);

    const codeCell = nb.cells[1];
    expect(codeCell.cell_type).toBe("code");
    if (codeCell.cell_type === "code") {
      expect(codeCell.execution_count).toBeNull();
      expect(codeCell.outputs).toEqual([]);
    }
    expect(nb.cells[0].id).toBeTruthy();
  });

  it("serializes to valid formatted JSON", () => {
    const nb = buildColabNotebook(sampleSpec);
    const json = serializeNotebook(nb);
    const parsed = JSON.parse(json);
    expect(parsed.nbformat).toBe(4);
    expect(parsed.nbformat_minor).toBe(5);
    expect(parsed.cells).toHaveLength(3);
  });
});
