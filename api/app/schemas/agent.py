from typing import Any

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
