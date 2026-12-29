"""Pluggable provider interfaces for Speech-To-Text, Text-To-Speech, and Cloud LLM."""

from __future__ import annotations

import json
import logging
from abc import ABC, abstractmethod
from pathlib import Path
from typing import Any

import httpx

from app.config import settings

logger = logging.getLogger("ai_reminder.ai.providers")


class SpeechToTextProvider(ABC):
    """Replaceable STT interface (Browser Web Speech, Local Whisper, Cloud STT)."""

    provider_name: str = "base"

    @abstractmethod
    def transcribe_file(self, audio_path: Path, language: str = "hi-IN") -> str:
        raise NotImplementedError

    def status(self) -> dict[str, Any]:
        return {"provider": self.provider_name, "available": True}


class BrowserSpeechToTextProvider(SpeechToTextProvider):
    provider_name = "browser"

    def transcribe_file(self, audio_path: Path, language: str = "hi-IN") -> str:
        raise RuntimeError(
            "Browser STT transcribes live in the client via Web Speech API. "
            "Configure STT_PROVIDER=local_whisper or cloud_stt for server-side audio files."
        )


class LocalWhisperSTTProvider(SpeechToTextProvider):
    """Optional offline Whisper adapter (requires `faster-whisper` package)."""

    provider_name = "local_whisper"

    def __init__(self, model_name: str | None = None):
        self.model_name = model_name or settings.whisper_model
        self._model = None

    def _is_installed(self) -> bool:
        try:
            import faster_whisper  # noqa: F401
            return True
        except ImportError:
            return False

    def status(self) -> dict[str, Any]:
        installed = self._is_installed()
        return {
            "provider": self.provider_name,
            "model": self.model_name,
            "available": installed,
            "install_hint": None if installed else "pip install faster-whisper",
        }

    def transcribe_file(self, audio_path: Path, language: str = "hi") -> str:
        if not self._is_installed():
            raise RuntimeError(
                "Local Whisper is not installed. Run `pip install faster-whisper` and restart."
            )
        from faster_whisper import WhisperModel  # type: ignore

        if self._model is None:
            self._model = WhisperModel(self.model_name, device="cpu", compute_type="int8")
        lang_code = language.split("-")[0] if language and language != "hinglish" else None
        segments, _info = self._model.transcribe(str(audio_path), language=lang_code)
        return " ".join(seg.text.strip() for seg in segments if seg.text.strip())


class CloudSTTProvider(SpeechToTextProvider):
    """OpenAI-compatible cloud Whisper endpoint (only used with user consent)."""

    provider_name = "cloud_stt"

    def status(self) -> dict[str, Any]:
        configured = bool(settings.cloud_stt_api_key and settings.cloud_stt_base_url)
        return {
            "provider": self.provider_name,
            "available": configured,
            "hint": None if configured else "Set CLOUD_STT_API_KEY and CLOUD_STT_BASE_URL in .env",
        }

    def transcribe_file(self, audio_path: Path, language: str = "hi") -> str:
        if not (settings.cloud_stt_api_key and settings.cloud_stt_base_url):
            raise RuntimeError("Cloud STT is not configured in environment variables.")
        url = f"{settings.cloud_stt_base_url.rstrip('/')}/audio/transcriptions"
        headers = {"Authorization": f"Bearer {settings.cloud_stt_api_key}"}
        with open(audio_path, "rb") as f:
            files = {"file": (audio_path.name, f, "audio/webm")}
            data = {"model": "whisper-1"}
            if language and language != "hinglish":
                data["language"] = language.split("-")[0]
            resp = httpx.post(url, headers=headers, files=files, data=data, timeout=60.0)
            resp.raise_for_status()
            return resp.json().get("text", "").strip()


def get_stt_provider(name: str | None = None) -> SpeechToTextProvider:
    target = (name or settings.stt_provider or "browser").lower()
    if target == "local_whisper":
        return LocalWhisperSTTProvider()
    if target == "cloud_stt":
        return CloudSTTProvider()
    return BrowserSpeechToTextProvider()


class TextToSpeechProvider(ABC):
    """Replaceable TTS interface (Browser SpeechSynthesis, local pyttsx3, Cloud TTS)."""

    provider_name: str = "base"

    @abstractmethod
    def synthesize_payload(self, text: str, lang: str = "en-IN", rate: float = 1.0) -> dict[str, Any]:
        raise NotImplementedError


