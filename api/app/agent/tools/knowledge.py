"""search_knowledge — section lookup over the career knowledge file.

No vector database. The knowledge file is ~100 lines of headed markdown that
already fits in a cached prompt, so retrieval here is heading-aware term
scoring over a dozen sections. When the file outgrows that, this is the one
function to replace.

Sections are returned with their heading path so the model can cite them;
the grounding eval checks that every factual claim names a section.
"""

from __future__ import annotations

import functools
import math
import re
from typing import NamedTuple

from pydantic import BaseModel, Field

from app.agent.tools import register
from app.services.anthropic_client import MASON_KNOWLEDGE

_HEADING = re.compile(r"^(#{2,3})\s+(.*)$")
_WORD = re.compile(r"[a-z0-9+#.]+")
_STOPWORDS = frozenset(
    "a an and are as at be but by does do did for from has have he his how in into is it its "
    "mason of on or that the their there to was were what when where which who why with you your".split()
)
_MAX_SECTION_CHARS = 1500


class Section(NamedTuple):
    path: str
    level: int
    body: str

    @property
    def haystack(self) -> str:
        return f"{self.path}\n{self.body}".lower()


@functools.lru_cache(maxsize=1)
def sections() -> tuple[Section, ...]:
    """Split the knowledge file on its level 2 and 3 headings.

    A level 3 heading gets its parent prepended ("Career chapters > AKQA…")
    so a citation is unambiguous and a search for the parent still matches.
    """
    found: list[Section] = []
    parent = ""
    title: str | None = None
    level = 2
    buf: list[str] = []

    def flush() -> None:
        if title is not None:
            path = f"{parent} > {title}" if level == 3 and parent else title
            found.append(Section(path, level, "\n".join(buf).strip()))

    for line in MASON_KNOWLEDGE.splitlines():
        match = _HEADING.match(line)
        if match is None:
            buf.append(line)
            continue
        flush()
        level = len(match.group(1))
        title = match.group(2).strip()
        buf = []
        if level == 2:
            parent = title
    flush()
    return tuple(s for s in found if s.body or s.level == 2)


def _terms(query: str) -> list[str]:
    return [w for w in _WORD.findall(query.lower()) if len(w) > 2 and w not in _STOPWORDS]


def _idf(terms: list[str], corpus: tuple[Section, ...]) -> dict[str, float]:
    """Inverse document frequency, so common words don't decide the ranking.

    Without this, "Python FastAPI experience" ranks on "experience" — which
    appears in half the file — and returns the voice-and-tone section instead
    of the stack. Rare terms carry the query.
    """
    total = len(corpus)
    return {
        t: math.log(1 + total / (1 + sum(1 for s in corpus if t in s.haystack))) for t in set(terms)
    }


def _score(section: Section, terms: list[str], idf: dict[str, float]) -> float:
    """Presence per term, weighted by rarity. Heading hits count triple.

    Deliberately binary rather than counting occurrences: these sections are a
    handful of bullets each, so a word appearing twice is not twice as relevant,
    and counting lets a common word repeated beat the rare word that actually
    carries the query. "FastAPI experience" has to return the section naming
    FastAPI, not the one that says "experience" twice.
    """
    heading = section.path.lower()
    body = section.body.lower()
    return sum(
        idf[t] * (3 if t in heading else 0) + idf[t] * (1 if t in body else 0) for t in set(terms)
    )


class SearchKnowledgeArgs(BaseModel):
    query: str = Field(
        ...,
        min_length=2,
        max_length=300,
        description="What to look up, in a few words. Example: 'Python and FastAPI experience'.",
    )
    section: str | None = Field(
        default=None,
        max_length=120,
        description=(
            "Optional exact section to read instead of searching, e.g. 'Identity', "
            "'Stack snapshot', 'Education + certifications', 'What NOT to claim'."
        ),
    )
    limit: int = Field(default=3, ge=1, le=6, description="How many sections to return.")


def _index() -> str:
    """The section menu. Cheap, and it's what a term-match miss falls back to."""
    lines = [f"- {s.path}" for s in sections() if s.body]
    return "Sections in the knowledge file:\n" + "\n".join(lines)


def _render(matches: list[Section]) -> str:
    parts = []
    for section in matches:
        body = section.body[:_MAX_SECTION_CHARS]
        if len(section.body) > _MAX_SECTION_CHARS:
            body += "\n…(truncated)"
        parts.append(f"## {section.path}\n{body}")
    return "\n\n".join(parts)


async def search_knowledge(args: SearchKnowledgeArgs) -> str:
    all_sections = sections()

    if args.section:
        wanted = args.section.strip().lower()
        hits = [s for s in all_sections if wanted in s.path.lower() and s.body]
        if hits:
            return _render(hits[: args.limit])
        return f"No section named {args.section!r}.\n\n{_index()}"

    terms = _terms(args.query)
    idf = _idf(terms, all_sections)
    scored = [(s, _score(s, terms, idf)) for s in all_sections]
    # Skip headings with no body of their own (e.g. "Career chapters") — their
    # children carry the text and match on the parent name anyway.
    matches = [s for s, score in sorted(scored, key=lambda p: -p[1]) if score > 0 and s.body]

    if not matches:
        # Term overlap missing does NOT mean the fact is undocumented — "where
        # did he go to school" shares no words with "Education + certifications".
        # Return the index so the model re-reads by section instead of wrongly
        # reporting the fact as missing.
        return (
            f"No term match for {args.query!r}. This does not mean the fact is undocumented — "
            "call this tool again with `section` set to the most likely section below.\n\n"
            f"{_index()}"
        )
    return _render(matches[: args.limit])


register(
    name="search_knowledge",
    description=(
        "Look up documented facts about Mason's career in his knowledge file. "
        "Use this before stating any specific fact — role, date, employer, stack, metric. "
        "Returns markdown sections with their headings; cite the heading you used. "
        "If it reports no term match it returns the section index — call it again with "
        "`section` set, rather than concluding the fact is undocumented."
    ),
    args_model=SearchKnowledgeArgs,
    handler=search_knowledge,
)
