"use client";

import { useState } from "react";
import { HeaderBar } from "@/components/HeaderBar";
import { ApiKeyInput, validateOpenAiKeyFormat } from "@/components/ApiKeyInput";
import { PdfDropzone } from "@/components/PdfDropzone";
import { LiveProgressFeed } from "@/components/LiveProgressFeed";
import { useNotebookGenerator } from "@/hooks/useNotebookGenerator";
import type { GenerationOptions } from "@/types/notebook";

const DEFAULT_OPTIONS: GenerationOptions = {
  reasoningEffort: "high",
  framework: "PyTorch",
  focusNotes: "",
};

export default function HomePage() {
  const [apiKey, setApiKey] = useState("");
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [options] = useState<GenerationOptions>(DEFAULT_OPTIONS);

  const {
    status,
    stages,
    liveCommentary,
    elapsedMs,
    error,
    result,
    generate,
    cancel,
  } = useNotebookGenerator();

  const keyValid = validateOpenAiKeyFormat(apiKey).isValid;
  const canGenerate = keyValid && Boolean(pdfFile) && status !== "generating";

  const handleGenerate = () => {
    if (!pdfFile || !keyValid) return;
    void generate({ apiKey, file: pdfFile, options });
  };

  return (
    <div
      data-testid="app-shell"
      className="min-h-screen arc-grid-bg flex flex-col"
    >
      <HeaderBar />

      <main className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-6 px-6 py-8 lg:grid-cols-12">
        <div className="flex flex-col gap-5 lg:col-span-5">
          <ApiKeyInput value={apiKey} onChange={setApiKey} />
          <PdfDropzone
            file={pdfFile}
            onFileSelect={setPdfFile}
            disabled={status === "generating"}
          />

          <button
            type="button"
            data-testid="generate-button"
            disabled={!canGenerate}
            onClick={handleGenerate}
            className="w-full border border-arc-yellow bg-arc-yellow px-5 py-3.5 font-mono text-xs font-semibold uppercase tracking-widest text-arc-bg transition-colors hover:bg-arc-yellow/90 disabled:cursor-not-allowed disabled:border-arc-border disabled:bg-arc-surfaceElevated disabled:text-arc-muted"
          >
            {status === "generating"
              ? "Synthesizing Colab Notebook..."
              : "Generate Colab Tutorial (.ipynb)"}
          </button>
        </div>

        <div className="flex flex-col gap-5 lg:col-span-7">
          <LiveProgressFeed
            status={status}
            stages={stages}
            liveCommentary={liveCommentary}
            elapsedMs={elapsedMs}
            error={error}
            onCancel={cancel}
          />

          {!result && status === "idle" && (
            <section className="flex min-h-[340px] flex-col justify-between border border-arc-border bg-arc-surface/80 p-6">
              <div>
                <span className="inline-block border border-arc-border bg-arc-bg px-2.5 py-1 font-mono text-[11px] uppercase tracking-widest text-arc-yellow">
                  Replication Output Canvas
                </span>
                <h2 className="mt-4 text-xl font-semibold text-arc-text">
                  Notebook Preview &amp; Synthesis Stream
                </h2>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-arc-muted">
                  Enter your OpenAI API key and upload a paper PDF to synthesize
                  a structured, Colab-ready replication tutorial with realistic
                  synthetic data pipelines.
                </p>
              </div>

              <div className="border-t border-arc-border pt-4 font-mono text-xs text-arc-muted">
                Status:{" "}
                {pdfFile
                  ? `Loaded ${pdfFile.name}`
                  : "Ready for API key and PDF input"}
              </div>
            </section>
          )}

          {result && (
            <section
              data-testid="generation-summary-ready"
              className="border border-arc-yellow/40 bg-arc-surface p-6"
            >
              <p className="font-mono text-xs uppercase tracking-wider text-arc-yellow">
                Notebook Ready: {result.filename}
              </p>
              <h2 className="mt-2 text-lg font-semibold text-arc-text">
                {result.spec.title}
              </h2>
              <p className="mt-1 text-sm text-arc-muted">
                {result.spec.summary}
              </p>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
