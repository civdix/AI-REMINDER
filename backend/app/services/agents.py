"""Future AI Agent extension interfaces (NOT executed in MVP)."""

from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any


class FutureAgentInterface(ABC):
    """Clean contract for future autonomous execution agents."""

    agent_id: str
    display_name: str
    description: str

    @abstractmethod
    def prepare_action(self, context: dict[str, Any]) -> dict[str, Any]:
        raise NotImplementedError


class CallingAgentStub(FutureAgentInterface):
    agent_id = "ai_calling_agent"
    display_name = "AI Calling Agent"
    description = "Confirms appointments or makes follow-up calls after explicit user approval."

    def prepare_action(self, context: dict[str, Any]) -> dict[str, Any]:
        return {"agent": self.agent_id, "status": "not_enabled_in_mvp", "requires_user_confirmation": True, "preview": context}


class WhatsAppAgentStub(FutureAgentInterface):
    agent_id = "whatsapp_agent"
    display_name = "WhatsApp Agent"
    description = "Drafts and sends follow-up messages via WhatsApp Business API after user confirmation."

    def prepare_action(self, context: dict[str, Any]) -> dict[str, Any]:
        return {"agent": self.agent_id, "status": "not_enabled_in_mvp", "requires_user_confirmation": True, "preview": context}


class EmailAgentStub(FutureAgentInterface):
    agent_id = "email_agent"
    display_name = "Email Agent"
    description = "Sends documents and meeting follow-ups with explicit user review."

    def prepare_action(self, context: dict[str, Any]) -> dict[str, Any]:
        return {"agent": self.agent_id, "status": "not_enabled_in_mvp", "requires_user_confirmation": True, "preview": context}


class CalendarAgentStub(FutureAgentInterface):
    agent_id = "calendar_agent"
    display_name = "Calendar Sync Agent"
    description = "Two-way sync with Google/Outlook/CalDAV calendars when enabled."

    def prepare_action(self, context: dict[str, Any]) -> dict[str, Any]:
        return {"agent": self.agent_id, "status": "not_enabled_in_mvp", "requires_user_confirmation": True, "preview": context}


REGISTERED_AGENTS: list[FutureAgentInterface] = [
    CallingAgentStub(),
    WhatsAppAgentStub(),
    EmailAgentStub(),
    CalendarAgentStub(),
]
