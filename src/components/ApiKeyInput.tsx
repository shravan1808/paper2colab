"use client";

import { useEffect, useState } from "react";

const STORAGE_KEY = "paper2colab_gemini_key";
const REMEMBER_FLAG_KEY = "paper2colab_remember_gemini_key";

export function validateGeminiKeyFormat(key: string): {
  isValid: boolean;
  message: string;
} {
  const trimmed = key.trim();
  if (!trimmed) {
    return {
      isValid: false,
      message: "Enter your Gemini API key (must start with AIza)",
    };
  }
  if (!trimmed.startsWith("AIza") || trimmed.length < 20) {
    return {
      isValid: false,
      message:
        "Invalid format: Gemini API keys must start with AIza and be at least 20 characters",
    };
  }
  return {
    isValid: true,
    message: "Valid format — used per-request and never stored on server",
  };
}

interface ApiKeyInputProps {
  value: string;
  onChange: (nextKey: string) => void;
}

export function ApiKeyInput({ value, onChange }: ApiKeyInputProps) {
  const [showKey, setShowKey] = useState(false);
  const [rememberInSession, setRememberInSession] = useState(false);

  useEffect(() => {
    try {
      const shouldRemember =
        window.sessionStorage.getItem(REMEMBER_FLAG_KEY) === "true";
      if (shouldRemember) {
        setRememberInSession(true);
        const saved = window.sessionStorage.getItem(STORAGE_KEY) ?? "";
        if (saved) {
          onChange(saved);
        }
      }
    } catch {
      // Ignore storage access errors in restricted browser contexts
    }
    // Only hydrate once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleKeyChange = (next: string) => {
    onChange(next);
    if (rememberInSession) {
      try {
        window.sessionStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Ignore storage errors
      }
    }
  };

  const handleToggleRemember = (checked: boolean) => {
    setRememberInSession(checked);
    try {
      if (checked) {
        window.sessionStorage.setItem(REMEMBER_FLAG_KEY, "true");
        window.sessionStorage.setItem(STORAGE_KEY, value);
      } else {
        window.sessionStorage.removeItem(REMEMBER_FLAG_KEY);
        window.sessionStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  };

  const handleClear = () => {
    onChange("");
    try {
      window.sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  const validation = validateGeminiKeyFormat(value);

  return (
    <section
      data-testid="api-key-section"
      className="border border-arc-border bg-arc-surface p-5"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <label
          htmlFor="gemini-api-key"
          className="text-xs font-mono uppercase tracking-wider text-arc-text"
        >
          01 / Gemini API Key
        </label>
        <span className="text-[11px] font-mono text-arc-muted">
          Google AI Studio
        </span>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id="gemini-api-key"
          data-testid="gemini-key-input"
          type={showKey ? "text" : "password"}
          value={value}
          onChange={(e) => handleKeyChange(e.target.value)}
          placeholder="AIzaSy..."
          autoComplete="off"
          spellCheck={false}
          className="w-full border border-arc-border bg-arc-bg px-3.5 py-2.5 font-mono text-sm text-arc-text placeholder:text-arc-muted/50 focus:border-arc-yellow focus:outline-none"
        />

        <div className="flex gap-2">
          <button
            type="button"
            data-testid="toggle-key-visibility"
            onClick={() => setShowKey((prev) => !prev)}
            className="border border-arc-border bg-arc-surfaceElevated px-3 py-2 text-xs font-mono text-arc-text transition-colors hover:border-arc-yellow hover:text-arc-yellow"
          >
            {showKey ? "Hide" : "Show"}
          </button>
          <button
            type="button"
            data-testid="clear-key-button"
            onClick={handleClear}
            className="border border-arc-border bg-arc-surfaceElevated px-3 py-2 text-xs font-mono text-arc-muted transition-colors hover:border-arc-magenta hover:text-arc-magenta"
          >
            Clear
          </button>
        </div>
      </div>

      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p
          data-testid="api-key-status"
          className={`text-xs font-mono ${
            !value.trim()
              ? "text-arc-muted"
              : validation.isValid
                ? "text-arc-yellow"
                : "text-arc-pink"
          }`}
        >
          {validation.message}
        </p>

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-mono text-arc-muted">
          <input
            type="checkbox"
            data-testid="remember-key-checkbox"
            checked={rememberInSession}
            onChange={(e) => handleToggleRemember(e.target.checked)}
            className="h-3.5 w-3.5 accent-arc-yellow"
          />
          Remember in session
        </label>
      </div>
    </section>
  );
}
