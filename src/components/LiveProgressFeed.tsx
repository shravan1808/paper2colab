"use client";

import type { GeneratorStatus, StageLogEntry } from "@/hooks/useNotebookGenerator";

interface LiveProgressFeedProps {
  status: GeneratorStatus;
  stages: StageLogEntry[];
  liveCommentary: string;
  elapsedMs: number;
  error: string | null;
  onCancel: () => void;
}

const ENGAGING_HINTS = [
  "Mapping paper equations to tensor shapes and module boundaries...",
  "Designing realistic synthetic data preserving the paper's domain structure...",
  "Adding invariant checks, gradient assertions, and ablation experiments...",
];

export function LiveProgressFeed({
  status,
  stages,
  liveCommentary,
  elapsedMs,
  error,
  onCancel,
}: LiveProgressFeedProps) {
  if (status === "idle") {
    return null;
  }

  const seconds = (elapsedMs / 1000).toFixed(1);
  const hintIndex = Math.floor(elapsedMs / 4000) % ENGAGING_HINTS.length;

  return (
    <section
      data-testid="live-progress-feed"
      className="border border-arc-border bg-arc-surface p-5"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-arc-border pb-3">
        <div className="flex items-center gap-2.5">
          {status === "generating" ? (
            <span
              data-testid="progress-spinner"
              aria-label="Synthesizing"
              className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-arc-yellow border-t-transparent"
            />
          ) : (
            <span
              className={`inline-block h-2.5 w-2.5 ${
                status === "complete" ? "bg-arc-yellow" : "bg-arc-magenta"
              }`}
            />
          )}
          <h3 className="font-mono text-xs uppercase tracking-widest text-arc-text">
            {status === "generating"
              ? "Synthesizing Colab Replication Tutorial"
              : status === "complete"
                ? "Synthesis Complete"
                : status === "cancelled"
                  ? "Generation Cancelled"
                  : "Synthesis Interrupted"}
          </h3>
        </div>

        <div className="flex items-center gap-3">
          <span
            data-testid="progress-elapsed"
            className="font-mono text-xs text-arc-yellow"
          >
            {seconds}s
          </span>
          {status === "generating" && (
            <button
              type="button"
              data-testid="cancel-generation-button"
              onClick={onCancel}
              className="border border-arc-border bg-arc-bg px-2.5 py-1 font-mono text-[11px] text-arc-muted hover:border-arc-magenta hover:text-arc-magenta"
            >
              Cancel
            </button>
          )}
        </div>
      </div>

      <ol className="space-y-2">
        {stages.map((entry, idx) => (
          <li
            key={`${entry.stage}-${idx}`}
            className="flex items-start justify-between gap-3 font-mono text-xs"
          >
            <span className="text-arc-text">
              <span className="mr-2 text-arc-yellow">
                [{String(idx + 1).padStart(2, "0")}]
              </span>
              {entry.message}
            </span>
            <span className="shrink-0 text-arc-muted">
              {(entry.elapsedMs / 1000).toFixed(1)}s
            </span>
          </li>
        ))}
      </ol>

      <div className="mt-4 border border-arc-border bg-arc-bg p-3.5">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="font-mono text-[11px] uppercase tracking-wider text-arc-magenta">
            Gemini Live Thinking Stream
          </span>
          {status === "generating" && (
            <span className="font-mono text-[11px] text-arc-muted">
              Streaming...
            </span>
          )}
        </div>
        <p className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-arc-text">
          {liveCommentary ||
            (status === "generating"
              ? ENGAGING_HINTS[hintIndex]
              : "No reasoning summary emitted.")}
        </p>
      </div>

      {error && (
        <div
          data-testid="generation-error"
          role="alert"
          className="mt-4 border border-arc-magenta/50 bg-arc-magenta/10 px-3.5 py-2.5 font-mono text-xs text-arc-pink"
        >
          {error}
        </div>
      )}
    </section>
  );
}
