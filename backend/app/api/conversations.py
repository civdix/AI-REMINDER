"""Conversations API router with live detection, processing, and audio upload."""

from __future__ import annotations

import shutil
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.ai.hinglish_nlp import analyze_locally
from app.ai.providers import get_stt_provider
from app.auth.deps import get_current_user
from app.config import settings
from app.database.session import get_db
from app.models.entities import AuditLog, Conversation, User, UserSetting
from app.schemas.ai import LiveDetectRequest
from app.schemas.records import ConversationCreate, ConversationUpdate
from app.services.conversation_service import process_and_save_conversation, serialize_conversation

router = APIRouter(prefix="/api/conversations", tags=["conversations"])


@router.get("")
def list_conversations(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(Conversation)
        .filter(Conversation.user_id == current_user.id)
        .order_by(Conversation.recorded_at.desc())
        .all()
    )
    return {"items": [serialize_conversation(db, c, include_transcript=False) for c in rows]}


@router.post("/live-detect")
def live_detect(
    payload: LiveDetectRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Lightweight local real-time tag/item detection during recording."""
    if not payload.transcript.strip():
        return {"detected_tags": [], "people": [], "has_task": False, "has_reminder": False, "has_memory": False}
    user_settings = db.query(UserSetting).filter(UserSetting.user_id == current_user.id).first()
    tz_name = user_settings.timezone if user_settings else "Asia/Kolkata"
    result = analyze_locally(payload.transcript, user_name=current_user.name, tz_name=tz_name)
    return {
        "detected_tags": result.get("detected_tags", []),
        "people": [p["name"] for p in result.get("people", [])],
        "has_task": bool(result.get("tasks")),
        "has_reminder": bool(result.get("reminders")),
        "has_memory": bool(result.get("memories")),
        "has_event": bool(result.get("events")),
        "preview_tasks": [t["title"] for t in result.get("tasks", [])[:3]],
        "preview_memories": [m["title"] for m in result.get("memories", [])[:3]],
    }


@router.post("", status_code=201)
def create_conversation(
    payload: ConversationCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not payload.transcript_text.strip() and not payload.transcript_lines:
        raise HTTPException(status_code=400, detail="Provide a transcript or recorded lines to process.")
    if not payload.consent_acknowledged:
        raise HTTPException(
            status_code=400,
            detail="Please confirm recording consent acknowledgement before saving a conversation.",
        )

    lines_dict = [l.model_dump() for l in payload.transcript_lines] if payload.transcript_lines else None
    result = process_and_save_conversation(
        db=db,
        user=current_user,
        transcript_text=payload.transcript_text,
        transcript_lines=lines_dict,
        title=payload.title,
        language=payload.language,
        source_type=payload.source_type,
        duration_seconds=payload.duration_seconds,
        consent_acknowledged=payload.consent_acknowledged,
        auto_analyze=payload.auto_analyze,
    )
    return result


@router.post("/transcribe-audio")
def transcribe_audio_file(
    file: UploadFile = File(...),
    language: str = "hi-IN",
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Upload audio for replaceable STT provider (auto-deletes temp audio by default)."""
    provider = get_stt_provider()
    suffix = Path(file.filename or "audio.webm").suffix or ".webm"
    temp_path = settings.audio_temp_dir / f"{uuid.uuid4()}{suffix}"
    try:
        with open(temp_path, "wb") as out:
            shutil.copyfileobj(file.file, out)
        text = provider.transcribe_file(temp_path, language=language)
        return {"provider": provider.provider_name, "transcript": text, "audio_deleted": True}
    except RuntimeError as exc:
        raise HTTPException(status_code=501, detail=str(exc))
    finally:
        # Privacy-first default: delete raw audio immediately after transcription
        user_settings = db.query(UserSetting).filter(UserSetting.user_id == current_user.id).first()
        should_delete = True if not user_settings else bool(user_settings.audio_auto_delete)
        if should_delete and temp_path.exists():
            try:
                temp_path.unlink()
            except OSError:
                pass


@router.get("/{conversation_id}")
def get_conversation(
    conversation_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = (
        db.query(Conversation)
        .filter(Conversation.id == conversation_id, Conversation.user_id == current_user.id)
        .first()
    )
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return serialize_conversation(db, conv, include_transcript=True)


@router.patch("/{conversation_id}")
def update_conversation(
    conversation_id: str,
    payload: ConversationUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = (
        db.query(Conversation)
        .filter(Conversation.id == conversation_id, Conversation.user_id == current_user.id)
        .first()
    )
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    if payload.title is not None:
        conv.title = payload.title.strip()
    if payload.summary is not None:
        conv.summary = payload.summary.strip()
    db.commit()
    return serialize_conversation(db, conv, include_transcript=True)


@router.delete("/{conversation_id}")
def delete_conversation(
    conversation_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = (
        db.query(Conversation)
        .filter(Conversation.id == conversation_id, Conversation.user_id == current_user.id)
        .first()
    )
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    db.delete(conv)
    db.add(AuditLog(user_id=current_user.id, action="conversation_deleted", entity_type="conversation", entity_id=conversation_id))
    db.commit()
    return {"deleted": True, "id": conversation_id}
