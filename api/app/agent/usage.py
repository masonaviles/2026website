"""Per-run token accounting.

score_role_fit and draft_cover_letter call the model themselves, so counting
only the loop's own calls would understate a run's cost — badly, since the
nested calls use the same cached prefix and can be the larger half. Tools
return strings, so rather than change every handler's signature the totals
live in a ContextVar the loop resets at the start of each run.

A ContextVar is per-task, and the loop awaits its tools in its own task, so
two concurrent requests can't add to each other's totals.
"""

from __future__ import annotations

from contextvars import ContextVar
from typing import Any

KEYS = (
    "input_tokens",
    "output_tokens",
    "cache_creation_input_tokens",
    "cache_read_input_tokens",
)

_totals: ContextVar[dict[str, int]] = ContextVar("agent_usage")


def _current() -> dict[str, int] | None:
    """The run in progress, or None outside one. ContextVar.get() raises."""
    try:
        return _totals.get()
    except LookupError:
        return None


def start() -> None:
    """Begin a run. Call once per agent run, before any model call."""
    _totals.set(dict.fromkeys(KEYS, 0))


def add(usage: Any) -> None:
    """Fold one API response's usage into the running totals.

    Safe to call outside a run — a tool exercised on its own just no-ops.
    """
    from app.services.anthropic_client import usage_to_dict

    totals = _current()
    if totals is None:
        return
    for key, value in usage_to_dict(usage).items():
        if key in totals and isinstance(value, int):
            totals[key] += value


def totals() -> dict[str, int]:
    return dict(_current() or dict.fromkeys(KEYS, 0))
