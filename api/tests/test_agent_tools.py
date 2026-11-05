"""Agent tool registry, search_knowledge and list_projects.

These are the checks that fail if the tool layer breaks: schemas the API can
actually accept, arguments validated before a handler runs, retrieval that
never reports a documented fact as missing, and SQL filters the model can't
talk its way around.
"""

from __future__ import annotations

from collections.abc import AsyncIterator
from datetime import date

import pytest
from sqlalchemy import delete

from app.agent.tools import ToolError, call, get, load_all, names, schemas
from app.db.engine import SessionLocal
from app.db.models.project import Project

load_all()


@pytest.fixture
async def projects() -> AsyncIterator[None]:
    """Three rows chosen to exercise every filter branch."""
    rows = [
        Project(
            name="Ongoing Python thing",
            summary="An ongoing Python project.",
            role="Sole engineer",
            stack="python,fastapi,postgres",
            started=date(2026, 1, 1),
            ended=None,
        ),
        Project(
            name="Finished React thing",
            summary="A React project that ended.",
            role="Lead engineer",
            company="Some Agency",
            stack="react,typescript",
            started=date(2023, 1, 1),
            ended=date(2024, 6, 1),
        ),
        Project(
            name="Finished Python thing",
            summary="A Python project that ended.",
            role="Contractor",
            stack="python,django",
            started=date(2022, 1, 1),
            ended=date(2023, 1, 1),
        ),
    ]
    async with SessionLocal() as session:
        session.add_all(rows)
        await session.commit()
    yield
    async with SessionLocal() as session:
        await session.execute(delete(Project))
        await session.commit()


# --- registry -------------------------------------------------------------


def test_every_tool_is_registered() -> None:
    assert set(names()) == {
        "search_knowledge",
        "list_projects",
        "score_role_fit",
        "draft_cover_letter",
    }


def test_schemas_are_shaped_for_the_api() -> None:
    for schema in schemas():
        assert set(schema) == {"name", "description", "input_schema"}
        assert schema["input_schema"]["type"] == "object"
        assert schema["description"].strip()
        # The schema the API sees comes from the same model that validates the
        # response, so the two can't drift.
        assert schema["input_schema"]["properties"]


def test_schema_properties_match_the_pydantic_model() -> None:
    tool = get("list_projects")
    assert tool is not None
    by_name = {s["name"]: s for s in schemas()}
    assert set(by_name["list_projects"]["input_schema"]["properties"]) == set(
        tool.args_model.model_fields
    )


async def test_unknown_tool_raises() -> None:
    with pytest.raises(ToolError, match="unknown tool"):
        await call("delete_everything", {})


async def test_bad_arguments_are_rejected_before_the_handler_runs() -> None:
    with pytest.raises(ToolError, match="invalid arguments"):
        await call("list_projects", {"since": 1900})
    with pytest.raises(ToolError, match="invalid arguments"):
        await call("search_knowledge", {"query": "x"})  # min_length=2
    with pytest.raises(ToolError, match="invalid arguments"):
        await call("search_knowledge", {})  # query is required


# --- search_knowledge -----------------------------------------------------


async def test_search_finds_a_documented_fact() -> None:
    out = await call("search_knowledge", {"query": "FastAPI and Django"})
    assert "FastAPI" in out
    assert out.startswith("## ")  # headings present, so the answer can cite one


async def test_section_lookup_returns_that_section() -> None:
    out = await call("search_knowledge", {"query": "education", "section": "Education"})
    assert "University of Georgia" in out


async def test_a_term_miss_returns_the_index_not_a_false_negative() -> None:
    """"where did he go to school" shares no words with "Education + certifications".

    A miss must not read as "this fact isn't documented" — that's a worse
    failure than a guess, because it sounds authoritative.
    """
    out = await call("search_knowledge", {"query": "where did he go to school"})
    assert "does not mean the fact is undocumented" in out
    assert "Education + certifications" in out


async def test_unknown_section_lists_the_real_ones() -> None:
    out = await call("search_knowledge", {"query": "anything", "section": "Salary history"})
    assert "No section named" in out
    assert "Identity" in out


async def test_common_words_do_not_decide_the_ranking() -> None:
    """Without IDF, "experience" outranks "fastapi" and retrieval returns prose."""
    out = await call("search_knowledge", {"query": "FastAPI experience", "limit": 1})
    assert "fastapi" in out.lower()


# --- list_projects --------------------------------------------------------


async def test_stack_filter_runs_in_sql(projects: None) -> None:
    out = await call("list_projects", {"stack": "python"})
    assert "Ongoing Python thing" in out
    assert "Finished Python thing" in out
    assert "Finished React thing" not in out


async def test_stack_filter_is_case_insensitive(projects: None) -> None:
    out = await call("list_projects", {"stack": "PostgreS"})
    assert "Ongoing Python thing" in out


async def test_role_filter(projects: None) -> None:
    out = await call("list_projects", {"role": "lead"})
    assert "Finished React thing" in out
    assert "Ongoing Python thing" not in out


async def test_since_treats_null_end_date_as_ongoing(projects: None) -> None:
    out = await call("list_projects", {"since": 2030})
    assert "Ongoing Python thing" in out
    assert "Finished React thing" not in out
    assert "Finished Python thing" not in out


async def test_since_includes_projects_that_ended_after_it(projects: None) -> None:
    out = await call("list_projects", {"since": 2024})
    assert "Finished React thing" in out  # ended 2024-06
    assert "Finished Python thing" not in out  # ended 2023-01


async def test_combined_filters(projects: None) -> None:
    out = await call("list_projects", {"stack": "python", "since": 2030})
    assert "1 match" in out
    assert "Ongoing Python thing" in out


async def test_no_match_says_so_instead_of_substituting(projects: None) -> None:
    out = await call("list_projects", {"stack": "kubernetes"})
    assert "0 match" in out
    assert "No projects match" in out
    for name in ("Ongoing Python thing", "Finished React thing", "Finished Python thing"):
        assert name not in out


async def test_limit_is_respected(projects: None) -> None:
    out = await call("list_projects", {"limit": 1})
    assert out.count("### ") == 1
