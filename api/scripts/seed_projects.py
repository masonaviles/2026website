"""Seed the projects table.

VERIFY THIS DATA before demoing it. Rows are drawn from app/prompts/
mason_knowledge.md and from repos on disk; the ones marked TODO have a
summary that's right and dates that aren't filled in. Nothing here should
be a fact you can't back up in an interview.

    uv run python scripts/seed_projects.py          # insert missing rows
    uv run python scripts/seed_projects.py --reset  # wipe and reinsert
"""

from __future__ import annotations

import argparse
import asyncio
from datetime import date

from sqlalchemy import delete, select

from app.db.engine import SessionLocal
from app.db.models.project import Project

PROJECTS: list[dict[str, object]] = [
    {
        "name": "mason.os",
        "summary": (
            "Personal platform at gitaddmason.dev. FastAPI backend with an Anthropic-backed "
            "chat assistant and cover-letter generator, prompt caching with the cached block "
            "ordered last, per-request token accounting surfaced to the UI, Turnstile and rate "
            "limiting on the AI routes. Next.js front end. Containerized, CI runs ruff and pytest."
        ),
        "role": "Sole engineer",
        "company": None,
        "stack": "python,fastapi,pydantic,sqlalchemy,alembic,anthropic,typescript,next.js,react,docker,fly.io,netlify",
        "url": "https://gitaddmason.dev",
        "started": date(2026, 5, 1),
        "ended": None,
    },
    {
        "name": "superCMO MCP server",
        "summary": (
            "Model Context Protocol server with a tool registry and 15 tools across research, "
            "job search, calendar, transcription, captioning and video/image processing. The "
            "registry is the part that matters: tools register themselves, the server reads the "
            "registry for tools/list and tools/call, so adding a tool never touches the loop."
        ),
        "role": "Sole engineer",
        "company": None,
        "stack": "python,mcp,model context protocol,ffmpeg,whisper",
        "url": None,
        "started": None,  # TODO verify
        "ended": None,
    },
    {
        "name": "Beyond The Man Box — paid AI assessment",
        "summary": (
            "Co-founder and only engineer. Free 15-question quiz into a paid Sabotage Archetype "
            "assessment: answers go to a serverless function, Claude API returns a personalized "
            "report, delivered as a PDF by email. Owned prompt design and iteration, token cost "
            "controls, server-side key handling, Stripe checkout and the front end. Real paying "
            "customers."
        ),
        "role": "Co-founder, sole engineer",
        "company": "Beyond The Man Box",
        "stack": "python,anthropic,claude,supabase,postgres,row level security,stripe,astro,react,typescript",
        "url": None,
        "started": None,  # TODO verify
        "ended": None,
    },
    {
        "name": "Golf venue ticketing platform",
        "summary": (
            "End-to-end ticketing: point of sale, admin dashboard and online checkout on FastAPI "
            "and Postgres."
        ),
        "role": "Lead engineer",
        "company": None,
        "stack": "python,fastapi,postgres",
        "url": None,
        "started": None,  # TODO verify
        "ended": None,
    },
    {
        "name": "Creator marketplace",
        "summary": "Two-sided creator marketplace on Django and Postgres.",
        "role": "Lead engineer",
        "company": None,
        "stack": "python,django,postgres",
        "url": None,
        "started": None,  # TODO verify
        "ended": None,
    },
    {
        "name": "Apple-account frontend architecture",
        "summary": (
            "Owned frontend architecture for Apple-account internal apps and prototype tools "
            "end to end. Built React dashboards and report-builder apps giving Apple Dev "
            "Engineering leads real-time project visibility. Led the email engineering team "
            "across high-volume marketing and transactional programs."
        ),
        "role": "Software Engineer Lead",
        "company": "AKQA Group",
        "stack": "react,next.js,vue,nuxt,typescript,email engineering,design systems",
        "url": None,
        "started": date(2025, 3, 1),
        "ended": date(2026, 3, 1),
    },
    {
        "name": "Federal agency Drupal frontends",
        "summary": (
            "Senior frontend engineer on federal environmental and weather agency sites, built "
            "to Section 508 / WCAG 2.1 AA."
        ),
        "role": "Senior Frontend Drupal Engineer",
        "company": "Aleut Federal",
        "stack": "drupal,php,javascript,accessibility,wcag,section 508",
        "url": None,
        "started": date(2024, 9, 1),
        "ended": date(2025, 3, 1),
    },
]


async def seed(reset: bool) -> None:
    async with SessionLocal() as session:
        if reset:
            await session.execute(delete(Project))
            await session.commit()

        existing = set((await session.execute(select(Project.name))).scalars())
        added = 0
        for row in PROJECTS:
            if row["name"] in existing:
                continue
            session.add(Project(**row))
            added += 1
        await session.commit()

        total = len((await session.execute(select(Project.id))).scalars().all())
        print(f"added {added}, {total} project(s) in the table")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--reset", action="store_true", help="delete all rows first")
    asyncio.run(seed(parser.parse_args().reset))
