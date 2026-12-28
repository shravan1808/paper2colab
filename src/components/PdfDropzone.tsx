"use client";

import { useRef, useState } from "react";
import {
  formatFileSize,
  MAX_PDF_SIZE_MB,
  validatePdfFile,
  validatePdfMagicBytes,
} from "@/lib/pdf-validation";

interface PdfDropzoneProps {
  file: File | null;
  onFileSelect: (file: File | null) => void;
  sourceMode?: "pdf" | "arxiv";
  onSourceModeChange?: (mode: "pdf" | "arxiv") => void;
  arxivUrl?: string;
  onArxivUrlChange?: (value: string) => void;
  arxivPaperId?: string | null;
  arxivError?: string | null;
  disabled?: boolean;
}

export function PdfDropzone({
  file,
  onFileSelect,
  sourceMode = "pdf",
  onSourceModeChange,
  arxivUrl = "",
  onArxivUrlChange,
  arxivPaperId = null,
  arxivError = null,
  disabled = false,
}: PdfDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const selectionVersionRef = useRef(0);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCandidateFile = async (candidate: File | undefined) => {
    if (!candidate) return;
    const version = ++selectionVersionRef.current;

    const validation = validatePdfFile({
      name: candidate.name,
      type: candidate.type,
      size: candidate.size,
    });
    if (!validation.valid) {
      setError(validation.error);
      onFileSelect(null);
      return;
    }

    const magicValidation = await validatePdfMagicBytes(candidate);
    if (version !== selectionVersionRef.current) {
      return;
    }
    if (!magicValidation.valid) {
      setError(magicValidation.error);
      onFileSelect(null);
      return;
    }

    setError(null);
    onFileSelect(candidate);
  };

  const handleClear = () => {
    selectionVersionRef.current += 1;
    setError(null);
    onFileSelect(null);
    if (inputRef.current) {
      inputRef.current.value = "";
    }
  };

  const openPicker = () => {
    if (!disabled) {
      inputRef.current?.click();
    }
  };

  return (
    <section
      data-testid="pdf-section"
      className="border border-arc-border bg-arc-surface p-5"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="text-xs font-mono uppercase tracking-wider text-arc-text">
          02 / Research Paper Input
        </span>
        <span className="text-[11px] font-mono text-arc-muted">
          {sourceMode === "pdf" ? `Max ${MAX_PDF_SIZE_MB} MB` : "arxiv.org PDF"}
        </span>
      </div>

      {onSourceModeChange && (
        <div
          role="tablist"
          aria-label="Paper input source"
          className="mb-3 grid grid-cols-2 gap-1 border border-arc-border bg-arc-bg p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={sourceMode === "pdf"}
            data-testid="source-tab-pdf"
            disabled={disabled}
            onClick={() => onSourceModeChange("pdf")}
            className={`px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider transition-colors ${
              sourceMode === "pdf"
                ? "bg-arc-yellow text-arc-bg font-semibold"
                : "text-arc-muted hover:text-arc-text"
            }`}
          >
            Upload PDF
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={sourceMode === "arxiv"}
            data-testid="source-tab-arxiv"
            disabled={disabled}
            onClick={() => onSourceModeChange("arxiv")}
            className={`px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider transition-colors ${
              sourceMode === "arxiv"
                ? "bg-arc-yellow text-arc-bg font-semibold"
                : "text-arc-muted hover:text-arc-text"
            }`}
          >
            arXiv URL / ID
          </button>
        </div>
      )}

      {sourceMode === "arxiv" ? (
        <div className="space-y-3 border border-arc-border bg-arc-bg/70 p-4">
          <label
            htmlFor="arxiv-url-input"
            className="block font-mono text-xs text-arc-muted"
          >
            Paste an arxiv.org URL or paper ID (e.g. 2403.03507v2)
          </label>
          <div className="flex gap-2">
            <input
              id="arxiv-url-input"
              data-testid="arxiv-url-input"
              type="text"
              value={arxivUrl}
              disabled={disabled}
              onChange={(e) => onArxivUrlChange?.(e.target.value)}
              placeholder="https://arxiv.org/abs/2403.03507v2"
              className="min-w-0 flex-1 border border-arc-border bg-arc-bg px-3 py-2 font-mono text-xs text-arc-text placeholder:text-arc-muted/60 focus:border-arc-yellow focus:outline-none disabled:opacity-50"
            />
            {arxivUrl && (
              <button
                type="button"
                data-testid="clear-arxiv-button"
                disabled={disabled}
                onClick={() => onArxivUrlChange?.("")}
                className="shrink-0 border border-arc-border bg-arc-surfaceElevated px-3 py-2 font-mono text-xs text-arc-muted hover:border-arc-magenta hover:text-arc-magenta disabled:opacity-50"
              >
                Clear
              </button>
            )}
          </div>

          {arxivPaperId && !arxivError && (
            <p
              data-testid="arxiv-ready-badge"
              className="font-mono text-xs text-arc-yellow"
            >
              Canonical ID: {arxivPaperId} · Ready to fetch PDF from arxiv.org
            </p>
          )}

          {arxivError && (
            <p
              data-testid="arxiv-error"
              role="alert"
              className="border border-arc-magenta/40 bg-arc-magenta/10 px-3 py-2 font-mono text-xs text-arc-pink"
            >
              {arxivError}
            </p>
          )}
        </div>
      ) : (
        <div
          data-testid="pdf-dropzone"
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (disabled) return;
            void handleCandidateFile(e.dataTransfer.files?.[0]);
          }}
          className={`border border-dashed p-5 transition-colors ${
            isDragging
              ? "border-arc-yellow bg-arc-yellow/5"
              : "border-arc-border bg-arc-bg/70 hover:border-arc-muted"
          }`}
        >
          <input
            ref={inputRef}
            data-testid="pdf-file-input"
            type="file"
            accept=".pdf,application/pdf"
            disabled={disabled}
            onChange={(e) => void handleCandidateFile(e.target.files?.[0])}
            className="sr-only"
          />

          {!file ? (
            <div className="flex flex-col items-center justify-center py-4 text-center">
              <p className="text-sm font-medium text-arc-text">
                Drop a research paper PDF here
              </p>
              <p className="mt-1 text-xs font-mono text-arc-muted">
                ArXiv papers, preprints, or technical reports (.pdf)
              </p>
              <button
                type="button"
                data-testid="select-pdf-button"
                onClick={openPicker}
                disabled={disabled}
                className="mt-4 border border-arc-yellow/60 bg-arc-yellow/10 px-4 py-2 text-xs font-mono uppercase tracking-wider text-arc-yellow transition-colors hover:bg-arc-yellow hover:text-arc-bg disabled:opacity-50"
              >
                Browse PDF
              </button>
            </div>
          ) : (
            <div
              data-testid="pdf-file-meta"
              className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="truncate font-mono text-sm text-arc-yellow">
                  {file.name}
                </p>
                <p className="mt-0.5 font-mono text-xs text-arc-muted">
                  {formatFileSize(file.size)} · Ready for synthesis
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  data-testid="replace-pdf-button"
                  onClick={openPicker}
                  disabled={disabled}
                  className="border border-arc-border bg-arc-surfaceElevated px-3 py-1.5 text-xs font-mono text-arc-text hover:border-arc-yellow hover:text-arc-yellow disabled:opacity-50"
                >
                  Replace
                </button>
                <button
                  type="button"
                  data-testid="clear-pdf-button"
                  onClick={handleClear}
                  disabled={disabled}
                  className="border border-arc-border bg-arc-surfaceElevated px-3 py-1.5 text-xs font-mono text-arc-muted hover:border-arc-magenta hover:text-arc-magenta disabled:opacity-50"
                >
                  Clear
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {error && (
        <p
          data-testid="pdf-error"
          role="alert"
          className="mt-3 border border-arc-magenta/40 bg-arc-magenta/10 px-3 py-2 font-mono text-xs text-arc-pink"
        >
          {error}
        </p>
      )}
    </section>
  );
}
