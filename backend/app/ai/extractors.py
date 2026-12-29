"""Modular extractor services: Memory, Task, Reminder, People, Event."""

from __future__ import annotations

from typing import Any

from app.schemas.ai import (
    ExtractedEvent,
    ExtractedMemory,
    ExtractedPerson,
    ExtractedReminder,
    ExtractedTask,
)


class PeopleExtractor:
    @staticmethod
    def parse(raw: list[dict[str, Any]]) -> list[ExtractedPerson]:
        items: list[ExtractedPerson] = []
        for entry in raw or []:
            try:
                items.append(ExtractedPerson.model_validate(entry))
            except Exception:
                continue
        return items


class MemoryExtractor:
    @staticmethod
    def parse(raw: list[dict[str, Any]]) -> list[ExtractedMemory]:
        items: list[ExtractedMemory] = []
        for entry in raw or []:
            try:
                items.append(ExtractedMemory.model_validate(entry))
            except Exception:
                continue
        return items


class TaskExtractor:
    @staticmethod
    def parse(raw: list[dict[str, Any]]) -> list[ExtractedTask]:
        items: list[ExtractedTask] = []
        for entry in raw or []:
            try:
                items.append(ExtractedTask.model_validate(entry))
            except Exception:
                continue
        return items


class ReminderExtractor:
    @staticmethod
    def parse(raw: list[dict[str, Any]]) -> list[ExtractedReminder]:
        items: list[ExtractedReminder] = []
        for entry in raw or []:
            try:
                items.append(ExtractedReminder.model_validate(entry))
            except Exception:
                continue
        return items


class EventExtractor:
    @staticmethod
    def parse(raw: list[dict[str, Any]]) -> list[ExtractedEvent]:
        items: list[ExtractedEvent] = []
        for entry in raw or []:
            try:
                items.append(ExtractedEvent.model_validate(entry))
            except Exception:
                continue
        return items
