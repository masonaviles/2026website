"use client";

/**
 * Token accounting, shared by the streaming chat and the agent run.
 *
 * Both report the same four numbers, and the agent's are run-wide: they
 * include the calls its tools make internally, not just the loop's own.
 */

export interface TokenUsage {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens: number;
  cache_read_input_tokens: number;
}

export function UsagePanel({
  usage,
  open = false,
  label = "usage",
}: {
  usage: TokenUsage;
  open?: boolean;
  label?: string;
}) {
  const hit = usage.cache_read_input_tokens > 0;
  return (
    <details open={open} className="rounded-xl border border-stroke bg-panel p-4 text-[11px] text-ink-mute">
      <summary className="cursor-pointer font-mono uppercase tracking-[0.08em]">
        {label} · {hit ? "🟢 cache hit" : "⚪ cold"}
      </summary>
      <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-[11px] sm:grid-cols-4">
        <Stat label="input" value={usage.input_tokens} />
        <Stat label="output" value={usage.output_tokens} />
        <Stat label="cache write" value={usage.cache_creation_input_tokens} />
        <Stat label="cache read" value={usage.cache_read_input_tokens} accent={hit} />
      </div>
    </details>
  );
}

export function Stat({
  label,
  value,
  accent,
}: {
  label: string;
  value: number | string;
  accent?: boolean;
}) {
  return (
    <div className="flex flex-col gap-0.5 rounded-md border border-stroke bg-bg-2 px-2 py-1.5">
      <span className="text-ink-mute">{label}</span>
      <span className={accent ? "text-accent" : "text-ink"}>{value}</span>
    </div>
  );
}
