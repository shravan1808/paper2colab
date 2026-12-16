"use client";

import { useState } from "react";
import type { CodeSafetyFinding, NotebookCellType } from "@/types/notebook";

interface NotebookCellProps {
  index: number;
  cellType: NotebookCellType;
  source: string;
  safetyFindings?: CodeSafetyFinding[];
}

function renderMarkdownBlocks(source: string) {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let idx = 0;

  while (idx < lines.length) {
    const line = lines[idx];

    if (line.startsWith("```")) {
      const codeLines: string[] = [];
      idx += 1;
      while (idx < lines.length && !lines[idx].startsWith("```")) {
        codeLines.push(lines[idx]);
        idx += 1;
      }
      blocks.push(
        <pre
          key={`code-${idx}`}
          className="my-2 overflow-x-auto border border-arc-border bg-arc-bg p-3 font-mono text-xs text-arc-text"
        >
          <code>{codeLines.join("\n")}</code>
        </pre>
      );
      idx += 1;
      continue;
    }

    if (line.startsWith("### ")) {
      blocks.push(
        <h4
          key={`h3-${idx}`}
          className="mt-3 mb-1.5 text-sm font-semibold text-arc-yellow"
        >
          {line.slice(4)}
        </h4>
      );
    } else if (line.startsWith("## ")) {
      blocks.push(
        <h3
          key={`h2-${idx}`}
          className="mt-3 mb-1.5 text-base font-semibold text-arc-text"
        >
          {line.slice(3)}
        </h3>
      );
    } else if (line.startsWith("# ")) {
      blocks.push(
        <h2
          key={`h1-${idx}`}
          className="mt-2 mb-2 text-lg font-semibold text-arc-text"
        >
          {line.slice(2)}
        </h2>
      );
    } else if (line.startsWith("- ") || line.startsWith("* ")) {
      blocks.push(
        <li
          key={`li-${idx}`}
          className="ml-4 list-disc text-sm leading-relaxed text-arc-text/90"
        >
          {line.slice(2)}
        </li>
      );
    } else if (line.trim() === "") {
      blocks.push(<div key={`sp-${idx}`} className="h-2" />);
    } else {
      blocks.push(
        <p key={`p-${idx}`} className="text-sm leading-relaxed text-arc-text/90">
          {line}
        </p>
      );
    }

    idx += 1;
  }

  return blocks;
}

export function NotebookCell({
  index,
  cellType,
  source,
  safetyFindings = [],
}: NotebookCellProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(source);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  const isCode = cellType === "code";
  const hasWarnings = safetyFindings.length > 0;

  return (
    <article
      data-testid="notebook-cell"
      className={`border ${
        hasWarnings
          ? "border-arc-magenta/60 bg-arc-bg"
          : isCode
            ? "border-arc-border bg-arc-bg"
            : "border-arc-border/70 bg-arc-surfaceElevated/60"
      }`}
    >
      <div className="flex items-center justify-between border-b border-arc-border/80 px-3.5 py-2">
        <div className="flex items-center gap-2">
          <span
            className={`px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider ${
              isCode
                ? "border border-arc-yellow/40 bg-arc-yellow/10 text-arc-yellow"
                : "border border-arc-magenta/40 bg-arc-magenta/10 text-arc-magenta"
            }`}
          >
            {isCode ? `Code [${index}]` : `Markdown [${index}]`}
          </span>

          {hasWarnings && (
            <span
              data-testid="cell-safety-badge"
              className="border border-arc-magenta/60 bg-arc-magenta/15 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-arc-pink"
            >
              Review ({safetyFindings.length})
            </span>
          )}
        </div>

        <button
          type="button"
          data-testid="copy-cell-button"
          onClick={handleCopy}
          className="border border-arc-border bg-arc-surface px-2.5 py-0.5 font-mono text-[11px] text-arc-muted transition-colors hover:border-arc-yellow hover:text-arc-yellow"
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>

      {hasWarnings && (
        <div
          data-testid="cell-safety-details"
          role="alert"
          className="border-b border-arc-magenta/40 bg-arc-magenta/10 px-4 py-2.5 font-mono text-xs text-arc-pink"
        >
          {safetyFindings.map((finding, idx) => (
            <p key={`${finding.ruleId}-${idx}`}>
              [{finding.severity.toUpperCase()}] {finding.message} (
              <code>{finding.matchedText}</code>)
            </p>
          ))}
        </div>
      )}

      {isCode ? (
        <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-arc-text">
          <code>{source}</code>
        </pre>
      ) : (
        <div className="p-4">{renderMarkdownBlocks(source)}</div>
      )}
    </article>
  );
}
