"use client";

import { useState } from "react";
import { HeaderBar } from "@/components/HeaderBar";
import { ApiKeyInput } from "@/components/ApiKeyInput";

export default function HomePage() {
  const [apiKey, setApiKey] = useState("");

  return (
    <div
      data-testid="app-shell"
      className="min-h-screen arc-grid-bg flex flex-col"
    >
      <HeaderBar />

      <main className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-6 px-6 py-8 lg:grid-cols-12">
        <div className="flex flex-col gap-5 lg:col-span-5">
          <ApiKeyInput value={apiKey} onChange={setApiKey} />

          <section className="border border-arc-border bg-arc-surface/70 p-5">
            <p className="text-xs font-mono uppercase tracking-wider text-arc-muted">
              02 / Research Paper PDF
            </p>
            <p className="mt-2 text-sm text-arc-muted">
              PDF ingestion dropzone and researcher synthesis controls will
              attach here.
            </p>
          </section>
        </div>

        <div className="flex flex-col gap-5 lg:col-span-7">
          <section className="flex min-h-[420px] flex-col justify-between border border-arc-border bg-arc-surface/80 p-6">
            <div>
              <span className="inline-block border border-arc-border bg-arc-bg px-2.5 py-1 font-mono text-[11px] uppercase tracking-widest text-arc-yellow">
                Replication Output Canvas
              </span>
              <h2 className="mt-4 text-xl font-semibold text-arc-text">
                Notebook Preview &amp; Synthesis Stream
              </h2>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-arc-muted">
                Enter your OpenAI API key and upload a paper PDF to synthesize a
                structured, Colab-ready replication tutorial with realistic
                synthetic data pipelines.
              </p>
            </div>

            <div className="border-t border-arc-border pt-4 font-mono text-xs text-arc-muted">
              Status: Ready for API key and PDF input
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
