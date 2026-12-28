import { describe, it, expect } from "vitest";
import {
  stripColabMagicsForSyntaxCheck,
  validateNotebookStructure,
} from "@/lib/notebook-quality";

describe("v3 Task 4: Notebook Quality Validator", () => {
  it("normalizes IPython/Colab ! and % line magics so real Python syntax stays checkable", () => {
    const raw = [
      "!pip install -q torch einops",
      "%matplotlib inline",
      "import torch",
      "x = torch.randn(2, 3)",
    ].join("\n");

    const sanitized = stripColabMagicsForSyntaxCheck(raw);
    expect(sanitized).toContain("# !pip install -q torch einops");
    expect(sanitized).toContain("# %matplotlib inline");
    expect(sanitized).toContain("import torch\nx = torch.randn(2, 3)");
  });

  it("validates nbformat 4 JSON, 8 sections, code cells, and safety disclaimer", () => {
    const sections = Array.from({ length: 8 }, (_, idx) => [
      {
        id: `cell-m-${idx}`,
        cell_type: "markdown",
        metadata: {},
        source: [`## ${idx + 1}. Section ${idx + 1}\n`, "\nDetails."],
      },
      {
        id: `cell-c-${idx}`,
        cell_type: "code",
        execution_count: null,
        metadata: {},
        outputs: [],
        source: [`val_${idx} = ${idx + 1}\n`, `print(val_${idx})`],
      },
    ]).flat();

    const notebook = {
      nbformat: 4,
      nbformat_minor: 5,
      metadata: {},
      cells: [
        {
          id: "cell-000-safety-disclaimer",
          cell_type: "markdown",
          metadata: {},
          source: ["> **Safety Disclaimer (AI-Generated Notebook):**\n", "> Review code before running."],
        },
        ...sections,
      ],
    };

    const report = validateNotebookStructure(JSON.stringify(notebook));
    expect(report.validJson).toBe(true);
    expect(report.nbformat).toBe(4);
    expect(report.sectionCount).toBe(8);
    expect(report.hasSafetyDisclaimer).toBe(true);
    expect(report.codeCells).toHaveLength(8);
  });

  it("flags invalid JSON or missing safety disclaimer", () => {
    const invalidJson = validateNotebookStructure("{not valid json");
    expect(invalidJson.validJson).toBe(false);

    const noDisclaimer = validateNotebookStructure(
      JSON.stringify({
        nbformat: 4,
        nbformat_minor: 5,
        metadata: {},
        cells: [
          {
            id: "c1",
            cell_type: "markdown",
            metadata: {},
            source: ["# Only 1 Section"],
          },
        ],
      })
    );
    expect(noDisclaimer.validJson).toBe(true);
    expect(noDisclaimer.hasSafetyDisclaimer).toBe(false);
    expect(noDisclaimer.sectionCount).toBe(0);
  });
});