class BrowserTTSProvider(TextToSpeechProvider):
    provider_name = "browser"

    def synthesize_payload(self, text: str, lang: str = "en-IN", rate: float = 1.0) -> dict[str, Any]:
        return {
            "provider": self.provider_name,
            "mode": "client_speech_synthesis",
            "text": text,
            "lang": lang,
            "rate": rate,
        }


class LocalPyttsx3TTSProvider(TextToSpeechProvider):
    provider_name = "pyttsx3"

    def synthesize_payload(self, text: str, lang: str = "en-IN", rate: float = 1.0) -> dict[str, Any]:
        return {
            "provider": self.provider_name,
            "mode": "server_or_client_fallback",
            "text": text,
            "lang": lang,
            "rate": rate,
            "available": self._is_installed(),
        }

    def _is_installed(self) -> bool:
        try:
            import pyttsx3  # noqa: F401
            return True
        except ImportError:
            return False


def get_tts_provider(name: str | None = None) -> TextToSpeechProvider:
    target = (name or settings.tts_provider or "browser").lower()
    if target == "pyttsx3":
        return LocalPyttsx3TTSProvider()
    return BrowserTTSProvider()


class CloudLLMExtractor:
    """Optional OpenAI-compatible JSON-mode LLM extraction (ONLY when user consents)."""

    @staticmethod
    def is_available() -> bool:
        return bool(settings.cloud_llm_api_key and settings.cloud_llm_base_url)

    @staticmethod
    def extract_structured(transcript: str, reference_date_iso: str, user_name: str = "User") -> dict[str, Any] | None:
        if not CloudLLMExtractor.is_available():
            return None
        system_prompt = (
            "You are AI REMINDER, a privacy-first personal memory extractor. "
            "Input may be English, Hindi, or Hinglish. "
            f"Reference date: {reference_date_iso}. User name: {user_name}. "
            "Return STRICT JSON matching this exact structure:\n"
            '{"summary": "", "detected_tags": [], '
            '"people": [{"name": "", "role": "", "facts": []}], '
            '"memories": [{"type": "MEMORY|NOTE", "title": "", "content": "", "person_name": null, "importance": "memory|low|medium|high|critical", "source_context": ""}], '
            '"tasks": [{"title": "", "description": "", "person_name": null, "due_date": "YYYY-MM-DD|null", "due_time": "HH:MM|null", "priority": "critical|high|medium|low", "source_context": "", "action_type": "call|message|general"}], '
            '"reminders": [{"title": "", "message": "", "person_name": null, "due_date": "YYYY-MM-DD|null", "due_time": "HH:MM|null", "priority": "critical|high|medium|low", "notification_type": "notification|alarm|voice|voice+notification", "action_type": "call|message|general", "source_context": ""}], '
            '"events": [{"title": "", "description": "", "event_type": "meeting|birthday|appointment|wedding|deadline|event", "event_date": "YYYY-MM-DD", "event_time": "HH:MM|null", "location": null, "person_name": null, "suggest_reminder": false, "source_context": ""}], '
            '"important_information": [], "commitments": [], "follow_ups": []}\n'
            "Rules: Birthdays should be stored as a MEMORY + EVENT with suggest_reminder=true, NOT as an immediate alarm reminder. "
            "Tasks with clear future deadlines should create BOTH a task and a context-aware reminder."
        )
        try:
            url = f"{settings.cloud_llm_base_url}/chat/completions"
            headers = {
                "Authorization": f"Bearer {settings.cloud_llm_api_key}",
                "Content-Type": "application/json",
            }
            payload = {
                "model": settings.cloud_llm_model,
                "response_format": {"type": "json_object"},
                "temperature": 0.1,
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": transcript},
                ],
            }
            resp = httpx.post(url, headers=headers, json=payload, timeout=30.0)
            resp.raise_for_status()
            content = resp.json()["choices"][0]["message"]["content"]
            return json.loads(content)
        except Exception as exc:
            logger.warning("Cloud LLM extraction failed; falling back to local NLP (%s).", type(exc).__name__)
            return None
