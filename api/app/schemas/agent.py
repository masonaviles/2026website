from typing import Any, Literal

from pydantic import BaseModel, Field


class TraceStep(BaseModel):
    """One tool call, as it happened. This is what the playground renders."""

    turn: int
    tool: str
    args: dict[str, Any]
    ok: bool
    result: str
    ms: int


class AgentOut(BaseModel):
    text: str
    trace: list[TraceStep] = Field(default_factory=list)
    usage: dict[str, int] = Field(default_factory=dict)
    turns: int
    stopped_at_cap: bool = False


class AskIn(BaseModel):
    """Same shape as ChatIn — the agent route takes a conversation, not a prompt."""

    messages: list["AskMessage"] = Field(..., min_length=1, max_length=20)
    turnstile_token: str | None = Field(default=None, max_length=4000)


class AskMessage(BaseModel):
    role: str = Field(..., pattern="^(user|assistant)$")
    content: str = Field(..., min_length=1, max_length=4000)


AskIn.model_rebuild()


class RequirementFit(BaseModel):
    """One requirement lifted from the job description, assessed."""

    requirement: str = Field(..., max_length=300)
    verdict: Literal["strong", "partial", "gap"]
    evidence: str = Field(
        ...,
        max_length=600,
        description=(
            "The documented experience that supports the verdict — name the knowledge-file "
            "section or the project. Say 'not documented' when there is none."
        ),
    )


class RoleFitResult(BaseModel):
    role_title: str | None = Field(default=None, max_length=200)
    overall: Literal["strong", "partial", "weak"]
    requirements: list[RequirementFit] = Field(..., min_length=3, max_length=10)
    gaps_to_state: list[str] = Field(
        default_factory=list,
        max_length=5,
        description="Gaps worth stating up front rather than letting an interviewer find them.",
    )
    self_reported_confidence: float = Field(
        ...,
        ge=0.0,
        le=1.0,
        description=(
            "The model's own confidence. Named for what it is: self-reported and not "
            "calibrated against anything. Do not present it as a probability."
        ),
    )
