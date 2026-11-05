"""Forced structured output, score_role_fit and draft_cover_letter.

The claim being tested is that score_role_fit cannot return a shape we
didn't ask for: it validates, it retries once with the errors attached, or
it fails loudly. Nothing downstream has to defend against half-filled
results.
"""

from __future__ import annotations

import json
from types import SimpleNamespace
from typing import Any

import pytest
from pydantic import BaseModel

from app.agent.structured import emit_tool, inline_defs
from app.agent.tools import ToolError, call, load_all
from app.schemas.agent import RoleFitResult

load_all()

VALID_FIT: dict[str, Any] = {
    "role_title": "Applied AI Engineer",
    "overall": "partial",
    "requirements": [
        {
            "requirement": "Shipped agentic systems to production",
            "verdict": "gap",
            "evidence": "not documented",
        },
        {
            "requirement": "Python backends",
            "verdict": "strong",
            "evidence": "Stack snapshot — Python (Django, FastAPI)",
        },
        {
            "requirement": "TypeScript and React interfaces",
            "verdict": "strong",
            "evidence": "Career chapters — AKQA, React and Next.js",
        },
    ],
    "gaps_to_state": ["No production multi-agent orchestration"],
    "self_reported_confidence": 0.7,
}


def tool_use(name: str, payload: dict[str, Any]) -> SimpleNamespace:
    return SimpleNamespace(type="tool_use", id="tu_1", name=name, input=payload)


def response(*blocks: SimpleNamespace) -> SimpleNamespace:
    return SimpleNamespace(
        content=list(blocks),
        stop_reason="tool_use",
        usage=SimpleNamespace(
            input_tokens=1,
            output_tokens=1,
            cache_creation_input_tokens=0,
            cache_read_input_tokens=0,
        ),
    )


class FakeClient:
    def __init__(self, *scripted: SimpleNamespace):
        self._scripted = list(scripted)
        self.calls: list[dict[str, Any]] = []
        self.messages = SimpleNamespace(create=self._create)

    async def _create(self, **kwargs: Any) -> SimpleNamespace:
        self.calls.append(kwargs)
        if not self._scripted:
            raise AssertionError("more model calls than the script provides")
        return self._scripted.pop(0)


# --- the schema helper ----------------------------------------------------


def test_inline_defs_removes_every_ref() -> None:
    class Inner(BaseModel):
        k: str

    class Outer(BaseModel):
        rows: list[Inner]

    schema = inline_defs(Outer.model_json_schema())
    assert "$defs" not in schema
    assert "ref" not in json.dumps(schema).lower()
    assert schema["properties"]["rows"]["items"]["properties"]["k"]["type"] == "string"


def test_inline_defs_keeps_field_docs_next_to_a_ref() -> None:
    """Pydantic puts a field's description beside the $ref, not inside the def.

    Inlining has to merge those siblings in, or every nested field loses the
    description the model relies on to fill it correctly.
    """

    class Inner(BaseModel):
        k: str

    schema = inline_defs(
        {
            "properties": {"row": {"$ref": "#/$defs/Inner", "description": "the row"}},
            "$defs": {"Inner": Inner.model_json_schema()},
            "type": "object",
        }
    )
    assert schema["properties"]["row"]["description"] == "the row"
    assert schema["properties"]["row"]["properties"]["k"]["type"] == "string"


def test_emit_tool_schema_comes_from_the_model() -> None:
    tool = emit_tool("emit_role_fit", RoleFitResult, "d")
    assert set(tool) == {"name", "description", "input_schema"}
    assert set(tool["input_schema"]["properties"]) == set(RoleFitResult.model_fields)
    assert "self_reported_confidence" in tool["input_schema"]["required"]


# --- score_role_fit -------------------------------------------------------


async def test_score_role_fit_returns_validated_json(monkeypatch: pytest.MonkeyPatch) -> None:
    client = FakeClient(response(tool_use("emit_role_fit", VALID_FIT)))
    monkeypatch.setattr("app.agent.tools.role_fit.get_client", lambda: client)

    out = await call("score_role_fit", {"job_description": "Build agentic systems in Python." * 3})

    parsed = RoleFitResult.model_validate_json(out)
    assert parsed.overall == "partial"
    assert len(parsed.requirements) == 3
    assert parsed.requirements[0].verdict == "gap"
    assert parsed.gaps_to_state == ["No production multi-agent orchestration"]


