"use client";

import type {
  GeminiModelId,
  GenerationOptions as GenerationOptionsType,
  ReasoningEffort,
  TargetFramework,
} from "@/types/notebook";

interface GenerationOptionsProps {
  value: GenerationOptionsType;
  onChange: (next: GenerationOptionsType) => void;
  disabled?: boolean;
}

const GEMINI_MODELS: { id: GeminiModelId; label: string; hint: string }[] = [
  {
    id: "gemini-3.8-flash",
    label: "3.8 Flash",
    hint: "Free tier · Recommended",
  },
  {
    id: "gemini-3.6-flash",
    label: "3.6 Flash",
    hint: "Free tier · Balanced",
  },
  {
    id: "gemini-3.5-flash-lite",
    label: "3.5 Flash-Lite",
    hint: "Free tier · High quota",
  },
];

const EFFORT_OPTIONS: { id: ReasoningEffort; label: string; hint: string }[] = [
  { id: "high", label: "High", hint: "Deep derivations & ablations" },
  { id: "medium", label: "Medium", hint: "Faster synthesis" },
];

const FRAMEWORK_OPTIONS: TargetFramework[] = ["PyTorch", "JAX", "NumPy/SciPy"];

export function GenerationOptions({
  value,
  onChange,
  disabled = false,
}: GenerationOptionsProps) {
  return (
    <section
      data-testid="generation-options"
      className="border border-arc-border bg-arc-surface p-5"
    >
      <div className="mb-3 flex items-center justify-between">
        <span className="text-xs font-mono uppercase tracking-wider text-arc-text">
          03 / Synthesis Controls
        </span>
        <span className="text-[11px] font-mono text-arc-muted">
          Realistic Synthetic Data
        </span>
      </div>

      <div className="space-y-4">
        <div>
          <p className="mb-1.5 font-mono text-[11px] uppercase tracking-wider text-arc-muted">
            Gemini Free-Tier Model (Auto-Fallback)
          </p>
          <div className="grid grid-cols-3 gap-2">
            {GEMINI_MODELS.map((m) => {
              const active = value.model === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  data-testid={`model-${m.id}`}
                  disabled={disabled}
                  onClick={() => onChange({ ...value, model: m.id })}
                  className={`border px-2.5 py-2 text-left transition-colors disabled:opacity-50 ${
                    active
                      ? "border-arc-yellow bg-arc-yellow/10 text-arc-yellow"
                      : "border-arc-border bg-arc-bg text-arc-muted hover:border-arc-muted hover:text-arc-text"
                  }`}
                >
                  <div className="font-mono text-xs font-semibold">
                    {m.label}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] opacity-80">
                    {m.hint}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="mb-1.5 font-mono text-[11px] uppercase tracking-wider text-arc-muted">
            Gemini Thinking Level
          </p>
          <div className="grid grid-cols-2 gap-2">
            {EFFORT_OPTIONS.map((opt) => {
              const active = value.reasoningEffort === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`effort-${opt.id}`}
                  disabled={disabled}
                  onClick={() =>
                    onChange({ ...value, reasoningEffort: opt.id })
                  }
                  className={`border px-3 py-2 text-left transition-colors disabled:opacity-50 ${
                    active
                      ? "border-arc-yellow bg-arc-yellow/10 text-arc-yellow"
                      : "border-arc-border bg-arc-bg text-arc-muted hover:border-arc-muted hover:text-arc-text"
                  }`}
                >
                  <div className="font-mono text-xs font-semibold">
                    {opt.label}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] opacity-80">
                    {opt.hint}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="mb-1.5 font-mono text-[11px] uppercase tracking-wider text-arc-muted">
            Target Implementation Stack
          </p>
          <div className="grid grid-cols-3 gap-2">
            {FRAMEWORK_OPTIONS.map((fw) => {
              const active = value.framework === fw;
              return (
                <button
                  key={fw}
                  type="button"
                  data-testid={`framework-${fw}`}
                  disabled={disabled}
                  onClick={() => onChange({ ...value, framework: fw })}
                  className={`border px-2.5 py-2 font-mono text-xs transition-colors disabled:opacity-50 ${
                    active
                      ? "border-arc-magenta bg-arc-magenta/15 text-arc-pink"
                      : "border-arc-border bg-arc-bg text-arc-muted hover:border-arc-muted hover:text-arc-text"
                  }`}
                >
                  {fw}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label
            htmlFor="focus-notes"
            className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-arc-muted"
          >
            Researcher Focus Notes (Optional)
          </label>
          <textarea
            id="focus-notes"
            data-testid="focus-notes-input"
            rows={2}
            disabled={disabled}
            value={value.focusNotes}
            onChange={(e) =>
              onChange({ ...value, focusNotes: e.target.value })
            }
            placeholder="e.g. Emphasize Algorithm 2, custom gradient step, and realistic regime-switching synthetic benchmark..."
            className="w-full resize-none border border-arc-border bg-arc-bg px-3 py-2 font-mono text-xs text-arc-text placeholder:text-arc-muted/50 focus:border-arc-yellow focus:outline-none disabled:opacity-50"
          />
        </div>
      </div>
    </section>
  );
}
