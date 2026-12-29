"""CRUD schemas for conversations, memories, tasks, reminders, events, people, notifications."""

from __future__ import annotations

from datetime import datetime
from typing import Any
from pydantic import BaseModel, Field


class TranscriptLineIn(BaseModel):
    speaker: str = "Speaker"
    text: str = Field(min_length=1)
    timestamp_offset_seconds: float = 0.0


class ConversationCreate(BaseModel):
    title: str | None = Field(default=None, max_length=200)
    language: str = "hinglish"
    source_type: str = "recording"
    duration_seconds: int = 0
    consent_acknowledged: bool = True
    transcript_text: str = ""
    transcript_lines: list[TranscriptLineIn] = Field(default_factory=list)
    auto_analyze: bool = True


class ConversationUpdate(BaseModel):
    title: str | None = Field(default=None, max_length=200)
    summary: str | None = None


class MemoryCreate(BaseModel):
    type: str = "MEMORY"
    title: str = Field(min_length=1, max_length=220)
    content: str = Field(min_length=1)
    person_id: str | None = None
    importance: str = "memory"
    source_context: str | None = None
    expires_at: datetime | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)


class MemoryUpdate(BaseModel):
    type: str | None = None
    title: str | None = Field(default=None, max_length=220)
    content: str | None = None
    person_id: str | None = None
    importance: str | None = None
    source_context: str | None = None
    expires_at: datetime | None = None


class TaskCreate(BaseModel):
    title: str = Field(min_length=1, max_length=220)
    description: str | None = None
    person_id: str | None = None
    due_date: str | None = None
    due_time: str | None = None
    priority: str = "medium"
    source_context: str | None = None
    create_reminder: bool = False
    notification_type: str = "voice+notification"


class TaskUpdate(BaseModel):
    title: str | None = Field(default=None, max_length=220)
    description: str | None = None
    person_id: str | None = None
    due_date: str | None = None
    due_time: str | None = None
    priority: str | None = None
    status: str | None = None
    source_context: str | None = None


class ReminderCreate(BaseModel):
    title: str = Field(min_length=1, max_length=220)
    message: str = Field(min_length=1)
    scheduled_at: datetime
    notification_type: str = "voice+notification"
    priority: str = "medium"
    repeat_rule: str = "none"
    task_id: str | None = None
    person_id: str | None = None
    source_context: str | None = None
    action_type: str | None = "general"
    action_target: str | None = None


class ReminderUpdate(BaseModel):
    title: str | None = Field(default=None, max_length=220)
    message: str | None = None
    scheduled_at: datetime | None = None
    notification_type: str | None = None
    priority: str | None = None
    status: str | None = None
    repeat_rule: str | None = None
    person_id: str | None = None
    source_context: str | None = None


class SnoozeRequest(BaseModel):
    minutes: int | None = None
    tomorrow: bool = False
    custom_scheduled_at: datetime | None = None


class EventCreate(BaseModel):
    title: str = Field(min_length=1, max_length=220)
    description: str | None = None
    event_type: str = "event"
    event_date: str
    event_time: str | None = None
    location: str | None = None
    person_id: str | None = None
    source_context: str | None = None
    create_reminder: bool = False


class EventUpdate(BaseModel):
    title: str | None = Field(default=None, max_length=220)
    description: str | None = None
    event_type: str | None = None
    event_date: str | None = None
    event_time: str | None = None
    location: str | None = None
    person_id: str | None = None
    source_context: str | None = None


class PersonCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    role: str = "Contact"
    phone: str | None = None
    email: str | None = None
    notes: str | None = None
    important_facts: list[str] = Field(default_factory=list)


class PersonUpdate(BaseModel):
    name: str | None = Field(default=None, max_length=120)
    role: str | None = None
    phone: str | None = None
    email: str | None = None
    notes: str | None = None
    important_facts: list[str] | None = None
