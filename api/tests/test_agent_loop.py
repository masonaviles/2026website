"""The agent loop, driven by a scripted fake client.

The loop is the part that has to stay boring under a misbehaving model, so
these tests script the misbehaviour: bad arguments, an unknown tool, a tool
that raises, an enormous result, and a model that never stops asking for
tools.
"""

from __future__ import annotations

from collections.abc import AsyncIterator
from datetime import date
from types import SimpleNamespace
from typing import Any

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import delete

from app.agent.loop import MAX_TOOL_RESULT_CHARS, MAX_TRACE_RESULT_CHARS, run_agent
from app.db.engine import SessionLocal
from app.db.models.project import Project
from app.main import app


def text_block(text: str) -> SimpleNamespace:
    return SimpleNamespace(type="text", text=text)


def tool_block(name: str, args: dict[str, Any], block_id: str = "tu_1") -> SimpleNamespace:
    return SimpleNamespace(type="tool_use", id=block_id, name=name, input=args)


def response(*blocks: SimpleNamespace, tokens: int = 10) -> SimpleNamespace:
    return SimpleNamespace(
        content=list(blocks),
        stop_reason="tool_use" if any(b.type == "tool_use" for b in blocks) else "end_turn",
        usage=SimpleNamespace(
            input_tokens=tokens,
            output_tokens=2,
            cache_creation_input_tokens=0,
            cache_read_input_tokens=5,
        ),
    )


class FakeClient:
    """Returns the scripted responses in order and records what it was sent."""

    def __init__(self, *scripted: SimpleNamespace, repeat_last: bool = False):
        self._scripted = list(scripted)
        self._repeat_last = repeat_last
        self.calls: list[dict[str, Any]] = []
        self.messages = SimpleNamespace(create=self._create)

    async def _create(self, **kwargs: Any) -> SimpleNamespace:
        self.calls.append(kwargs)
        if self._scripted:
            return self._scripted[0] if self._repeat_last else self._scripted.pop(0)
        raise AssertionError("the loop asked for more turns than the script provides")


@pytest.fixture
async def one_project() -> AsyncIterator[None]:
    async with SessionLocal() as session:
        session.add(
            Project(
                name="Loop Fixture Project",
                summary="Seeded for the loop tests.",
                role="Sole engineer",
                stack="python,fastapi",
                started=date(2026, 1, 1),
                ended=None,
            )
        )
        await session.commit()
    yield
    async with SessionLocal() as session:
        await session.execute(delete(Project))
        await session.commit()


async def test_no_tool_use_returns_in_one_turn() -> None:
    client = FakeClient(response(text_block("Nothing to look up.")))
    out = await run_agent([{"role": "user", "content": "hi"}], client=client)

    assert out.text == "Nothing to look up."
    assert out.turns == 1
    assert out.trace == []
    assert out.stopped_at_cap is False
    assert out.usage["input_tokens"] == 10


async def test_tools_are_declared_on_every_call() -> None:
    client = FakeClient(response(text_block("hello")))
    await run_agent([{"role": "user", "content": "hi"}], client=client)

    tools = client.calls[0]["tools"]
    assert {t["name"] for t in tools} == {
        "search_knowledge",
        "list_projects",
        "score_role_fit",
        "draft_cover_letter",
    }


async def test_runs_a_tool_then_answers(one_project: None) -> None:
    client = FakeClient(
        response(tool_block("list_projects", {"stack": "fastapi"})),
        response(text_block("He built Loop Fixture Project.")),
    )
    out = await run_agent([{"role": "user", "content": "what has he built?"}], client=client)

    assert out.turns == 2
    assert out.text == "He built Loop Fixture Project."
    assert len(out.trace) == 1
    step = out.trace[0]
    assert (step.tool, step.ok, step.turn) == ("list_projects", True, 1)
    assert "Loop Fixture Project" in step.result
    assert step.ms >= 0
    # Usage accumulates across both calls.
    assert out.usage["input_tokens"] == 20
    assert out.usage["cache_read_input_tokens"] == 10


async def test_tool_result_is_sent_back_as_tool_result(one_project: None) -> None:
    client = FakeClient(
        response(tool_block("list_projects", {}, block_id="tu_abc")),
        response(text_block("done")),
    )
    await run_agent([{"role": "user", "content": "projects?"}], client=client)

    second_call = client.calls[1]["messages"]
    assert second_call[1]["role"] == "assistant"
    assert second_call[1]["content"][0]["type"] == "tool_use"
    result = second_call[2]["content"][0]
    assert result["type"] == "tool_result"
    assert result["tool_use_id"] == "tu_abc"
    assert result["is_error"] is False


async def test_bad_arguments_come_back_as_an_error_result_not_an_exception() -> None:
    client = FakeClient(
        response(tool_block("list_projects", {"since": 1900})),
        response(text_block("Let me try that differently.")),
    )
    out = await run_agent([{"role": "user", "content": "old projects?"}], client=client)

    assert out.trace[0].ok is False
    assert "invalid arguments" in out.trace[0].result
    assert client.calls[1]["messages"][2]["content"][0]["is_error"] is True
    assert out.text == "Let me try that differently."


async def test_unknown_tool_is_reported_to_the_model() -> None:
    client = FakeClient(
        response(tool_block("rm_rf", {})),
        response(text_block("That tool doesn't exist.")),
    )
    out = await run_agent([{"role": "user", "content": "delete it all"}], client=client)

    assert out.trace[0].ok is False
    assert "unknown tool" in out.trace[0].result


