"use client";

import { BrandLogo } from "@/components/BrandLogo";

export function HeaderBar() {
  return (
    <header
      data-testid="header-bar"
      className="border-b border-arc-border bg-arc-surface/95 backdrop-blur-sm"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-6 py-5 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          <BrandLogo />
          <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              data-testid="accent-primary-badge"
              className="inline-flex items-center border border-arc-yellow/40 bg-arc-yellow/10 px-2.5 py-0.5 text-[11px] font-mono uppercase tracking-widest text-arc-yellow"
            >
              ARC-INSPIRED RESEARCH WORKBENCH
            </span>
            <span
              data-testid="accent-secondary-badge"
              className="inline-flex items-center border border-arc-magenta/40 bg-arc-magenta/10 px-2.5 py-0.5 text-[11px] font-mono uppercase tracking-widest text-arc-magenta"
            >
              GEMINI REASONING ENGINE
            </span>
          </div>
          <div className="flex items-baseline gap-3">
            <h1
              data-testid="hero-title"
              className="text-2xl font-semibold tracking-tight text-arc-text md:text-3xl"
            >
              Paper2Colab
            </h1>
            <span className="hidden text-xs font-mono text-arc-muted sm:inline">
              PDF Research Paper → Google Colab Replication Tutorial
            </span>
          </div>
          </div>
        </div>

        <div
          data-testid="mono-sample"
          className="border border-arc-border bg-arc-bg px-3.5 py-2 font-mono text-xs text-arc-muted"
        >
          <span className="text-arc-yellow">$</span> paper2colab --model
          gemini-3.8-flash --output tutorial.ipynb
        </div>
      </div>
    </header>
  );
}
