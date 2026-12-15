"use client";

import type { NotebookSectionSpec } from "@/types/notebook";

interface SectionOutlineProps {
  sections: NotebookSectionSpec[];
}

export function SectionOutline({ sections }: SectionOutlineProps) {
  if (sections.length === 0) return null;

  return (
    <nav
      data-testid="section-outline"
      aria-label="Notebook sections"
      className="sticky top-0 z-10 border-b border-arc-border bg-arc-surface/95 px-5 py-3 backdrop-blur-sm"
    >
      <div className="mb-2 flex items-center justify-between">
        <span className="font-mono text-[10px] uppercase tracking-widest text-arc-muted">
          Section Outline
        </span>
        <span className="font-mono text-[10px] text-arc-muted">
          Jump to section
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {sections.map((section, idx) => (
          <a
            key={`outline-${idx}`}
            data-testid="section-jump-link"
            href={`#nb-section-${idx}`}
            className="border border-arc-border bg-arc-bg px-2.5 py-1 font-mono text-[11px] text-arc-text transition-colors hover:border-arc-yellow hover:text-arc-yellow"
          >
            {section.title}
          </a>
        ))}
      </div>
    </nav>
  );
}
