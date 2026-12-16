import type {
  CodeSafetyFinding,
  GeneratedNotebookSpec,
  SafetySeverity,
} from "@/types/notebook";

interface CodeSafetyRule {
  ruleId: string;
  severity: SafetySeverity;
  pattern: RegExp;
  message: string;
}

const SAFETY_RULES: CodeSafetyRule[] = [
  {
    ruleId: "bash-cell-magic",
    severity: "high",
    pattern: /^\s*%%(?:bash|sh|script)\b/m,
    message: "Shell cell magic (%%bash / %%sh) executes arbitrary OS commands.",
  },
  {
    ruleId: "remote-fetch-cli",
    severity: "high",
    pattern: /\b(?:curl|wget)\b/i,
    message: "Downloads external content via curl/wget.",
  },
  {
    ruleId: "os-system",
    severity: "high",
    pattern: /\bos\.(?:system|popen|execv?|spawnv?)\s*\(/,
    message: "Executes OS commands via os.system/popen/exec.",
  },
  {
    ruleId: "subprocess-call",
    severity: "high",
    pattern: /\bsubprocess\.(?:run|Popen|call|check_output|check_call)\s*\(/,
    message: "Spawns OS subprocesses via Python subprocess module.",
  },
  {
    ruleId: "dynamic-eval-exec",
    severity: "medium",
    pattern: /(?<![.\w])(?:eval|exec)\s*\(/,
    message: "Evaluates dynamic code strings via eval() or exec().",
  },
  {
    ruleId: "pip-url-install",
    severity: "high",
    pattern: /^\s*!?\s*pip3?\s+install\b[^\n]*(?:https?:\/\/|git\+)/im,
    message: "Installs packages from an arbitrary URL or git repository.",
  },
  {
    ruleId: "shell-escape",
    severity: "medium",
    pattern: /^\s*!(?!pip3?\s+install\b).+/m,
    message: "Colab shell escape (!) runs commands outside the Python runtime.",
  },
];

/**
 * Scans generated Python code cells for risky shell, subprocess, or network patterns.
 */
export function scanGeneratedCodeCells(
  spec: GeneratedNotebookSpec
): CodeSafetyFinding[] {
  const findings: CodeSafetyFinding[] = [];
  let cellIndex = 0;

  for (const section of spec.sections) {
    for (const cell of section.cells) {
      cellIndex += 1;
      if (cell.cellType !== "code") {
        continue;
      }

      for (const rule of SAFETY_RULES) {
        const match = rule.pattern.exec(cell.source);
        if (match) {
          findings.push({
            cellIndex,
            sectionTitle: section.title,
            ruleId: rule.ruleId,
            severity: rule.severity,
            message: rule.message,
            matchedText: match[0].trim().slice(0, 80),
          });
        }
      }
    }
  }

  return findings;
}
