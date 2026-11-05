"""Tool registry for the agent loop.

Same shape as the superCMO MCP registry — a dict of name -> (schema, handler) —
with one addition: every tool declares a Pydantic input model, and `call()`
validates the model's arguments against it before the handler runs. The model
picks the tool and fills the arguments; it never gets to hand a handler
arguments we haven't checked.

Tool modules register themselves at import. `load_all()` imports them so a
caller doesn't have to know the module names.
"""

from __future__ import annotations

from collections.abc import Awaitable, Callable
from typing import Any, NamedTuple

from pydantic import BaseModel, ValidationError

Handler = Callable[[Any], Awaitable[str]]


class Tool(NamedTuple):
    name: str
    description: str
    args_model: type[BaseModel]
    handler: Handler


class ToolError(Exception):
    """Raised for a bad tool name or arguments that fail validation.

    The loop catches this and feeds the message back to the model as a
    tool_result with is_error set, which is how it gets a chance to retry.
    """


_TOOLS: dict[str, Tool] = {}


def register[TArgs: BaseModel](
    name: str,
    description: str,
    args_model: type[TArgs],
    handler: Callable[[TArgs], Awaitable[str]],
) -> None:
    if name in _TOOLS:
        raise ValueError(f"tool {name!r} is already registered")
    _TOOLS[name] = Tool(name, description, args_model, handler)


def schemas() -> list[dict[str, Any]]:
    """Anthropic tool definitions, derived from each tool's Pydantic model.

    One source of truth: the model generates the JSON schema the API sees and
    validates what comes back, so the two can't drift.
    """
    out: list[dict[str, Any]] = []
    for tool in _TOOLS.values():
        schema = tool.args_model.model_json_schema()
        schema.pop("title", None)
        out.append(
            {
                "name": tool.name,
                "description": tool.description,
                "input_schema": schema,
            }
        )
    return out


def names() -> list[str]:
    return list(_TOOLS)


def get(name: str) -> Tool | None:
    return _TOOLS.get(name)


async def call(name: str, raw_args: dict[str, Any] | None) -> str:
    """Validate then run. Raises ToolError for anything the model got wrong."""
    tool = _TOOLS.get(name)
    if tool is None:
        raise ToolError(f"unknown tool {name!r}; available: {', '.join(_TOOLS) or 'none'}")
    try:
        args = tool.args_model.model_validate(raw_args or {})
    except ValidationError as exc:
        raise ToolError(f"invalid arguments for {name!r}: {exc.errors(include_url=False)}") from exc
    return await tool.handler(args)


def load_all() -> None:
    """Import every tool module so registration happens. Idempotent."""
    from app.agent.tools import (  # noqa: F401
        cover_letter,
        knowledge,
        projects,
        role_fit,
    )


def _reset_for_tests() -> None:
    _TOOLS.clear()
