"""score_role_fit — assess a job description against documented experience.

A tool that calls the model, with its output shape forced by a schema
generated from the Pydantic model that validates it. The interesting part
isn't the assessment, it's that the assessment can't come back malformed:
either it validates or the tool fails, and the agent is told why.
"""

from __future__ import annotations

from pydantic import BaseModel, Field

from app.agent.structured import emit
from app.agent.tools import register
from app.schemas.agent import RoleFitResult
from app.services.anthropic_client import MODEL_CHAT, chat_system_blocks, get_client

_INSTRUCTIONS = (
    "Assess the job description below against Mason's documented experience only. "
    "Pull 3 to 10 of the most load-bearing requirements out of the posting, in the "
    "posting's own words where you can. For each, give a verdict and the evidence: "
    "name the knowledge-file section or the project it comes from. Where there is no "
    "documented evidence, the verdict is 'gap' and the evidence is 'not documented' — "
    "never infer experience from an adjacent skill. List the gaps worth stating up "
    "front. Be accurate rather than flattering; a fit report that oversells is worse "
    "than useless because it gets found out in the interview."
)

_EMIT_DESCRIPTION = (
    "Report the role-fit assessment. Every requirement needs a verdict and evidence."
)


class ScoreRoleFitArgs(BaseModel):
    job_description: str = Field(
        ...,
        min_length=20,
        max_length=12000,
        description="The posting text, pasted as-is.",
    )
    role_title: str | None = Field(
        default=None,
        max_length=200,
        description="The role title, if the posting names one.",
    )


async def score_role_fit(args: ScoreRoleFitArgs) -> str:
    prompt = f"{_INSTRUCTIONS}\n\n--- JOB DESCRIPTION ---\n{args.job_description}"
    if args.role_title:
        prompt += f"\n\n--- ROLE TITLE ---\n{args.role_title}"

    result = await emit(
        get_client(),
        model=MODEL_CHAT,
        system=chat_system_blocks(),
        prompt=prompt,
        out_model=RoleFitResult,
        tool_name="emit_role_fit",
        description=_EMIT_DESCRIPTION,
    )
    if args.role_title and not result.role_title:
        result.role_title = args.role_title
    return result.model_dump_json(indent=2)


register(
    name="score_role_fit",
    description=(
        "Assess a pasted job description against Mason's documented experience. "
        "Call this whenever the user provides a job posting or asks whether he fits a role. "
        "Returns JSON: per-requirement verdict ('strong', 'partial' or 'gap') with the "
        "evidence behind it, the gaps worth stating up front, and an overall verdict. "
        "Report the gaps it returns — do not quietly drop them."
    ),
    args_model=ScoreRoleFitArgs,
    handler=score_role_fit,
)
