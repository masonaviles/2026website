from __future__ import annotations

import logging

from fastapi import APIRouter, HTTPException, Request, status

from app.agent.loop import run_agent
from app.core.config import settings
from app.core.rate_limit import limiter
from app.schemas.agent import AgentOut, AskIn
from app.services.anthropic_client import get_client
from app.services.turnstile import require_turnstile

router = APIRouter(prefix="/api/ai", tags=["ai"])
logger = logging.getLogger("mason.agent.route")


@router.post("/ask", response_model=AgentOut)
# Tighter than /chat: one request here is several model calls plus tool work.
@limiter.limit("20/day;6/hour")
async def ask(request: Request, payload: AskIn) -> AgentOut:
    """Tool-calling counterpart to /chat.

    Not streamed. The loop has to see a whole response before it knows
    whether a tool was requested, so there's nothing to stream until the
    run is over — and the trace is the point of this route.
    """
    if not settings.anthropic_api_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="ai agent is not configured (ANTHROPIC_API_KEY missing)",
        )
    await require_turnstile(request, payload.turnstile_token)

    messages = [{"role": m.role, "content": m.content} for m in payload.messages]
    try:
        result = await run_agent(messages, client=get_client())
    except Exception as exc:
        logger.exception("agent.run_failed")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"agent run failed: {exc}",
        ) from exc

    logger.info(
        "agent.run turns=%s tools=%s capped=%s usage=%s",
        result.turns,
        [s.tool for s in result.trace],
        result.stopped_at_cap,
        result.usage,
    )
    return result
