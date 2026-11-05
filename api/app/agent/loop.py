"""The agent loop: call the model, run the tools it asks for, repeat.

A plain while-loop over the tool-calling API with the transcript held in a
list. No orchestration framework — there's nothing here that needs
checkpointing or replay, and a loop you can read end to end is worth more
than one you have to upgrade. When this needs to be resumable, that's the
point to reach for a graph library, not before.

Three things keep it safe:

1. A turn cap. The loop stops after `max_turns` model calls, whatever the
   model wants to do next, so a confused model costs a bounded amount.
2. Tool failures come back as tool_result with is_error, not exceptions.
   A bad argument gives the model one chance to fix itself; it doesn't
   500 the request.
3. Every tool result is truncated before it re-enters the transcript, so a
   large result can't blow out the context window on the next turn.
"""

from __future__ import annotations

import logging
import time
from typing import Any

from app.agent.tools import ToolError, call, load_all, schemas
from app.schemas.agent import AgentOut, TraceStep
from app.services.anthropic_client import (
    MODEL_CHAT,
    chat_system_blocks,
    get_client,
    usage_to_dict,
)

logger = logging.getLogger("mason.agent")

MAX_TURNS = 6
MAX_TOKENS = 1024
# What the model is allowed to see back from one tool.
MAX_TOOL_RESULT_CHARS = 6000
# What we keep in the trace for the UI.
MAX_TRACE_RESULT_CHARS = 600

_CAP_MESSAGE = (
    "I used up my tool budget on that one without reaching an answer. "
    "Try asking something narrower."
)

_USAGE_KEYS = (
    "input_tokens",
    "output_tokens",
    "cache_creation_input_tokens",
    "cache_read_input_tokens",
)

AGENT_INSTRUCTIONS = (
    "You have tools. Use search_knowledge before stating any specific fact about "
    "Mason — role, employer, date, stack, metric — and cite the section heading it "
    "returns. Use list_projects for any question about what he has built; its filter "
    "runs in SQL, so treat its output as authoritative and never name a project it "
    "did not return. If a tool reports no match, say so plainly instead of guessing."
)


def _blocks_to_dicts(content: Any) -> list[dict[str, Any]]:
    """Normalize SDK content blocks to plain dicts before they go back over the wire.

    Passing SDK objects back works, but dicts keep the transcript inspectable
    and let the tests drive the loop with simple namespaces.
    """
    out: list[dict[str, Any]] = []
    for block in content:
        kind = getattr(block, "type", None)
        if kind == "text":
            out.append({"type": "text", "text": getattr(block, "text", "")})
        elif kind == "tool_use":
            out.append(
                {
                    "type": "tool_use",
                    "id": getattr(block, "id", ""),
                    "name": getattr(block, "name", ""),
                    "input": getattr(block, "input", None) or {},
                }
            )
    return out


async def run_agent(
    messages: list[dict[str, str]],
    *,
    client: Any | None = None,
    model: str = MODEL_CHAT,
    max_turns: int = MAX_TURNS,
    max_tokens: int = MAX_TOKENS,
) -> AgentOut:
    load_all()
    client = client or get_client()
    # Any, not the SDK's TypedDicts: these are wire dicts we build and hand
    # straight over, same as the streaming routes do.
    tools: Any = schemas()
    system: Any = chat_system_blocks(AGENT_INSTRUCTIONS)

    transcript: list[Any] = [dict(m) for m in messages]
    trace: list[TraceStep] = []
    usage: dict[str, int] = dict.fromkeys(_USAGE_KEYS, 0)
    text = ""
    turn = 0

    while turn < max_turns:
        turn += 1
        response = await client.messages.create(
            model=model,
            max_tokens=max_tokens,
            system=system,
            messages=transcript,
            tools=tools,
        )

        for key, value in usage_to_dict(response.usage).items():
            if key in usage and isinstance(value, int):
                usage[key] += value

        content = _blocks_to_dicts(response.content)
        text = "\n".join(b["text"] for b in content if b["type"] == "text").strip()
        tool_uses = [b for b in content if b["type"] == "tool_use"]

        if not tool_uses:
            return AgentOut(text=text, trace=trace, usage=usage, turns=turn)

        if turn >= max_turns:
            # Out of budget with tools still pending: stop here rather than
            # spending another call. The trace shows how it got stuck.
            logger.warning("agent.turn_cap tools=%s", [b["name"] for b in tool_uses])
            return AgentOut(
                text=text or _CAP_MESSAGE,
                trace=trace,
                usage=usage,
                turns=turn,
                stopped_at_cap=True,
            )

        transcript.append({"role": "assistant", "content": content})
        results: list[dict[str, Any]] = []

        for block in tool_uses:
            name = block["name"]
            args = block["input"] if isinstance(block["input"], dict) else {}
            started = time.perf_counter()
            try:
                output = await call(name, args)
                ok = True
            except ToolError as exc:
                output, ok = str(exc), False
            except Exception as exc:  # a tool bug must not 500 the request
                logger.exception("agent.tool_crashed tool=%s", name)
                output, ok = f"{name} failed: {exc}", False
            elapsed_ms = int((time.perf_counter() - started) * 1000)

            trace.append(
                TraceStep(
                    turn=turn,
                    tool=name,
                    args=args,
                    ok=ok,
                    result=output[:MAX_TRACE_RESULT_CHARS],
                    ms=elapsed_ms,
                )
            )
            results.append(
                {
                    "type": "tool_result",
                    "tool_use_id": block["id"],
                    "content": output[:MAX_TOOL_RESULT_CHARS],
                    "is_error": not ok,
                }
            )

        transcript.append({"role": "user", "content": results})

    # max_turns < 1 — only reachable if a caller passes a nonsense cap.
    return AgentOut(
        text=text or _CAP_MESSAGE,
        trace=trace,
        usage=usage,
        turns=turn,
        stopped_at_cap=True,
    )
