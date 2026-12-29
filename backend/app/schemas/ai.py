"""Structured AI extraction schemas validated with Pydantic."""

from __future__ import annotations

from typing import Any, Literal
from pydantic import BaseModel, Field

PriorityLevel = Literal["critical", "high", "medium", "low", "memory"]
MemoryType = Literal["MEMORY", "TASK", "REMINDER", "EVENT", "NOTE"]
NotificationMode = Literal["notification", "alarm", "voice", "voice+notification"]


class ExtractedPerson(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    role: str = Field(default="Contact", max_length=80)
    facts: list[str] = Field(default_factory=list)


class ExtractedMemory(BaseModel):
    type: MemoryType = "MEMORY"
    title: str = Field(min_length=1, max_length=220)
    content: str = Field(min_length=1)
    person_name: str | None = None
    importance: PriorityLevel = "memory"
    source_context: str = ""
    metadata: dict[str, Any] = Field(default_factory=dict)


class ExtractedTask(BaseModel):
    title: str = Field(min_length=1, max_length=220)
    description: str = ""
    person_name: str | None = None
    due_date: str | None = None  # YYYY-MM-DD
    due_time: str | None = None  # HH:MM
    priority: Literal["critical", "high", "medium", "low"] = "medium"
    source_context: str = ""
    action_type: Literal["call", "message", "general"] = "general"


class ExtractedReminder(BaseModel):
    title: str = Field(min_length=1, max_length=220)
    message: str = Field(min_length=1)
    person_name: str | None = None
    due_date: str | None = None  # YYYY-MM-DD
    due_time: str | None = None  # HH:MM
    scheduled_at_iso: str | None = None
    priority: Literal["critical", "high", "medium", "low"] = "medium"
    notification_type: NotificationMode = "voice+notification"
    repeat_rule: str = "none"
    action_type: Literal["call", "message", "general"] = "general"
    source_context: str = ""


class ExtractedEvent(BaseModel):
    title: str = Field(min_length=1, max_length=220)
    description: str = ""
    event_type: Literal["meeting", "birthday", "appointment", "wedding", "deadline", "event"] = "event"
    event_date: str  # YYYY-MM-DD
    event_time: str | None = None
    location: str | None = None
    person_name: str | None = None
    suggest_reminder: bool = False
    source_context: str = ""


class ConversationAnalysisResult(BaseModel):
    """Structured JSON contract returned by every AI extraction provider."""

    summary: str = ""
    detected_tags: list[str] = Field(default_factory=list)
    memories: list[ExtractedMemory] = Field(default_factory=list)
    tasks: list[ExtractedTask] = Field(default_factory=list)
    reminders: list[ExtractedReminder] = Field(default_factory=list)
    events: list[ExtractedEvent] = Field(default_factory=list)
    people: list[ExtractedPerson] = Field(default_factory=list)
    important_information: list[str] = Field(default_factory=list)
    commitments: list[str] = Field(default_factory=list)
    follow_ups: list[str] = Field(default_factory=list)
    provider_used: str = "local"


class QuickCaptureRequest(BaseModel):
    text: str = Field(min_length=1, max_length=4000)
    language: str = "hinglish"
    source_type: str = "quick_input"
    speaker: str = "User"
    auto_create: bool = True


class AskMemoryRequest(BaseModel):
    query: str = Field(min_length=1, max_length=1000)
    language: str = "hinglish"


class LiveDetectRequest(BaseModel):
    transcript: str = Field(default="", max_length=10000)


class NightReviewRequest(BaseModel):
    text: str = Field(min_length=1, max_length=6000)
    language: str = "hinglish"
