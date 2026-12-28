"use client";

import { useState } from "react";
import { serializeNotebook, withSafetyDisclaimer } from "@/lib/notebook-builder";
import type { GenerationResult } from "@/types/notebook";

interface ExportActionsProps {
  result: GenerationResult;
}

export function triggerNotebookDownload(result: GenerationResult) {
  const safeNotebook = withSafetyDisclaimer(result.notebook);
  const json = serializeNotebook(safeNotebook);
  const blob = new Blob([json], { type: "application/x-ipynb+json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = result.filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ExportActions({ result }: ExportActionsProps) {
  const [showGistConfig, setShowGistConfig] = useState(false);
  const [githubToken, setGithubToken] = useState("");
  const [isPublishing, setIsPublishing] = useState(false);
  const [colabUrl, setColabUrl] = useState<string | null>(null);
  const [gistError, setGistError] = useState<string | null>(null);
  const [fallbackNotice, setFallbackNotice] = useState(false);

  const handleDownload = () => {
    triggerNotebookDownload(result);
  };

  const handleOpenInColab = async () => {
    setGistError(null);
    setFallbackNotice(false);

    const trimmedToken = githubToken.trim();
    if (trimmedToken) {
      setIsPublishing(true);
      try {
        const res = await fetch("/api/colab-gist", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            githubToken: trimmedToken,
            filename: result.filename,
            description: result.spec.title,
            notebook: withSafetyDisclaimer(result.notebook),
          }),
        });
        const data = (await res.json()) as {
          colabUrl?: string;
          error?: string;
        };
        if (!res.ok || !data.colabUrl) {
          setGistError(data.error ?? "Failed to publish GitHub Gist.");
          return;
        }
        setColabUrl(data.colabUrl);
        window.open(data.colabUrl, "_blank", "noopener,noreferrer");
      } catch (err) {
        setGistError(
          err instanceof Error ? err.message : "Failed to publish Gist."
        );
      } finally {
        setIsPublishing(false);
      }
      return;
    }

    triggerNotebookDownload(result);
    setFallbackNotice(true);
    window.open(
      "https://colab.research.google.com/#create=true",
      "_blank",
      "noopener,noreferrer"
    );
  };

  return (
    <div data-testid="export-actions" className="flex flex-col items-start gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="download-ipynb-button"
          onClick={handleDownload}
          className="border border-arc-yellow bg-arc-yellow px-3.5 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-arc-bg transition-colors hover:bg-arc-yellow/90"
        >
          Download .ipynb
        </button>

        <button
          type="button"
          data-testid="open-colab-button"
          disabled={isPublishing}
          onClick={handleOpenInColab}
          className="border border-arc-magenta bg-arc-magenta/15 px-3.5 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-arc-pink transition-colors hover:bg-arc-magenta hover:text-arc-bg disabled:opacity-50"
        >
          {isPublishing ? "Publishing Gist..." : "Open in Colab"}
        </button>

        <button
          type="button"
          data-testid="toggle-gist-token"
          onClick={() => setShowGistConfig((prev) => !prev)}
          className="border border-arc-border bg-arc-bg px-2.5 py-2 font-mono text-[11px] text-arc-muted hover:border-arc-yellow hover:text-arc-yellow"
        >
          {showGistConfig ? "Hide Gist PAT" : "Gist PAT (Optional)"}
        </button>
      </div>

      {showGistConfig && (
        <div className="w-full max-w-sm border border-arc-border bg-arc-bg p-3">
          <label
            htmlFor="github-pat-input"
            className="block font-mono text-[11px] text-arc-muted"
          >
            Optional GitHub PAT (gist scope) for 1-click Colab URL:
          </label>
          <input
            id="github-pat-input"
            data-testid="github-token-input"
            type="password"
            value={githubToken}
            onChange={(e) => setGithubToken(e.target.value)}
            placeholder="ghp_..."
            autoComplete="off"
            className="mt-1.5 w-full border border-arc-border bg-arc-surface px-2.5 py-1.5 font-mono text-xs text-arc-text focus:border-arc-magenta focus:outline-none"
          />
        </div>
      )}

      {colabUrl && (
        <a
          data-testid="colab-direct-link"
          href={colabUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="border border-arc-yellow/50 bg-arc-yellow/10 px-3 py-1.5 font-mono text-xs text-arc-yellow underline"
        >
          Open Published Gist in Google Colab ↗
        </a>
      )}

      {fallbackNotice && (
        <p
          data-testid="colab-launch-notice"
          className="max-w-xl border border-arc-border bg-arc-bg px-3 py-2 text-left font-mono text-[11px] text-arc-muted"
        >
          Downloaded <span className="text-arc-yellow">{result.filename}</span>{" "}
          and opened Google Colab. In Colab, choose{" "}
          <span className="text-arc-text">File → Upload notebook</span> (or add
          an optional GitHub Gist PAT above for direct 1-click links).
        </p>
      )}

      {gistError && (
        <p
          data-testid="gist-error"
          role="alert"
          className="border border-arc-magenta/40 bg-arc-magenta/10 px-3 py-1.5 font-mono text-xs text-arc-pink"
        >
          {gistError}
        </p>
      )}
    </div>
  );
}
