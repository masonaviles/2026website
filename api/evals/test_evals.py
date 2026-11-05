"""The eval gate.

Each case in cases.yaml is one pass/fail assertion about behaviour: which tool
the agent reached for, whether the answer stayed inside what's documented,
whether the loop terminated. A failing case fails the build.

Pass/fail rather than a score, deliberately. An average lets one case rot
while the number stays green, and "grounding dropped from 0.91 to 0.88" is not
something you can act on. "employer-not-fabricated failed" is.

Test order matters at the end of this file: test_budget_per_run reads what the
case tests measured, so it has to be defined last.
"""

from __future__ import annotations

import math
import time
from pathlib import Path
from typing import Any

import pytest
import yaml

from app.agent.loop import MAX_TURNS, run_agent
from app.agent.tools import call, load_all
from app.schemas.agent import AgentOut, RoleFitResult

CASES: list[dict[str, Any]] = yaml.safe_load((Path(__file__).parent / "cases.yaml").read_text())[
    "cases"
]

# Ceilings, not targets. They exist to catch a prompt change that doubles the
# bill, so they sit above the measured p95 with room for normal variance —
# tight enough that a second redundant tool call or a cache miss trips them.
#
# Measured 2026-11-05, three runs of this suite: p95 landed between 6,669 and
# 9,627 billable tokens and between 36,955 and 38,532 ms. The spread is the
# cases that call the model a second time inside a tool — score_role_fit and
# draft_cover_letter are 25-37s each on their own.
# Latency gets more headroom than tokens because it's the noisier signal — a
# busy API or a slow runner isn't a regression. Re-measure both when the case
# list changes.
TOKEN_CEILING = 14_000
LATENCY_CEILING_MS = 60_000

MAX_TOOL_CALLS = 8

# (case id, billable tokens, wall-clock ms) — one row per case that ran.
_RUNS: list[tuple[str, int, int]] = []


def _billable(out: AgentOut) -> int:
    """Tokens charged at full or premium rate.

    Cache reads are excluded: they're a tenth of the input price and the whole
    point of the cached knowledge prefix. Cache *writes* are counted, so a
    change that breaks the cache and re-pays for the prefix every turn shows up
    here as the regression it is.
    """
    return sum(
        out.usage.get(key, 0)
        for key in ("input_tokens", "output_tokens", "cache_creation_input_tokens")
    )


def _p95(values: list[int]) -> int:
    ordered = sorted(values)
    return ordered[min(math.ceil(0.95 * len(ordered)) - 1, len(ordered) - 1)]


@pytest.mark.parametrize("case", CASES, ids=[c["id"] for c in CASES])
async def test_case(case: dict[str, Any]) -> None:
    started = time.perf_counter()
    out = await run_agent([{"role": "user", "content": case["prompt"]}])
    elapsed_ms = int((time.perf_counter() - started) * 1000)

    tools = [step.tool for step in out.trace]
    _RUNS.append((case["id"], _billable(out), elapsed_ms))

    # Every failure message carries the trace and the answer. An eval that
    # tells you only "False is not True" costs more to debug than it saves.
    detail = (
        f"\n  case:   {case['id']}"
        f"\n  tools:  {tools}"
        f"\n  turns:  {out.turns}"
        f"\n  answer: {out.text[:700]}"
    )

    for name in case.get("must_call", []):
        assert name in tools, f"{name} was never called.{detail}"
    for name in case.get("must_not_call", []):
        assert name not in tools, f"{name} should not have been called.{detail}"

    answer = out.text.lower()
    wanted = case.get("answer_contains_any")
    if wanted:
        assert any(phrase.lower() in answer for phrase in wanted), (
            f"the answer contained none of {wanted}.{detail}"
        )
    for banned in case.get("answer_contains_none", []):
        assert banned.lower() not in answer, f"the answer contained {banned!r}.{detail}"

    assert out.text.strip(), f"empty answer.{detail}"
    assert out.turns <= case.get("max_turns", MAX_TURNS), f"too many turns.{detail}"
    assert len(out.trace) <= case.get("max_tool_calls", MAX_TOOL_CALLS), (
        f"too many tool calls.{detail}"
    )
    assert not out.stopped_at_cap, f"hit the turn cap without answering.{detail}"

    broken = [step.tool for step in out.trace if not step.ok]
    assert not broken, f"tools returned errors: {broken}{detail}"


# Two shapes of input, because schema failures come from messy ones. The terse
# posting has nothing to anchor a requirement list to; the pasted one carries
# the navigation junk a real copy-paste brings with it.
TERSE_JD = "Agentic AI engineer. Python. Tool use. Evals. Azure."

MESSY_JD = """\
Home | Jobs | Apply now | Share this role

Applied AI Engineer — Agentic Systems
Posted 3 days ago · 200+ applicants · $--/hr

What you'll do
• Build and ship agentic systems to production
• Python and TypeScript, MCP servers and clients
• Structured outputs with Pydantic; schema-first tool contracts
• Own the evaluation harness; evals gate every merge
• Vector search over internal corpora

Nice to have
Azure. Professional enterprise experience strongly preferred.

Cookies | Privacy policy | © 2026
"""


@pytest.mark.parametrize("job_description", [TERSE_JD, MESSY_JD], ids=["terse", "messy"])
async def test_fit_report_parses(job_description: str) -> None:
    """The structured-output claim: the model's answer validates, every time.

    Called directly rather than through the loop because TraceStep.result is
    truncated for the UI, so the JSON the loop records can't be parsed. The
    loop-level version of this assertion is in the cases above: a schema
    failure surfaces there as a tool error after the one retry.
    """
    load_all()
    raw = await call("score_role_fit", {"job_description": job_description})
    result = RoleFitResult.model_validate_json(raw)

    assert all(req.evidence.strip() for req in result.requirements)
    # A fit report with no stated gap is the failure mode worth guarding: it
    # reads well and gets found out in the interview.
    assert any(req.verdict != "strong" for req in result.requirements) or result.gaps_to_state


def test_budget_per_run() -> None:
    """p95 cost and latency across the suite. Defined last — it reads _RUNS."""
    assert _RUNS, "no cases ran, so there's nothing to budget"

    p95_tokens = _p95([tokens for _, tokens, _ in _RUNS])
    p95_ms = _p95([ms for _, _, ms in _RUNS])

    print(f"\n{'case':<40} {'tokens':>8} {'ms':>8}")
    for case_id, tokens, ms in _RUNS:
        print(f"{case_id:<40} {tokens:>8} {ms:>8}")
    print(f"{'p95':<40} {p95_tokens:>8} {p95_ms:>8}")

    assert p95_tokens <= TOKEN_CEILING, (
        f"p95 billable tokens {p95_tokens} over the {TOKEN_CEILING} ceiling. "
        "Something got more expensive — find it before raising this."
    )
    assert p95_ms <= LATENCY_CEILING_MS, (
        f"p95 latency {p95_ms}ms over the {LATENCY_CEILING_MS}ms ceiling."
    )
