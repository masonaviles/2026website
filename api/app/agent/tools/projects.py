"""list_projects — deterministic project lookup in SQL.

The determinism boundary, made concrete: the model chooses the filter, the
database decides what matches. A prompt or model change cannot alter which
projects come back, which is the whole reason this is a tool and not a
paragraph in the system prompt.
"""

from __future__ import annotations

from datetime import date

from pydantic import BaseModel, Field
from sqlalchemy import or_, select

from app.agent.tools import register
from app.db.engine import SessionLocal
from app.db.models.project import Project


class ListProjectsArgs(BaseModel):
    stack: str | None = Field(
        default=None,
        max_length=60,
        description=(
            "One technology to filter on, e.g. 'python', 'fastapi', 'react', 'postgres', "
            "'anthropic', 'mcp'. Matched case-insensitively against each project's stack list. "
            "One term only — pass the most specific one."
        ),
    )
    role: str | None = Field(
        default=None,
        max_length=60,
        description="Filter on role, e.g. 'lead', 'sole engineer', 'co-founder'.",
    )
    since: int | None = Field(
        default=None,
        ge=2000,
        le=2100,
        description="Only projects still active in or after this year. Ongoing projects always match.",
    )
    limit: int = Field(default=10, ge=1, le=25)


def _describe(args: ListProjectsArgs) -> str:
    parts = []
    if args.stack:
        parts.append(f"stack contains {args.stack!r}")
    if args.role:
        parts.append(f"role contains {args.role!r}")
    if args.since:
        parts.append(f"active in or after {args.since}")
    return " and ".join(parts) if parts else "no filter"


async def list_projects(args: ListProjectsArgs) -> str:
    stmt = select(Project)

    if args.stack:
        stmt = stmt.where(Project.stack.ilike(f"%{args.stack.strip().lower()}%"))
    if args.role:
        stmt = stmt.where(Project.role.ilike(f"%{args.role.strip().lower()}%"))
    if args.since:
        # NULL `ended` means ongoing, so it satisfies every `since`.
        stmt = stmt.where(or_(Project.ended.is_(None), Project.ended >= date(args.since, 1, 1)))

    stmt = stmt.order_by(Project.ended.is_(None).desc(), Project.ended.desc(), Project.name)

    async with SessionLocal() as session:
        rows = list((await session.execute(stmt.limit(args.limit))).scalars())

    header = f"Filter: {_describe(args)} — {len(rows)} match(es)."
    if not rows:
        return (
            f"{header} No projects match. Say that plainly; do not substitute a project "
            "that does not match the filter."
        )

    lines = [header, ""]
    for p in rows:
        when = "ongoing" if p.ended is None else f"to {p.ended.year}"
        if p.started:
            when = f"{p.started.year} {when}"
        where = f" · {p.company}" if p.company else ""
        lines.append(f"### {p.name} ({when}){where}")
        lines.append(f"- Role: {p.role}")
        lines.append(f"- Stack: {p.stack}")
        if p.url:
            lines.append(f"- URL: {p.url}")
        lines.append(f"- {p.summary}")
        lines.append("")
    return "\n".join(lines).strip()


register(
    name="list_projects",
    description=(
        "List Mason's shipped projects, filtered by technology, role or recency. "
        "Use this for any 'what has he built with X' or 'show me his Y work' question — "
        "the filter runs in SQL, so the result is authoritative. "
        "If it returns no matches, say so instead of naming a project it didn't return."
    ),
    args_model=ListProjectsArgs,
    handler=list_projects,
)
