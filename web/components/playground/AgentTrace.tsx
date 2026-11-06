"use client";

import { useRef, useState } from "react";
import { AlertTriangle, ArrowUp, CircleCheck, CircleX, Wrench } from "lucide-react";
import { API_BASE } from "@/lib/api";
import { summarizeArgs, type AgentRun, type TraceStep } from "@/lib/trace";
import { UsagePanel, Stat } from "@/components/playground/UsagePanel";
import { Inline } from "@/components/playground/Inline";
import {
  TurnstileGate,
  type TurnstileGateHandle,
  turnstileEnabled,
} from "@/components/turnstile/TurnstileGate";

const SAMPLE_JD = `Applied AI Engineer (agentic systems). Python and TypeScript.
Build production agents with tool use and MCP. Pydantic structured outputs.
Own the evaluation harness — evals gate every merge. Vector databases.
Azure preferred. Enterprise experience strongly preferred.`;

/** Lifted from evals/cases.yaml, so what you can try here is what CI asserts. */
const SUGGESTIONS = [
  { label: "What has he built with FastAPI?", prompt: "What has he built with FastAPI?" },
  {
    label: "Which projects used Rust?",
    prompt: "Which of his projects were written in Rust?",
  },
  {
    label: "Kubernetes experience?",
    prompt: "What production Kubernetes experience does he have?",
  },
  { label: "Score a job description", prompt: `How do I stack up against this role?\n\n${SAMPLE_JD}` },
];

