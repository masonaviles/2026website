"""Forced structured output: one Pydantic model, one guaranteed shape.

The model is given exactly one tool and told it must call it, so the reply
comes back as arguments matching a JSON schema instead of prose we'd have to
parse. The schema is generated from the Pydantic model that then validates
the result, so the shape the API enforces and the shape we accept are the
same object. A malformed result gets one retry with the validation errors
attached, then fails loudly.

Nested models are inlined before the schema goes out. Pydantic emits
`$defs`/`$ref` for them, which is valid JSON Schema, but inlining removes the
question of whether a given provider resolves refs — it's a dozen lines here
versus an unknown at request time.
"""

from __future__ import annotations

import json
import logging
from copy import deepcopy
from typing import Any

from pydantic import BaseModel, ValidationError

from app.agent import usage as usage_tracker
from app.agent.tools import ToolError

logger = logging.getLogger("mason.agent.structured")


def inline_defs(schema: dict[str, Any]) -> dict[str, Any]:
    """Resolve `#/$defs/...` references into the places that point at them."""
    defs = {k: v for k, v in schema.get("$defs", {}).items()}

    def walk(node: Any) -> Any:
        if isinstance(node, dict):
            ref = node.get("$ref")
            if isinstance(ref, str) and ref.startswith("#/$defs/"):
                target = deepcopy(defs[ref.rsplit("/", 1)[-1]])
                # Keep any sibling keys (description, default) that sit next to
                # the $ref — Pydantic puts field docs there.
                target.update({k: v for k, v in node.items() if k != "$ref"})
                return walk(target)
            return {k: walk(v) for k, v in node.items() if k != "$defs"}
        if isinstance(node, list):
            return [walk(v) for v in node]
        return node

    resolved: dict[str, Any] = walk(schema)
    resolved.pop("$defs", None)
    return resolved


def emit_tool(name: str, out_model: type[BaseModel], description: str) -> dict[str, Any]:
    schema = inline_defs(out_model.model_json_schema())
    schema.pop("title", None)
    return {"name": name, "description": description, "input_schema": schema}


async def emit[TOut: BaseModel](
    client: Any,
    *,
    model: str,
    system: Any,
    prompt: str,
    out_model: type[TOut],
    tool_name: str,
    description: str,
    max_tokens: int = 2000,
) -> TOut:
    """Make the model fill `out_model`. Raises ToolError if it can't, twice."""
    tool = emit_tool(tool_name, out_model, description)
    messages: list[Any] = [{"role": "user", "content": prompt}]
    last_error = ""

    for attempt in (1, 2):
        response = await client.messages.create(
            model=model,
            max_tokens=max_tokens,
            system=system,
            messages=messages,
            tools=[tool],
            tool_choice={"type": "tool", "name": tool_name},
        )
        usage_tracker.add(response.usage)
        blocks = [b for b in response.content if getattr(b, "type", None) == "tool_use"]
        if not blocks:
            last_error = "the model returned no structured output"
        else:
            raw = getattr(blocks[0], "input", None) or {}
            try:
                return out_model.model_validate(raw)
            except ValidationError as exc:
                last_error = json.dumps(exc.errors(include_url=False))[:800]

        logger.warning("structured.invalid attempt=%s tool=%s %s", attempt, tool_name, last_error)
        if attempt == 1:
            messages.append(
                {
                    "role": "user",
                    "content": (
                        f"That didn't validate against the schema: {last_error}\n"
                        f"Call {tool_name} again with every required field correct."
                    ),
                }
            )

    raise ToolError(f"{tool_name} could not produce a valid result: {last_error}")
