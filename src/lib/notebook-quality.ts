import { SAFETY_DISCLAIMER_HEADING } from "@/lib/notebook-builder";
import type { JupyterNotebook } from "@/types/notebook";

export interface NotebookQualitySummary {
  validJson: boolean;
  nbformat: number | null;
  nbformatMinor: number | null;
  cellCount: number;
  markdownCount: number;
  codeCount: number;
  sectionCount: number;
  sectionTitles: string[];
  hasSafetyDisclaimer: boolean;
  codeCells: Array<{ id: string; sanitizedSource: string }>;
  error: string | null;
}

/**
 * Comments out Colab/IPython shell (!) and magic (%, %%) lines so Python AST parsing can validate Python syntax cleanly.
 */
export function stripColabMagicsForSyntaxCheck(source: string): string {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  if (lines[0]?.trimStart().startsWith("%%")) {
    return lines.map((line) => `# ${line}`).join("\n");
  }
  return lines
    .map((line) => {
      const trimmed = line.trimStart();
      if (trimmed.startsWith("!") || trimmed.startsWith("%")) {
        return `# ${trimmed}`;
      }
      return line;
    })
    .join("\n");
}

/**
 * Validates downloaded .ipynb JSON structure, numbered section count, safety disclaimer presence, and extracts sanitized Python code cells.
 */
export function validateNotebookStructure(
  notebookJson: string
): NotebookQualitySummary {
  let parsed: Partial<JupyterNotebook>;
  try {
    parsed = JSON.parse(notebookJson) as Partial<JupyterNotebook>;
  } catch (err) {
    return {
      validJson: false,
      nbformat: null,
      nbformatMinor: null,
      cellCount: 0,
      markdownCount: 0,
      codeCount: 0,
      sectionCount: 0,
      sectionTitles: [],
      hasSafetyDisclaimer: false,
      codeCells: [],
      error:
        err instanceof Error ? err.message : "Failed to parse notebook JSON.",
    };
  }

  const cells = Array.isArray(parsed.cells) ? parsed.cells : [];
  let markdownCount = 0;
  let codeCount = 0;
  let hasDisclaimer = false;
  const sectionTitles: string[] = [];
  const codeCells: Array<{ id: string; sanitizedSource: string }> = [];

  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    const joined = Array.isArray(cell?.source) ? cell.source.join("") : "";

    if (cell?.cell_type === "markdown") {
      markdownCount += 1;
      if (
        joined.includes(SAFETY_DISCLAIMER_HEADING) ||
        /safety\s+disclaimer/i.test(joined)
      ) {
        hasDisclaimer = true;
      }

      const headingMatches = joined.matchAll(/^#{1,3}\s+(\d+\.\s+.+)$/gm);
      for (const match of headingMatches) {
        if (match[1]) {
          sectionTitles.push(match[1].trim());
        }
      }
    } else if (cell?.cell_type === "code") {
      codeCount += 1;
      codeCells.push({
        id: typeof cell.id === "string" ? cell.id : `code-${i + 1}`,
        sanitizedSource: stripColabMagicsForSyntaxCheck(joined),
      });
    }
  }

  return {
    validJson: true,
    nbformat: typeof parsed.nbformat === "number" ? parsed.nbformat : null,
    nbformatMinor:
      typeof parsed.nbformat_minor === "number"
        ? parsed.nbformat_minor
        : null,
    cellCount: cells.length,
    markdownCount,
    codeCount,
    sectionCount: sectionTitles.length,
    sectionTitles,
    hasSafetyDisclaimer: hasDisclaimer,
    codeCells,
    error: null,
  };
}
