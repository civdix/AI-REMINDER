"""ConversationAnalyzer and SummarizationService orchestrating local or consented cloud AI."""

from __future__ import annotations

from datetime import datetime

from app.ai.extractors import (
    EventExtractor,
    MemoryExtractor,
    PeopleExtractor,
    ReminderExtractor,
    TaskExtractor,
)
from app.ai.hinglish_nlp import analyze_locally
from app.ai.providers import CloudLLMExtractor
from app.schemas.ai import ConversationAnalysisResult
from app.utils.datetime_parser import local_now


class SummarizationService:
    @staticmethod
    def summarize_analysis(result: ConversationAnalysisResult) -> str:
        if result.summary:
            return result.summary
        parts = []
        if result.tasks:
            parts.append(f"{len(result.tasks)} task(s)")
        if result.reminders:
            parts.append(f"{len(result.reminders)} reminder(s)")
        if result.events:
            parts.append(f"{len(result.events)} event(s)")
        if result.memories:
            parts.append(f"{len(result.memories)} memory item(s)")
        return f"Extracted {', '.join(parts)}." if parts else "Conversation recorded."


class ConversationAnalyzer:
    """Routes transcripts to local NLP by default, or cloud LLM ONLY when consented."""

    @staticmethod
    def analyze(
        transcript: str,
        user_name: str = "User",
        allow_cloud_ai: bool = False,
        reference: datetime | None = None,
        tz_name: str = "Asia/Kolkata",
    ) -> ConversationAnalysisResult:
        ref = reference or local_now(tz_name)
        raw: dict | None = None
        provider_used = "local"

        if allow_cloud_ai and CloudLLMExtractor.is_available():
            cloud_raw = CloudLLMExtractor.extract_structured(
                transcript=transcript,
                reference_date_iso=ref.date().isoformat(),
                user_name=user_name,
            )
            if cloud_raw:
                raw = cloud_raw
                provider_used = "cloud_llm"

        if raw is None:
            raw = analyze_locally(
                transcript=transcript,
                user_name=user_name,
                reference=ref,
                tz_name=tz_name,
            )
            provider_used = "local"

        result = ConversationAnalysisResult(
            summary=str(raw.get("summary", "")),
            detected_tags=[str(t) for t in raw.get("detected_tags", [])][:12],
            people=PeopleExtractor.parse(raw.get("people", [])),
            memories=MemoryExtractor.parse(raw.get("memories", [])),
            tasks=TaskExtractor.parse(raw.get("tasks", [])),
            reminders=ReminderExtractor.parse(raw.get("reminders", [])),
            events=EventExtractor.parse(raw.get("events", [])),
            important_information=[str(x) for x in raw.get("important_information", [])],
            commitments=[str(x) for x in raw.get("commitments", [])],
            follow_ups=[str(x) for x in raw.get("follow_ups", [])],
            provider_used=provider_used,
        )
        result.summary = SummarizationService.summarize_analysis(result)
        return result
