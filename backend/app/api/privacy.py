"""Privacy Center API router (status, export, retention cleanup, forget everything)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.ai.providers import CloudLLMExtractor, get_stt_provider, get_tts_provider
from app.auth.deps import get_current_user
from app.database.session import get_db
from app.models.entities import AuditLog, Conversation, Memory, User, UserSetting
from app.schemas.privacy import DeleteConfirmRequest
from app.services.privacy_service import delete_all_user_data, enforce_retention_policies, export_user_data
from app.utils.crypto import crypto_available

router = APIRouter(prefix="/api/privacy", tags=["privacy"])


@router.get("/status")
def privacy_status(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    s = db.query(UserSetting).filter(UserSetting.user_id == current_user.id).first()
    logs = (
        db.query(AuditLog)
        .filter(AuditLog.user_id == current_user.id)
        .order_by(AuditLog.created_at.desc())
        .limit(15)
        .all()
    )
    return {
        "encryption_available": crypto_available(),
        "local_encryption_enabled": bool(s.encrypt_local_data) if s else True,
        "audio_auto_delete": bool(s.audio_auto_delete) if s else True,
        "audio_retention_hours": s.audio_retention_hours if s else 0,
        "transcript_auto_delete_days": s.transcript_auto_delete_days if s else 90,
        "memory_retention_days": s.memory_retention_days if s else 365,
        "cloud_sync_enabled": bool(s.cloud_sync_enabled) if s else False,
        "ai_cloud_processing": bool(s.ai_cloud_processing) if s else False,
        "cloud_llm_server_configured": CloudLLMExtractor.is_available(),
        "stt_provider": get_stt_provider().status(),
        "tts_provider": get_tts_provider().provider_name,
        "stored_counts": {
            "conversations": db.query(Conversation).filter(Conversation.user_id == current_user.id).count(),
            "memories": db.query(Memory).filter(Memory.user_id == current_user.id).count(),
            "raw_audio_files": db.query(Conversation).filter(
                Conversation.user_id == current_user.id,
                Conversation.audio_path.isnot(None),
            ).count(),
        },
        "recent_audit_logs": [
            {
                "action": l.action,
                "entity_type": l.entity_type,
                "details": l.details,
                "created_at": l.created_at.isoformat(),
            }
            for l in logs
        ],
    }


@router.get("/export")
def export_data(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.add(AuditLog(user_id=current_user.id, action="data_exported", entity_type="user", entity_id=current_user.id))
    db.commit()
    return export_user_data(db, current_user)


@router.post("/run-retention")
def run_retention(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return enforce_retention_policies(db, user_id=current_user.id)


@router.post("/delete-all")
def forget_everything(
    payload: DeleteConfirmRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.confirm_phrase.strip().upper() != "DELETE":
        raise HTTPException(status_code=400, detail='Type "DELETE" to confirm permanent deletion.')
    counts = delete_all_user_data(db, current_user.id)
    return {"deleted": True, "counts": counts}
