"""Fixtures for the live eval suite.

These are not unit tests. They call the real API and run the real tools, which
is the only way to catch the failures that matter here: a prompt change that
stops the model reaching for a tool, or a model upgrade that starts inventing
experience Mason doesn't have. A scripted fake client can't fail that way.

`testpaths` in pyproject points at tests/ only, so `uv run pytest -q` never
picks these up. CI runs them by path in a job of their own.

Two things get set up: a throwaway database seeded with the real project rows
(the SQL tool is half of what's under test), and a skip if there's no API key,
so a fork PR without repository secrets doesn't go red for the wrong reason.
"""

from __future__ import annotations

import os
import sys
import tempfile
from collections.abc import Iterator
from pathlib import Path

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

_API_DIR = Path(__file__).resolve().parents[1]
# scripts/ is neither a package nor installed, and the seed rows live there.
# Importing them beats a second copy that drifts out of sync with the real data.
sys.path.insert(0, str(_API_DIR))

_TMPDIR = tempfile.TemporaryDirectory()
_DB_PATH = Path(_TMPDIR.name) / "evals.db"
os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{_DB_PATH}"

from app.core.config import settings  # noqa: E402
from app.db import models  # noqa: E402,F401 — registers tables on Base.metadata
from app.db.base import Base  # noqa: E402
from app.db.models.project import Project  # noqa: E402
from scripts.seed_projects import PROJECTS  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def _seeded_db() -> Iterator[None]:
    sync_engine = create_engine(f"sqlite:///{_DB_PATH}")
    Base.metadata.create_all(sync_engine)
    with Session(sync_engine) as session:
        session.add_all([Project(**row) for row in PROJECTS])
        session.commit()
    sync_engine.dispose()
    yield
    _TMPDIR.cleanup()


@pytest.fixture(scope="session", autouse=True)
def _require_api_key() -> None:
    if not settings.anthropic_api_key:
        pytest.skip("ANTHROPIC_API_KEY not set — live evals skipped")