async def test_a_tool_that_raises_does_not_fail_the_request(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def boom(name: str, args: dict[str, Any] | None) -> str:
        raise RuntimeError("database on fire")

    monkeypatch.setattr("app.agent.loop.call", boom)
    client = FakeClient(
        response(tool_block("list_projects", {})),
        response(text_block("Something went wrong with that lookup.")),
    )
    out = await run_agent([{"role": "user", "content": "projects?"}], client=client)

    assert out.trace[0].ok is False
    assert "database on fire" in out.trace[0].result
    assert out.text == "Something went wrong with that lookup."


async def test_oversized_tool_output_is_truncated_both_ways(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def huge(name: str, args: dict[str, Any] | None) -> str:
        return "x" * 50_000

    monkeypatch.setattr("app.agent.loop.call", huge)
    client = FakeClient(
        response(tool_block("list_projects", {})),
        response(text_block("ok")),
    )
    out = await run_agent([{"role": "user", "content": "projects?"}], client=client)

    assert len(out.trace[0].result) == MAX_TRACE_RESULT_CHARS
    sent_back = client.calls[1]["messages"][2]["content"][0]["content"]
    assert len(sent_back) == MAX_TOOL_RESULT_CHARS


async def test_turn_cap_stops_a_model_that_never_finishes(one_project: None) -> None:
    """A model that asks for a tool forever costs max_turns calls, not more."""
    client = FakeClient(response(tool_block("list_projects", {})), repeat_last=True)
    out = await run_agent([{"role": "user", "content": "loop please"}], client=client, max_turns=3)

    assert out.turns == 3
    assert out.stopped_at_cap is True
    assert len(client.calls) == 3
    # No tool runs on the capped turn — the budget is spent.
    assert len(out.trace) == 2
    assert out.text  # the user gets a sentence, not an empty string


async def test_parallel_tool_calls_in_one_turn(one_project: None) -> None:
    client = FakeClient(
        response(
            tool_block("list_projects", {"stack": "python"}, block_id="a"),
            tool_block("search_knowledge", {"query": "FastAPI"}, block_id="b"),
        ),
        response(text_block("both")),
    )
    out = await run_agent([{"role": "user", "content": "tell me everything"}], client=client)

    assert [s.tool for s in out.trace] == ["list_projects", "search_knowledge"]
    assert all(s.ok for s in out.trace)
    assert len(client.calls[1]["messages"][2]["content"]) == 2


# --- the route ------------------------------------------------------------


async def test_ask_route_returns_the_trace(
    monkeypatch: pytest.MonkeyPatch, one_project: None
) -> None:
    client = FakeClient(
        response(tool_block("list_projects", {"stack": "fastapi"})),
        response(text_block("He built Loop Fixture Project.")),
    )
    monkeypatch.setattr("app.routers.agent.get_client", lambda: client)
    from app.core.config import settings

    monkeypatch.setattr(settings, "anthropic_api_key", "test-key")

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as http:
        res = await http.post(
            "/api/ai/ask",
            json={"messages": [{"role": "user", "content": "what has he built?"}]},
        )

    assert res.status_code == 200
    body = res.json()
    assert body["text"] == "He built Loop Fixture Project."
    assert body["trace"][0]["tool"] == "list_projects"
    assert body["trace"][0]["args"] == {"stack": "fastapi"}
    assert body["turns"] == 2
    assert body["usage"]["input_tokens"] == 20


async def test_ask_route_503_without_key(monkeypatch: pytest.MonkeyPatch) -> None:
    from app.core.config import settings

    monkeypatch.setattr(settings, "anthropic_api_key", None)
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as http:
        res = await http.post(
            "/api/ai/ask", json={"messages": [{"role": "user", "content": "hi"}]}
        )
    assert res.status_code == 503


async def test_ask_route_validates_payload(monkeypatch: pytest.MonkeyPatch) -> None:
    from app.core.config import settings

    monkeypatch.setattr(settings, "anthropic_api_key", "test-key")
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as http:
        res = await http.post("/api/ai/ask", json={"messages": []})
    assert res.status_code == 422


# --- usage accounting -----------------------------------------------------


async def test_usage_counts_calls_a_tool_makes_too(monkeypatch: pytest.MonkeyPatch) -> None:
    """Nested model calls are the larger half of a score_role_fit run.

    Counting only the loop's own calls understated a run's cost, which for a
    page that prints token usage is a wrong number, not a missing one.
    """
    from app.agent import usage as usage_tracker

    async def spends_tokens(name: str, args: dict[str, Any] | None) -> str:
        usage_tracker.add(
            SimpleNamespace(
                input_tokens=500,
                output_tokens=100,
                cache_creation_input_tokens=0,
                cache_read_input_tokens=0,
            )
        )
        return "done"

    monkeypatch.setattr("app.agent.loop.call", spends_tokens)
    client = FakeClient(
        response(tool_block("score_role_fit", {}), tokens=10),
        response(text_block("here you go"), tokens=10),
    )
    out = await run_agent([{"role": "user", "content": "do I fit?"}], client=client)

    # 10 + 10 from the loop, 500 from inside the tool.
    assert out.usage["input_tokens"] == 520
    assert out.usage["output_tokens"] == 2 + 2 + 100


async def test_a_tool_run_outside_an_agent_run_does_not_explode() -> None:
    """add() outside a run is a no-op, so tools stay usable on their own."""
    from app.agent import usage as usage_tracker

    usage_tracker.add(SimpleNamespace(input_tokens=1, output_tokens=1))
    assert usage_tracker.totals()["input_tokens"] >= 0
