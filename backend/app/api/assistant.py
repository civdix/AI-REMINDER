"""Assistant API: Dashboard Briefing, Quick Capture, Ask My Memory, I Forgot, Semantic Search, Night Review."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.ai.search import SemanticSearchService
from app.auth.deps import get_current_user
from app.database.session import get_db
from app.models.entities import User, UserSetting
from app.reminders.service import check_and_trigger_due_reminders
from app.schemas.ai import AskMemoryRequest, NightReviewRequest, QuickCaptureRequest
from app.services.briefing_service import build_daily_briefing
from app.services.conversation_service import process_and_save_conversation

router = APIRouter(prefix="/api/assistant", tags=["assistant"])


@router.get("/dashboard")
def get_dashboard(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    check_and_trigger_due_reminders(db, user_id=current_user.id)
    return build_daily_briefing(db, current_user)


@router.get("/briefing")
def get_daily_briefing(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return build_daily_briefing(db, current_user)


@router.post("/quick-capture")
def quick_capture(
    payload: QuickCaptureRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Accept natural language English/Hindi/Hinglish text and extract structured items."""
    result = process_and_save_conversation(
        db=db,
        user=current_user,
        transcript_text=payload.text,
        language=payload.language,
        source_type=payload.source_type,
        consent_acknowledged=True,
        auto_analyze=payload.auto_create,
        default_speaker=payload.speaker or current_user.name,
    )
    return result


@router.post("/night-review")
def night_review(
    payload: NightReviewRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """End-of-day natural reflection turned into memories, tasks, events, and future reminders."""
    return process_and_save_conversation(
        db=db,
        user=current_user,
        transcript_text=payload.text,
        title="Night Review Reflection",
        language=payload.language,
        source_type="night_review",
        consent_acknowledged=True,
        auto_analyze=True,
        default_speaker=current_user.name,
    )


@router.post("/ask")
def ask_my_memory(
    payload: AskMemoryRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    s = db.query(UserSetting).filter(UserSetting.user_id == current_user.id).first()
    tz_name = s.timezone if s else "Asia/Kolkata"
    return SemanticSearchService.ask_my_memory(
        db=db,
        user_id=current_user.id,
        query=payload.query,
        tz_name=tz_name,
    )


@router.post("/i-forgot")
def i_forgot(
    payload: AskMemoryRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Dedicated 'I FORGOT' lookup prioritizing upcoming commitments and recent memories."""
    s = db.query(UserSetting).filter(UserSetting.user_id == current_user.id).first()
    tz_name = s.timezone if s else "Asia/Kolkata"
    q = payload.query.strip() or "What do I need to do tomorrow and what is pending?"
    return SemanticSearchService.ask_my_memory(db=db, user_id=current_user.id, query=q, tz_name=tz_name)


@router.get("/search")
def semantic_search(
    q: str = Query(min_length=1, max_length=500),
    limit: int = Query(default=20, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = SemanticSearchService.search(db=db, user_id=current_user.id, query=q, limit=limit)
    return {"query": q, "count": len(items), "items": items}
