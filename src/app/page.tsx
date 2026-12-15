export default function HomePage() {
  return (
    <main
      data-testid="app-shell"
      className="min-h-screen arc-grid-bg flex flex-col items-center justify-center px-6 py-16"
    >
      <div className="w-full max-w-4xl border border-arc-border bg-arc-surface/95 p-8 md:p-12">
        <div className="flex flex-wrap items-center gap-3 mb-6">
          <span
            data-testid="accent-primary-badge"
            className="inline-flex items-center border border-arc-yellow/40 bg-arc-yellow/10 px-3 py-1 text-xs font-mono uppercase tracking-widest text-arc-yellow"
          >
            ARC-INSPIRED RESEARCH WORKBENCH
          </span>
          <span
            data-testid="accent-secondary-badge"
            className="inline-flex items-center border border-arc-magenta/40 bg-arc-magenta/10 px-3 py-1 text-xs font-mono uppercase tracking-widest text-arc-magenta"
          >
            GPT-5.4 ENGINE
          </span>
        </div>

        <h1
          data-testid="hero-title"
          className="text-3xl md:text-5xl font-semibold tracking-tight text-arc-text mb-4"
        >
          Paper2Colab
        </h1>

        <p className="text-base md:text-lg text-arc-muted max-w-2xl leading-relaxed mb-8">
          Transform research paper PDFs into deeply structured, runnable Google
          Colab replication notebooks with realistic synthetic data pipelines.
        </p>

        <div
          data-testid="mono-sample"
          className="border border-arc-border bg-arc-bg px-4 py-3 font-mono text-sm text-arc-text"
        >
          $ paper2colab --model gpt-5.4 --output tutorial.ipynb
        </div>
      </div>
    </main>
  );
}
