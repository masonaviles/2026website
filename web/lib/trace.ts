import type { TokenUsage } from "@/components/playground/UsagePanel";

/** One tool call, as the agent loop recorded it. Mirrors TraceStep in app/schemas/agent.py. */
export interface TraceStep {
  turn: number;
  tool: string;
  args: Record<string, unknown>;
  ok: boolean;
  /** Server-truncated to 600 chars — the model saw more than this. */
  result: string;
  /** Tool execution time. Model latency is the gap between steps, not this. */
  ms: number;
}

export interface AgentRun {
  text: string;
  trace: TraceStep[];
  usage: TokenUsage;
  turns: number;
  stopped_at_cap: boolean;
}

const MAX_VALUE_CHARS = 64;

/**
 * One readable line of arguments for a trace row.
 *
 * Raw JSON is unusable here: a pasted job description is a few thousand
 * characters and would bury the rest of the trace. Long strings get clipped
 * with their real length kept, because "which tool got called with what" is
 * the question this view answers, and the length is part of the answer.
 */
export function summarizeArgs(args: Record<string, unknown>): string {
  const entries = Object.entries(args).filter(([, value]) => value !== null && value !== undefined);
  if (entries.length === 0) return "no arguments";

  return entries
    .map(([key, value]) => {
      if (typeof value !== "string") return `${key}: ${JSON.stringify(value)}`;
      const flat = value.replace(/\s+/g, " ").trim();
      if (flat.length <= MAX_VALUE_CHARS) return `${key}: "${flat}"`;
      return `${key}: "${flat.slice(0, MAX_VALUE_CHARS)}…" (${flat.length} chars)`;
    })
    .join(" · ");
}
