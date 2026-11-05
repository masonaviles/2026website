from datetime import date

from sqlalchemy import Date, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class Project(Base):
    """A shipped project the agent can filter deterministically.

    This table exists so eligibility-style questions ("which Python projects
    since 2024?") are answered by SQL, not by the model. The model picks the
    filter; the database decides what matches.
    """

    __tablename__ = "projects"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    summary: Mapped[str] = mapped_column(String(600), nullable=False)
    role: Mapped[str] = mapped_column(String(120), nullable=False)
    company: Mapped[str | None] = mapped_column(String(160), nullable=True)
    # Lowercase comma-separated technologies. A join table would be correct and
    # is unnecessary at this size; LIKE over a normalized string is enough for
    # one filter on a dozen rows.
    # ponytail: CSV stack column, normalize into a join table if filters get compound.
    stack: Mapped[str] = mapped_column(String(400), nullable=False)
    url: Mapped[str | None] = mapped_column(String(300), nullable=True)
    started: Mapped[date | None] = mapped_column(Date, nullable=True)
    # NULL means ongoing, which is why the `since` filter treats it as current.
    ended: Mapped[date | None] = mapped_column(Date, nullable=True)