async def test_score_role_fit_forces_the_tool(monkeypatch: pytest.MonkeyPatch) -> None:
    client = FakeClient(response(tool_use("emit_role_fit", VALID_FIT)))
    monkeypatch.setattr("app.agent.tools.role_fit.get_client", lambda: client)

    await call("score_role_fit", {"job_description": "Python and TypeScript agent work."})

    sent = client.calls[0]
    assert sent["tool_choice"] == {"type": "tool", "name": "emit_role_fit"}
    assert [t["name"] for t in sent["tools"]] == ["emit_role_fit"]
    assert "ref" not in json.dumps(sent["tools"]).lower()


async def test_score_role_fit_retries_once_with_the_validation_errors(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    bad = {**VALID_FIT, "requirements": [], "self_reported_confidence": 4.2}
    client = FakeClient(
        response(tool_use("emit_role_fit", bad)),
        response(tool_use("emit_role_fit", VALID_FIT)),
    )
    monkeypatch.setattr("app.agent.tools.role_fit.get_client", lambda: client)

    out = await call("score_role_fit", {"job_description": "Agentic Python role, Azure preferred."})

    assert RoleFitResult.model_validate_json(out).overall == "partial"
    assert len(client.calls) == 2
    retry = client.calls[1]["messages"][-1]["content"]
    assert "didn't validate" in retry
    assert "self_reported_confidence" in retry  # the model is told which field


async def test_score_role_fit_fails_loudly_after_two_bad_attempts(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    bad = {"overall": "nonsense"}
    client = FakeClient(
        response(tool_use("emit_role_fit", bad)),
        response(tool_use("emit_role_fit", bad)),
    )
    monkeypatch.setattr("app.agent.tools.role_fit.get_client", lambda: client)

    with pytest.raises(ToolError, match="could not produce a valid result"):
        await call("score_role_fit", {"job_description": "A role with requirements."})
    assert len(client.calls) == 2


async def test_score_role_fit_handles_no_tool_block(monkeypatch: pytest.MonkeyPatch) -> None:
    prose = SimpleNamespace(type="text", text="I'd rather chat.")
    client = FakeClient(response(prose), response(prose))
    monkeypatch.setattr("app.agent.tools.role_fit.get_client", lambda: client)

    with pytest.raises(ToolError, match="no structured output"):
        await call("score_role_fit", {"job_description": "A role with requirements."})


async def test_score_role_fit_backfills_the_role_title(monkeypatch: pytest.MonkeyPatch) -> None:
    client = FakeClient(response(tool_use("emit_role_fit", {**VALID_FIT, "role_title": None})))
    monkeypatch.setattr("app.agent.tools.role_fit.get_client", lambda: client)

    out = await call(
        "score_role_fit",
        {"job_description": "Senior role, Python heavy.", "role_title": "Applied AI Engineer"},
    )
    assert RoleFitResult.model_validate_json(out).role_title == "Applied AI Engineer"


async def test_score_role_fit_rejects_a_too_short_description() -> None:
    with pytest.raises(ToolError, match="invalid arguments"):
        await call("score_role_fit", {"job_description": "short"})


# --- draft_cover_letter ---------------------------------------------------


async def test_draft_cover_letter_returns_the_text(monkeypatch: pytest.MonkeyPatch) -> None:
    letter = SimpleNamespace(type="text", text="I build agentic systems, and here's why.")
    client = FakeClient(response(letter))
    monkeypatch.setattr("app.agent.tools.cover_letter.get_client", lambda: client)

    out = await call(
        "draft_cover_letter",
        {
            "job_description": "Applied AI Engineer, Python and TypeScript.",
            "company_name": "Acme",
            "role_title": "Applied AI Engineer",
        },
    )

    assert out == "I build agentic systems, and here's why."
    sent = client.calls[0]
    assert "tools" not in sent  # prose, not a schema
    assert "Acme" in sent["messages"][0]["content"]
    assert sent["system"][-1]["cache_control"] == {"type": "ephemeral"}


async def test_draft_cover_letter_handles_an_empty_response(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client = FakeClient(response())
    monkeypatch.setattr("app.agent.tools.cover_letter.get_client", lambda: client)

    out = await call(
        "draft_cover_letter", {"job_description": "A posting long enough to pass validation."}
    )
    assert "empty letter" in out
