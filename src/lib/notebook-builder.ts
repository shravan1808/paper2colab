import type {
  GeneratedNotebookSpec,
  JupyterCell,
  JupyterNotebook,
} from "@/types/notebook";

/**
 * Normalizes a multi-line cell string into a Jupyter nbformat line array
 * where every line except the final line ends with "\n".
 */
export function normalizeCellSource(source: string): string[] {
  const normalized = source.replace(/\r\n/g, "\n");
  if (!normalized) {
    return [""];
  }
  const lines = normalized.split("\n");
  return lines.map((line, index) =>
    index < lines.length - 1 ? `${line}\n` : line
  );
}

/**
 * Builds a deterministic, Colab-compatible nbformat v4.5 Jupyter notebook JSON object.
 */
export function buildColabNotebook(
  spec: GeneratedNotebookSpec
): JupyterNotebook {
  const cells: JupyterCell[] = [];
  let cellIndex = 0;

  for (const section of spec.sections) {
    for (const cell of section.cells) {
      cellIndex += 1;
      const id = `cell-${String(cellIndex).padStart(3, "0")}`;
      const source = normalizeCellSource(cell.source);

      if (cell.cellType === "markdown") {
        cells.push({
          id,
          cell_type: "markdown",
          metadata: {},
          source,
        });
      } else {
        cells.push({
          id,
          cell_type: "code",
          execution_count: null,
          metadata: {},
          outputs: [],
          source,
        });
      }
    }
  }

  return {
    nbformat: 4,
    nbformat_minor: 5,
    metadata: {
      colab: {
        name: `${spec.paperTitle || spec.title}.ipynb`,
        provenance: [],
        accelerator: "GPU",
      },
      kernelspec: {
        name: "python3",
        display_name: "Python 3",
      },
      language_info: {
        name: "python",
      },
    },
    cells,
  };
}

/**
 * Serializes a JupyterNotebook into formatted JSON suitable for .ipynb download.
 */
export function serializeNotebook(notebook: JupyterNotebook): string {
  return JSON.stringify(notebook, null, 2);
}
