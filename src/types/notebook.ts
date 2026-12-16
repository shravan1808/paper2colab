export type NotebookCellType = "markdown" | "code";

export interface NotebookCellSpec {
  cellType: NotebookCellType;
  source: string;
}

export interface NotebookSectionSpec {
  title: string;
  cells: NotebookCellSpec[];
}

export interface GeneratedNotebookSpec {
  title: string;
  paperTitle: string;
  summary: string;
  sections: NotebookSectionSpec[];
}

export interface JupyterMarkdownCell {
  id: string;
  cell_type: "markdown";
  metadata: Record<string, unknown>;
  source: string[];
}

export interface JupyterCodeCell {
  id: string;
  cell_type: "code";
  execution_count: null;
  metadata: Record<string, unknown>;
  outputs: unknown[];
  source: string[];
}

export type JupyterCell = JupyterMarkdownCell | JupyterCodeCell;

export interface JupyterNotebook {
  nbformat: 4;
  nbformat_minor: 5;
  metadata: {
    colab: {
      name: string;
      provenance: unknown[];
      accelerator?: "GPU" | "TPU";
      gpuType?: string;
    };
    kernelspec: {
      name: string;
      display_name: string;
    };
    language_info: {
      name: string;
    };
  };
  cells: JupyterCell[];
}

export type GeminiModelId =
  | "gemini-3.8-flash"
  | "gemini-3.6-flash"
  | "gemini-3.5-flash-lite";

export type ReasoningEffort = "medium" | "high";
export type TargetFramework = "PyTorch" | "JAX" | "NumPy/SciPy";

export interface GenerationOptions {
  model: GeminiModelId;
  reasoningEffort: ReasoningEffort;
  framework: TargetFramework;
  focusNotes: string;
}

export type SafetySeverity = "high" | "medium";

export interface CodeSafetyFinding {
  cellIndex: number;
  sectionTitle: string;
  ruleId: string;
  severity: SafetySeverity;
  message: string;
  matchedText: string;
}

export interface GenerationResult {
  spec: GeneratedNotebookSpec;
  notebook: JupyterNotebook;
  filename: string;
  safetyFindings?: CodeSafetyFinding[];
}

export type GenerationStreamEvent =
  | {
      type: "stage";
      stage: string;
      message: string;
      elapsedMs: number;
    }
  | {
      type: "delta";
      text: string;
    }
  | {
      type: "complete";
      result: GenerationResult;
    }
  | {
      type: "error";
      message: string;
    };
