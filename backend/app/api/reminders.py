"""Reminders API router (CRUD, Done, Snooze with AI escalation, Cancel, Trigger Check)."""

from __future__ import annotations

from datetime import timezone
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.ai.providers import get_tts_provider
from app.auth.deps import get_current_user
from app.database.session import get_db
from app.models.entities import Person, Reminder, User, UserSetting
from app.reminders.service import (
    check_and_trigger_due_reminders,
    complete_reminder,
    serialize_reminder,
    snooze_reminder,
)
from app.schemas.records import ReminderCreate, ReminderUpdate, SnoozeRequest

router = APIRouter(prefix="/api/reminders", tags=["reminders"])


@router.get("")
def list_reminders(
    status: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    check_and_trigger_due_reminders(db, user_id=current_user.id)
    q = db.query(Reminder).filter(Reminder.user_id == current_user.id)
    if status:
        q = q.filter(Reminder.status == status)
    rows = q.order_by(Reminder.scheduled_at.asc()).all()
    people_map = {p.id: p.name for p in db.query(Person).filter(Person.user_id == current_user.id).all()}
    return {"items": [serialize_reminder(r, people_map) for r in rows]}


@router.post("", status_code=201)
def create_reminder(
    payload: ReminderCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sched = payload.scheduled_at
    if sched.tzinfo is None:
        sched = sched.replace(tzinfo=timezone.utc)
    rem = Reminder(
        user_id=current_user.id,
        task_id=payload.task_id,
        person_id=payload.person_id,
        title=payload.title.strip(),
        message=payload.message.strip(),
        source_context=payload.source_context or "Manually created",
        scheduled_at=sched,
        notification_type=payload.notification_type,
        priority=payload.priority,
        status="scheduled",
        repeat_rule=payload.repeat_rule,
        action_type=payload.action_type,
        action_target=payload.action_target,
    )
    db.add(rem)
    db.commit()
    db.refresh(rem)
    people_map = {p.id: p.name for p in db.query(Person).filter(Person.user_id == current_user.id).all()}
    return serialize_reminder(rem, people_map)


@router.patch("/{reminder_id}")
def update_reminder(
    reminder_id: str,
    payload: ReminderUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rem = db.query(Reminder).filter(Reminder.id == reminder_id, Reminder.user_id == current_user.id).first()
    if not rem:
        raise HTTPException(status_code=404, detail="Reminder not found.")
    for field in ("title", "message", "notification_type", "priority", "status", "repeat_rule", "person_id", "source_context"):
        val = getattr(payload, field)
        if val is not None:
            setattr(rem, field, val if val != "" else None)
    if payload.scheduled_at is not None:
        rem.scheduled_at = payload.scheduled_at if payload.scheduled_at.tzinfo else payload.scheduled_at.replace(tzinfo=timezone.utc)
    db.commit()
    people_map = {p.id: p.name for p in db.query(Person).filter(Person.user_id == current_user.id).all()}
    return serialize_reminder(rem, people_map)


@router.post("/{reminder_id}/done")
def mark_done(
    reminder_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rem = db.query(Reminder).filter(Reminder.id == reminder_id, Reminder.user_id == current_user.id).first()
    if not rem:
        raise HTTPException(status_code=404, detail="Reminder not found.")
    complete_reminder(db, rem)
    db.commit()
    people_map = {p.id: p.name for p in db.query(Person).filter(Person.user_id == current_user.id).all()}
    return serialize_reminder(rem, people_map)


@router.post("/{reminder_id}/snooze")
def snooze(
    reminder_id: str,
    payload: SnoozeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rem = db.query(Reminder).filter(Reminder.id == reminder_id, Reminder.user_id == current_user.id).first()
    if not rem:
        raise HTTPException(status_code=404, detail="Reminder not found.")
    rem, escalation = snooze_reminder(
        db=db,
        reminder=rem,
        minutes=payload.minutes,
        tomorrow=payload.tomorrow,
        custom_scheduled_at=payload.custom_scheduled_at,
    )
    db.commit()
    people_map = {p.id: p.name for p in db.query(Person).filter(Person.user_id == current_user.id).all()}
    data = serialize_reminder(rem, people_map)
    data["escalation_prompt"] = escalation
    return data


@router.post("/{reminder_id}/cancel")
def cancel_reminder(
    reminder_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rem = db.query(Reminder).filter(Reminder.id == reminder_id, Reminder.user_id == current_user.id).first()
    if not rem:
        raise HTTPException(status_code=404, detail="Reminder not found.")
    rem.status = "cancelled"
    db.commit()
    people_map = {p.id: p.name for p in db.query(Person).filter(Person.user_id == current_user.id).all()}
    return serialize_reminder(rem, people_map)


@router.post("/{reminder_id}/voice-payload")
def get_voice_payload(
    reminder_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rem = db.query(Reminder).filter(Reminder.id == reminder_id, Reminder.user_id == current_user.id).first()
    if not rem:
        raise HTTPException(status_code=404, detail="Reminder not found.")
    s = db.query(UserSetting).filter(UserSetting.user_id == current_user.id).first()
    tts = get_tts_provider()
    return tts.synthesize_payload(
        text=rem.message,
        lang=s.voice_lang if s else "en-IN",
        rate=s.voice_rate if s else 1.0,
    )


@router.delete("/{reminder_id}")
def delete_reminder(
    reminder_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rem = db.query(Reminder).filter(Reminder.id == reminder_id, Reminder.user_id == current_user.id).first()
    if not rem:
        raise HTTPException(status_code=404, detail="Reminder not found.")
    db.delete(rem)
    db.commit()
    return {"deleted": True, "id": reminder_id}
