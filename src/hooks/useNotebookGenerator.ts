"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  GenerationOptions,
  GenerationResult,
  GenerationStreamEvent,
} from "@/types/notebook";

export interface StageLogEntry {
  stage: string;
  message: string;
  elapsedMs: number;
}

export type GeneratorStatus =
  | "idle"
  | "generating"
  | "complete"
  | "error"
  | "cancelled";

export function useNotebookGenerator() {
  const [status, setStatus] = useState<GeneratorStatus>("idle");
  const [stages, setStages] = useState<StageLogEntry[]>([]);
  const [liveCommentary, setLiveCommentary] = useState("");
  const [elapsedMs, setElapsedMs] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GenerationResult | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const startedAtRef = useRef<number>(0);

  useEffect(() => {
    if (status !== "generating") return;
    const timer = window.setInterval(() => {
      setElapsedMs(Date.now() - startedAtRef.current);
    }, 200);
    return () => window.clearInterval(timer);
  }, [status]);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStatus("cancelled");
  }, []);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStatus("idle");
    setStages([]);
    setLiveCommentary("");
    setElapsedMs(0);
    setError(null);
    setResult(null);
  }, []);

  const generate = useCallback(
    async ({
      apiKey,
      file,
      arxivUrl,
      options,
    }: {
      apiKey: string;
      file?: File | null;
      arxivUrl?: string;
      options: GenerationOptions;
    }) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const sourceLabel = file
        ? file.name
        : arxivUrl?.trim() || "arXiv paper";

      startedAtRef.current = Date.now();
      setStatus("generating");
      setStages([
        {
          stage: "prepare",
          message: file
            ? `Preparing ${sourceLabel} for Gemini (${options.model}) paper analysis...`
            : `Fetching ${sourceLabel} from arXiv for Gemini (${options.model}) analysis...`,
          elapsedMs: 0,
        },
      ]);
      setLiveCommentary("");
      setElapsedMs(0);
      setError(null);
      setResult(null);

      try {
        const formData = new FormData();
        formData.append("apiKey", apiKey.trim());
        if (file) {
          formData.append("file", file);
        } else if (arxivUrl?.trim()) {
          formData.append("arxivUrl", arxivUrl.trim());
        }
        formData.append("model", options.model);
        formData.append("reasoningEffort", options.reasoningEffort);
        formData.append("framework", options.framework);
        formData.append("focusNotes", options.focusNotes);

        const response = await fetch("/api/generate", {
          method: "POST",
          body: formData,
          signal: controller.signal,
        });

        if (!response.ok) {
          let message = `Generation failed (${response.status}).`;
          try {
            const payload = (await response.json()) as { error?: string };
            if (payload.error) message = payload.error;
          } catch {
            // Ignore non-JSON error
          }
          setError(message);
          setStatus("error");
          return;
        }

        if (!response.body) {
          setError("Server did not return a readable event stream.");
          setStatus("error");
          return;
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        const handleEvent = (event: GenerationStreamEvent) => {
          if (event.type === "stage") {
            setStages((prev) => [
              ...prev,
              {
                stage: event.stage,
                message: event.message,
                elapsedMs: event.elapsedMs,
              },
            ]);
          } else if (event.type === "delta") {
            setLiveCommentary((prev) => prev + event.text);
          } else if (event.type === "complete") {
            setResult(event.result);
            setElapsedMs(Date.now() - startedAtRef.current);
            setStatus("complete");
          } else if (event.type === "error") {
            setError(event.message);
            setStatus("error");
          }
        };

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer = (buffer + decoder.decode(value, { stream: true })).replace(
            /\r\n/g,
            "\n"
          );

          let sep = buffer.indexOf("\n\n");
          while (sep !== -1) {
            const block = buffer.slice(0, sep).trim();
            buffer = buffer.slice(sep + 2);
            if (block.startsWith("data: ")) {
              try {
                const parsed = JSON.parse(
                  block.slice(6)
                ) as GenerationStreamEvent;
                handleEvent(parsed);
              } catch {
                // Ignore malformed SSE frame
              }
            }
            sep = buffer.indexOf("\n\n");
          }
        }

        const trailing = buffer.trim();
        if (trailing.startsWith("data: ")) {
          try {
            const parsed = JSON.parse(
              trailing.slice(6)
            ) as GenerationStreamEvent;
            handleEvent(parsed);
          } catch {
            // Ignore malformed trailing frame
          }
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          setStatus("cancelled");
          return;
        }
        setError(
          err instanceof Error ? err.message : "Failed to generate notebook."
        );
        setStatus("error");
      }
    },
    []
  );

  return {
    status,
    stages,
    liveCommentary,
    elapsedMs,
    error,
    result,
    generate,
    cancel,
    reset,
  };
}
