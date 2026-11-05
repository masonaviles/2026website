"""draft_cover_letter — the existing cover-letter path, callable by the agent.

Same system prompt and model as POST /api/ai/cover-letter, so a letter the
agent drafts reads identically to one the form produces. Non-streaming here:
the agent needs the whole letter before it can say anything about it.
"""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field

from app.agent import usage as usage_tracker
from app.agent.tools import register
from app.services.anthropic_client import MODEL_LETTER, cover_letter_system_blocks, get_client

MAX_TOKENS = 1200


class DraftCoverLetterArgs(BaseModel):
    job_description: str = Field(..., min_length=20, max_length=12000)
    company_name: str | None = Field(default=None, max_length=120)
    role_title: str | None = Field(default=None, max_length=160)


async def draft_cover_letter(args: DraftCoverLetterArgs) -> str:
    parts = [f"--- JOB DESCRIPTION ---\n{args.job_description}"]
    if args.company_name:
        parts.append(f"Company: {args.company_name}")
    if args.role_title:
        parts.append(f"Role: {args.role_title}")

    system: Any = cover_letter_system_blocks()
    response = await get_client().messages.create(
        model=MODEL_LETTER,
        max_tokens=MAX_TOKENS,
        system=system,
        messages=[{"role": "user", "content": "\n\n".join(parts)}],
    )
    usage_tracker.add(response.usage)
    letter = "\n".join(
        getattr(b, "text", "") for b in response.content if getattr(b, "type", None) == "text"
    ).strip()
    return letter or "The model returned an empty letter."


register(
    name="draft_cover_letter",
    description=(
        "Write a cover letter in Mason's voice for a pasted job description. "
        "Only call this when the user asks for a letter — it is the most expensive tool here. "
        "For 'does he fit this role?' use score_role_fit instead."
    ),
    args_model=DraftCoverLetterArgs,
    handler=draft_cover_letter,
)
