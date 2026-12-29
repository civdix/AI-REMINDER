"""Settings API router (privacy toggles, PIN lock, voice/briefing preferences, demo loader)."""

from __future__ import annotations

from datetime import datetime, timezone
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.auth.deps import get_current_user
from app.auth.security import hash_password
from app.database.session import get_db
from app.models.entities import AuditLog, User, UserSetting
from app.schemas.privacy import SettingsUpdate
from app.services.demo_seed import seed_demo_data_for_user

router = APIRouter(prefix="/api/settings", tags=["settings"])


def _ensure_settings(db: Session, user_id: str) -> UserSetting:
    s = db.query(UserSetting).filter(UserSetting.user_id == user_id).first()
    if not s:
        s = UserSetting(user_id=user_id)
        db.add(s)
        db.commit()
        db.refresh(s)
    return s


def _serialize_settings(s: UserSetting) -> dict:
    return {
        "app_lock_enabled": s.app_lock_enabled,
        "has_pin": bool(s.pin_hash),
        "biometric_enabled": s.biometric_enabled,
        "encrypt_local_data": s.encrypt_local_data,
        "audio_auto_delete": s.audio_auto_delete,
        "audio_retention_hours": s.audio_retention_hours,
        "transcript_auto_delete_days": s.transcript_auto_delete_days,
        "memory_retention_days": s.memory_retention_days,
        "cloud_sync_enabled": s.cloud_sync_enabled,
        "ai_cloud_processing": s.ai_cloud_processing,
        "consent_policy_accepted_at": s.consent_policy_accepted_at.isoformat() if s.consent_policy_accepted_at else None,
        "preferred_language": s.preferred_language,
        "default_reminder_mode": s.default_reminder_mode,
        "voice_enabled": s.voice_enabled,
        "alarm_enabled": s.alarm_enabled,
        "voice_rate": s.voice_rate,
        "voice_lang": s.voice_lang,
        "daily_briefing_time": s.daily_briefing_time,
        "night_review_time": s.night_review_time,
        "timezone": s.timezone,
    }


@router.get("")
def get_settings(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _serialize_settings(_ensure_settings(db, current_user.id))


@router.patch("")
def update_settings(
    payload: SettingsUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    s = _ensure_settings(db, current_user.id)
    simple_fields = (
        "app_lock_enabled", "biometric_enabled", "encrypt_local_data",
        "audio_auto_delete", "audio_retention_hours", "transcript_auto_delete_days",
        "memory_retention_days", "cloud_sync_enabled", "ai_cloud_processing",
        "preferred_language", "default_reminder_mode", "voice_enabled", "alarm_enabled",
        "voice_rate", "voice_lang", "daily_briefing_time", "night_review_time", "timezone",
    )
    for f in simple_fields:
        val = getattr(payload, f)
        if val is not None:
            setattr(s, f, val)
    if payload.new_pin:
        s.pin_hash = hash_password(payload.new_pin)
        s.app_lock_enabled = True
    if payload.clear_pin:
        s.pin_hash = None
        s.app_lock_enabled = False
    if payload.accept_consent_policy:
        s.consent_policy_accepted_at = datetime.now(timezone.utc)
    db.add(AuditLog(user_id=current_user.id, action="settings_updated", entity_type="settings", entity_id=s.id))
    db.commit()
    db.refresh(s)
    return _serialize_settings(s)


@router.post("/load-demo-data")
def load_demo_data(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return seed_demo_data_for_user(db, current_user, force=True)
