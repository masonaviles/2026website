import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { AgentTrace } from "@/components/playground/AgentTrace";
import { HeroScene } from "@/components/hero/HeroScene";

export const metadata = {
  title: "Agent · tool use with a visible trace · mason.os",
  description:
    "A tool-calling agent over Mason's career data: four tools, a six-turn loop, and every tool call shown with its arguments, result, latency and token cost.",
};

export default function AgentPage() {
  return (
    <section className="flex flex-col gap-6 pb-8">
      <HeroScene className="flex flex-col gap-3">
        <Link
          data-hero-fade
          href="/playground"
          data-gsap-hover="nav"
          className="inline-flex w-fit items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.12em] text-ink-mute transition-colors hover:text-accent"
        >
          <ChevronLeft size={12} aria-hidden="true" />
          ~/playground
        </Link>
        <h1 data-hero-title className="text-3xl font-bold tracking-tight">Agent, with its work shown.</h1>
        <p data-hero-intro className="max-w-[62ch] text-sm leading-relaxed text-ink-soft">
          The chat demo next door makes one model call. This one runs a loop: the
          model picks tools, the tools run, their output goes back, repeat until it
          has an answer or hits the six-turn cap. Every call it makes is below —
          arguments, result, latency, tokens. Nothing is hidden, because the
          interesting part of an agent is what it decided to do.
        </p>
      </HeroScene>

      <div data-gsap-card>
        <AgentTrace />
      </div>

      <details data-gsap-card className="rounded-2xl border border-stroke bg-panel p-5 text-sm text-ink-soft">
        <summary className="cursor-pointer font-mono text-[11px] uppercase tracking-[0.08em] text-ink-mute">
          construction · the four tools and why each one exists
        </summary>
        <div className="mt-3 flex flex-col gap-3 leading-relaxed">
          <p>
            <code className="font-mono text-accent-2">search_knowledge</code> — section
            lookup over the career file, ranked by term rarity with headings weighted
            heavier. No vector database: the corpus fits in a cached prompt, and
            &ldquo;I didn&apos;t need one yet&rdquo; is a better answer than an
            unnecessary dependency.
          </p>
          <p>
            <code className="font-mono text-accent-2">list_projects</code> — the filter
            runs in SQL, not in the model. A prompt change can&apos;t alter which
            projects match, and a zero-row result says so instead of offering a
            near-miss. That boundary is the whole design: hard constraints are
            deterministic, the model routes and explains.
          </p>
          <p>
            <code className="font-mono text-accent-2">score_role_fit</code> — forced
            structured output. The model gets one tool and must call it, so the answer
            arrives as arguments matching a JSON schema generated from the same
            Pydantic model that then validates it. Invalid output gets one retry with
            the validation errors attached, then fails loudly.
          </p>
          <p>
            <code className="font-mono text-accent-2">draft_cover_letter</code> — wraps
            the cover-letter path from the other demo as a callable tool. It&apos;s the
            most expensive thing in the registry, so the eval suite asserts the agent
            doesn&apos;t reach for it when you only asked whether to apply.
          </p>
          <p>
            Tool failures come back as <code className="font-mono text-accent-2">tool_result</code>{" "}
            with <code className="font-mono text-accent-2">is_error</code>, not as
            exceptions — a bad argument gives the model one chance to correct itself
            instead of returning a 500. Results are truncated before they re-enter the
            transcript so one large result can&apos;t blow out the next turn&apos;s
            context. Token totals cover the whole run, including the calls the tools
            make internally.
          </p>
          <p>
            Thirteen golden cases run against the real API on every pull request and
            block the merge: which tool gets called, which doesn&apos;t, whether an
            undocumented fact comes back as &ldquo;not documented&rdquo;, whether the
            loop terminates, and a p95 token and latency ceiling per run. The buttons
            above are four of those cases.
          </p>
        </div>
      </details>
    </section>
  );
}
