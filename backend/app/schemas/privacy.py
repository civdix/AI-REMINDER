"""Privacy Center and Settings schemas."""

from __future__ import annotations

from pydantic import BaseModel, Field


class SettingsUpdate(BaseModel):
    app_lock_enabled: bool | None = None
    new_pin: str | None = Field(default=None, min_length=4, max_length=12)
    clear_pin: bool | None = None
    biometric_enabled: bool | None = None
    encrypt_local_data: bool | None = None
    audio_auto_delete: bool | None = None
    audio_retention_hours: int | None = Field(default=None, ge=0, le=720)
    transcript_auto_delete_days: int | None = Field(default=None, ge=0, le=3650)
    memory_retention_days: int | None = Field(default=None, ge=0, le=3650)
    cloud_sync_enabled: bool | None = None
    ai_cloud_processing: bool | None = None
    accept_consent_policy: bool | None = None

    preferred_language: str | None = None
    default_reminder_mode: str | None = None
    voice_enabled: bool | None = None
    alarm_enabled: bool | None = None
    voice_rate: float | None = Field(default=None, ge=0.5, le=2.0)
    voice_lang: str | None = None
    daily_briefing_time: str | None = None
    night_review_time: str | None = None
    timezone: str | None = None


class DeleteConfirmRequest(BaseModel):
    confirm_phrase: str = Field(min_length=1)
