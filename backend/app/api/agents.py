"""Future AI Agent extension interface discovery endpoint."""

from __future__ import annotations

from fastapi import APIRouter, Depends

from app.auth.deps import get_current_user
from app.models.entities import User
from app.services.agents import REGISTERED_AGENTS

router = APIRouter(prefix="/api/agents", tags=["future-agents"])


@router.get("")
def list_future_agents(_current_user: User = Depends(get_current_user)):
    return {
        "items": [
            {
                "agent_id": a.agent_id,
                "display_name": a.display_name,
                "description": a.description,
                "status": "interface_ready_mvp",
                "requires_explicit_consent": True,
            }
            for a in REGISTERED_AGENTS
        ]
    }
