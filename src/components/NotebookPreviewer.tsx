"use client";

import { NotebookCell } from "@/components/NotebookCell";
import { SectionOutline } from "@/components/SectionOutline";
import { scanGeneratedCodeCells } from "@/lib/code-safety";
import type { CodeSafetyFinding, GenerationResult } from "@/types/notebook";

interface NotebookPreviewerProps {
  result: GenerationResult;
  headerActions?: React.ReactNode;
}

export function NotebookPreviewer({
  result,
  headerActions,
}: NotebookPreviewerProps) {
  const { spec, filename } = result;
  const totalCells = spec.sections.reduce(
    (sum, section) => sum + section.cells.length,
    0
  );
  const safetyFindings =
    result.safetyFindings ?? scanGeneratedCodeCells(spec);
  const findingsByCell = new Map<number, CodeSafetyFinding[]>();
  for (const finding of safetyFindings) {
    const existing = findingsByCell.get(finding.cellIndex) ?? [];
    existing.push(finding);
    findingsByCell.set(finding.cellIndex, existing);
  }
  const flaggedCells = Array.from(findingsByCell.keys()).sort((a, b) => a - b);

  let runningIndex = 0;

  return (
    <section
      data-testid="notebook-previewer"
      className="min-w-0 border border-arc-border bg-arc-surface"
    >
      <div className="border-b border-arc-border p-5">
        <div className="flex flex-col gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="border border-arc-yellow/40 bg-arc-yellow/10 px-2 py-0.5 font-mono text-[11px] text-arc-yellow">
                {filename}
              </span>
              <span className="border border-arc-border bg-arc-bg px-2 py-0.5 font-mono text-[11px] text-arc-muted">
                {spec.sections.length} sections · {totalCells} cells · nbformat
                v4.5
              </span>
            </div>
            <h2 className="mt-3 text-xl font-semibold text-arc-text">
              {spec.title}
            </h2>
            <p className="mt-1 text-xs font-mono text-arc-magenta">
              Paper: {spec.paperTitle}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-arc-muted">
              {spec.summary}
            </p>
          </div>

          {headerActions && (
            <div className="flex justify-start border-t border-arc-border/70 pt-3">
              {headerActions}
            </div>
          )}
        </div>
      </div>

      <SectionOutline sections={spec.sections} />

      {safetyFindings.length > 0 && (
        <div
          data-testid="safety-warning-banner"
          role="alert"
          className="border-b border-arc-magenta/50 bg-arc-magenta/10 px-5 py-3 font-mono text-xs text-arc-pink"
        >
          Safety Check: Flagged {safetyFindings.length} potentially risky code{" "}
          {safetyFindings.length === 1 ? "pattern" : "patterns"} in{" "}
          {flaggedCells.map((idx) => `Code [${idx}]`).join(", ")}. Review
          flagged cells carefully before running in Google Colab.
        </div>
      )}

      <div className="space-y-6 p-5">
        {spec.sections.map((section, sectionIdx) => {
          const sectionId = `nb-section-${sectionIdx}`;
          return (
            <div
              key={sectionId}
              id={sectionId}
              className="scroll-mt-24 space-y-3"
            >
              <div className="flex items-center justify-between border-b border-arc-border pb-2">
                <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-arc-yellow">
                  {section.title}
                </h3>
                <span className="shrink-0 font-mono text-[11px] text-arc-muted">
                  {section.cells.length}{" "}
                  {section.cells.length === 1 ? "cell" : "cells"}
                </span>
              </div>

              <div className="space-y-3">
                {section.cells.map((cell, cellIdx) => {
                  runningIndex += 1;
                  return (
                    <NotebookCell
                      key={`${sectionId}-cell-${cellIdx}`}
                      index={runningIndex}
                      cellType={cell.cellType}
                      source={cell.source}
                      safetyFindings={findingsByCell.get(runningIndex)}
                    />
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
