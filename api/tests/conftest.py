"""Shared test fixtures.

The suite used to lean on whatever `api/data/mason.db` happened to exist on the
developer's machine. CI checks out a fresh tree where neither the `data/`
directory (git can't track an empty dir) nor the `contacts` table exists, so
`test_contact_submission_persists_row` failed there while passing locally.

Point the engine at a throwaway SQLite file and build the schema from the
models. DATABASE_URL is set before any `app.*` import because
`app.core.config` instantiates its Settings singleton at import time.
"""

import os
import tempfile
from collections.abc import Iterator
from pathlib import Path

import pytest
from sqlalchemy import create_engine

_TMPDIR = tempfile.TemporaryDirectory()
_DB_PATH = Path(_TMPDIR.name) / "test.db"
os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{_DB_PATH}"

from app.db import models  # noqa: E402,F401 — registers tables on Base.metadata
from app.db.base import Base  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def _schema() -> Iterator[None]:
    """Create the schema once, synchronously — no event loop to coordinate."""
    sync_engine = create_engine(f"sqlite:///{_DB_PATH}")
    Base.metadata.create_all(sync_engine)
    sync_engine.dispose()
    yield
    _TMPDIR.cleanup()