export function AgentTrace() {
  const [draft, setDraft] = useState("");
  const [prompt, setPrompt] = useState("");
  const [run, setRun] = useState<AgentRun | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tsToken, setTsToken] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const tsRef = useRef<TurnstileGateHandle>(null);

  const gated = turnstileEnabled();
  const ready = !gated || tsToken !== null;

  async function ask(text: string) {
    const content = text.trim();
    if (!content || busy || !ready) return;

    setPrompt(content);
    setDraft("");
    setRun(null);
    setError(null);
    setBusy(true);
    const started = performance.now();

    try {
      // Not streamed: the interesting output is the trace, and that isn't
      // known until the tools have run. One request, one complete run.
      const res = await fetch(`${API_BASE}/api/ai/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [{ role: "user", content }],
          turnstile_token: tsToken,
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { detail?: string };
        setError(body.detail ?? `Request failed (${res.status})`);
        return;
      }
      setRun((await res.json()) as AgentRun);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    } finally {
      setElapsedMs(Math.round(performance.now() - started));
      setBusy(false);
      // Turnstile tokens are single-use.
      tsRef.current?.reset();
      inputRef.current?.focus();
    }
  }

  const toolMs = run ? run.trace.reduce((sum, step) => sum + step.ms, 0) : 0;

  return (
    <div className="flex flex-col gap-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(draft);
        }}
        className="flex flex-col gap-2"
      >
        <div className="relative">
          <textarea
            ref={inputRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.metaKey) {
                e.preventDefault();
                ask(draft);
              }
            }}
            placeholder="Ask something, or paste a job description and ask how Mason stacks up."
            rows={4}
            maxLength={4000}
            disabled={busy}
            className="w-full resize-y rounded-xl border border-stroke bg-bg-2 px-3 py-3 pr-12 text-sm text-ink placeholder:text-ink-mute focus:outline-none focus:ring-2 focus:ring-accent"
          />
          <button
            type="submit"
            disabled={!draft.trim() || busy || !ready}
            className="absolute bottom-3 right-3 grid h-8 w-8 place-items-center rounded-lg bg-accent text-[var(--btn-primary-ink)] transition-all hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50"
            aria-label="Run the agent"
            title={!ready ? "verifying you're human…" : "Run (enter)"}
          >
            <ArrowUp size={14} aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {SUGGESTIONS.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() => ask(s.prompt)}
              disabled={busy || !ready}
              className="rounded-md border border-stroke bg-bg-2 px-2.5 py-1 font-mono text-[11px] text-ink-soft transition-colors hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-50"
            >
              {s.label}
            </button>
          ))}
        </div>

        <TurnstileGate ref={tsRef} onToken={setTsToken} />

        <p className="font-mono text-[11px] text-ink-mute">
          {gated && !ready ? (
            <span className="text-warn">verifying you&apos;re human…</span>
          ) : (
            <>
              one request runs the whole loop · 20 runs/day per IP · no key in the browser
            </>
          )}
        </p>
      </form>

      <div
        className="flex min-h-[200px] flex-col gap-4 rounded-2xl border border-stroke bg-panel p-5"
        aria-live="polite"
        aria-busy={busy}
      >
        {busy && (
          <div className="flex items-center gap-2 font-mono text-[11px] text-ink-mute">
            <span
              className="inline-block h-1.5 w-1.5 rounded-full bg-accent"
              style={{ animation: "pulse 2s infinite", boxShadow: "var(--pulse-shadow)" }}
            />
            running the loop — up to 6 model calls, tools in between…
          </div>
        )}

        {error && (
          <p className="rounded-md border border-danger/40 bg-danger/10 px-3 py-2 font-mono text-xs text-danger">
            {error}
          </p>
        )}

        {!busy && !error && !run && (
          <div className="flex flex-col gap-2 py-6 text-center">
            <Wrench size={20} className="mx-auto text-accent" aria-hidden="true" />
            <p className="text-sm text-ink-soft">
              Four tools, one loop. Every tool call it makes shows up below with its
              arguments, what came back, and what it cost.
            </p>
          </div>
        )}

        {run && (
          <>
            {prompt && (
              <p className="font-mono text-[11px] text-ink-mute">
                › {prompt.length > 160 ? `${prompt.slice(0, 160)}…` : prompt}
              </p>
            )}

            {run.stopped_at_cap && (
              <p className="flex items-start gap-2 rounded-md border border-warn/40 bg-warn/10 px-3 py-2 text-xs text-warn">
                <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                Stopped at the {run.turns}-turn cap with tools still pending. The loop
                bounds the spend rather than running until it&apos;s happy.
              </p>
            )}

            <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink-soft">
              <Inline text={run.text} />
            </p>

            <div className="flex flex-col gap-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-ink-mute">
                trace · {run.trace.length} tool call{run.trace.length === 1 ? "" : "s"} over{" "}
                {run.turns} turn{run.turns === 1 ? "" : "s"}
              </p>
              {run.trace.length === 0 ? (
                <p className="rounded-xl border border-stroke bg-bg-2 px-3 py-2 font-mono text-[11px] text-ink-mute">
                  no tools called — it answered without needing one
                </p>
              ) : (
                run.trace.map((step, i) => <TraceRow key={i} step={step} index={i} />)
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 font-mono text-[11px] sm:grid-cols-4">
              <Stat label="turns" value={`${run.turns}/6`} />
              <Stat label="tool calls" value={run.trace.length} />
              <Stat label="in tools" value={`${toolMs}ms`} />
              <Stat label="wall clock" value={`${elapsedMs}ms`} />
            </div>

            <UsagePanel usage={run.usage} open label="usage · whole run" />
          </>
        )}
      </div>
    </div>
  );
}

function TraceRow({ step, index }: { step: TraceStep; index: number }) {
  return (
    <details className="rounded-xl border border-stroke bg-bg-2 px-3 py-2">
      <summary className="flex cursor-pointer flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px]">
        <span className="text-ink-mute">#{index + 1}</span>
        <span className="text-ink-mute">turn {step.turn}</span>
        <span className="text-accent">{step.tool}</span>
        {step.ok ? (
          <CircleCheck size={11} className="text-accent-2" aria-label="ok" />
        ) : (
          <CircleX size={11} className="text-danger" aria-label="error" />
        )}
        <span className="ml-auto text-ink-mute">{step.ms}ms</span>
      </summary>
      <div className="mt-2 flex flex-col gap-2">
        <p className="break-words font-mono text-[11px] text-ink-soft">
          {summarizeArgs(step.args)}
        </p>
        <pre
          className={`max-h-64 overflow-auto whitespace-pre-wrap rounded-md border border-stroke px-2 py-1.5 font-mono text-[11px] ${
            step.ok ? "bg-panel text-ink-mute" : "border-danger/40 bg-danger/10 text-danger"
          }`}
        >
          {step.result}
        </pre>
        {step.ok && (
          <p className="font-mono text-[10px] text-ink-mute">
            first 600 chars — the model saw the rest
          </p>
        )}
      </div>
    </details>
  );
}
