"use client";

import katex from "katex";
import { useEffect, useRef, useState } from "react";
import {
  parseMarkdownBlocks,
  tokenizeInlineContent,
} from "@/lib/markdown-math";
import type { CodeSafetyFinding, NotebookCellType } from "@/types/notebook";

interface NotebookCellProps {
  index: number;
  cellType: NotebookCellType;
  source: string;
  safetyFindings?: CodeSafetyFinding[];
}

function MathExpression({
  expr,
  displayMode,
}: {
  expr: string;
  displayMode: boolean;
}) {
  const containerRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    try {
      katex.render(expr, el, {
        displayMode,
        trust: false,
        strict: false,
        throwOnError: false,
      });
    } catch {
      el.textContent = expr;
    }
  }, [expr, displayMode]);

  return (
    <span
      ref={containerRef}
      className={displayMode ? "block w-full" : "inline-block align-baseline"}
    >
      {expr}
    </span>
  );
}

function renderInlineTokens(text: string, keyPrefix: string) {
  const tokens = tokenizeInlineContent(text);
  return tokens.map((token, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (token.type === "inline-code") {
      return (
        <code
          key={key}
          className="border border-arc-border bg-arc-bg px-1.5 py-0.5 font-mono text-xs text-arc-yellow"
        >
          {token.value}
        </code>
      );
    }
    if (token.type === "inline-math") {
      return <MathExpression key={key} expr={token.value} displayMode={false} />;
    }
    return <span key={key}>{token.value}</span>;
  });
}

function renderMarkdownBlocks(source: string) {
  const blocks = parseMarkdownBlocks(source);

  return blocks.map((block, idx) => {
    const key = `md-${idx}`;
    if (block.type === "code-block") {
      return (
        <pre
          key={key}
          className="my-2 overflow-x-auto border border-arc-border bg-arc-bg p-3 font-mono text-xs text-arc-text"
        >
          <code>{block.value}</code>
        </pre>
      );
    }
    if (block.type === "display-math") {
      return (
        <div
          key={key}
          className="my-2 border border-arc-border/70 bg-arc-bg/60 px-3 py-1.5"
        >
          <MathExpression expr={block.value} displayMode={true} />
        </div>
      );
    }
    if (block.type === "heading") {
      if (block.level === 3) {
        return (
          <h4
            key={key}
            className="mt-3 mb-1.5 text-sm font-semibold text-arc-yellow"
          >
            {renderInlineTokens(block.value, key)}
          </h4>
        );
      }
      if (block.level === 2) {
        return (
          <h3
            key={key}
            className="mt-3 mb-1.5 text-base font-semibold text-arc-text"
          >
            {renderInlineTokens(block.value, key)}
          </h3>
        );
      }
      return (
        <h2 key={key} className="mt-2 mb-2 text-lg font-semibold text-arc-text">
          {renderInlineTokens(block.value, key)}
        </h2>
      );
    }
    if (block.type === "list-item") {
      return (
        <li
          key={key}
          className="ml-4 list-disc text-sm leading-relaxed text-arc-text/90"
        >
          {renderInlineTokens(block.value, key)}
        </li>
      );
    }
    if (block.type === "spacer") {
      return <div key={key} className="h-2" />;
    }
    return (
      <p key={key} className="text-sm leading-relaxed text-arc-text/90">
        {renderInlineTokens(block.value, key)}
      </p>
    );
  });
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
