"""Events / Calendar API router."""

from __future__ import annotations

from datetime import date, time
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.auth.deps import get_current_user
from app.database.session import get_db
from app.models.entities import Event, Person, Reminder, User, UserSetting
from app.schemas.records import EventCreate, EventUpdate
from app.utils.datetime_parser import combine_to_utc

router = APIRouter(prefix="/api/events", tags=["events"])


def _serialize_event(e: Event, people_map: dict[str, str]) -> dict:
    return {
        "id": e.id,
        "title": e.title,
        "description": e.description,
        "event_type": e.event_type,
        "event_date": e.event_date,
        "event_time": e.event_time,
        "location": e.location,
        "person_id": e.person_id,
        "person_name": people_map.get(e.person_id) if e.person_id else None,
        "source_conversation_id": e.source_conversation_id,
        "source_context": e.source_context,
        "suggest_reminder": e.suggest_reminder,
        "created_at": e.created_at.isoformat(),
    }


@router.get("")
def list_events(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = db.query(Event).filter(Event.user_id == current_user.id).order_by(Event.event_date.asc()).all()
    people_map = {p.id: p.name for p in db.query(Person).filter(Person.user_id == current_user.id).all()}
    return {"items": [_serialize_event(e, people_map) for e in rows]}


@router.post("", status_code=201)
def create_event(
    payload: EventCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ev = Event(
        user_id=current_user.id,
        title=payload.title.strip(),
        description=payload.description,
        event_type=payload.event_type,
        event_date=payload.event_date,
        event_time=payload.event_time,
        location=payload.location,
        person_id=payload.person_id,
        source_context=payload.source_context or "Manually added",
        suggest_reminder=False,
    )
    db.add(ev)
    db.flush()

    if payload.create_reminder:
        s = db.query(UserSetting).filter(UserSetting.user_id == current_user.id).first()
        tz = s.timezone if s else "Asia/Kolkata"
        d_obj = date.fromisoformat(payload.event_date)
        t_obj = time(9, 0)
        if payload.event_time and ":" in payload.event_time:
            hs, ms = payload.event_time.split(":", 1)
            t_obj = time(int(hs), int(ms))
        db.add(
            Reminder(
                user_id=current_user.id,
                person_id=ev.person_id,
                title=ev.title,
                message=f"{current_user.name.split()[0]}, reminder for {ev.title}.",
                source_context=ev.source_context,
                scheduled_at=combine_to_utc(d_obj, t_obj, tz),
                notification_type="notification",
                priority="medium",
                status="scheduled",
            )
        )
    db.commit()
    db.refresh(ev)
    people_map = {p.id: p.name for p in db.query(Person).filter(Person.user_id == current_user.id).all()}
    return _serialize_event(ev, people_map)


@router.post("/{event_id}/create-reminder")
def promote_event_to_reminder(
    event_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Turn a suggested birthday/wedding memory event into an active reminder when user says yes."""
    ev = db.query(Event).filter(Event.id == event_id, Event.user_id == current_user.id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Event not found.")
    s = db.query(UserSetting).filter(UserSetting.user_id == current_user.id).first()
    tz = s.timezone if s else "Asia/Kolkata"
    d_obj = date.fromisoformat(ev.event_date)
    t_obj = time(9, 0)
    if ev.event_time and ":" in ev.event_time:
        hs, ms = ev.event_time.split(":", 1)
        t_obj = time(int(hs), int(ms))
    msg = (
        f"{current_user.name.split()[0]}, wish for {ev.title} today!"
        if ev.event_type == "birthday"
        else f"{current_user.name.split()[0]}, reminder for {ev.title}."
    )
    rem = Reminder(
        user_id=current_user.id,
        person_id=ev.person_id,
        source_conversation_id=ev.source_conversation_id,
        title=f"Wish {ev.title}" if ev.event_type == "birthday" else ev.title,
        message=msg,
        source_context=ev.source_context,
        scheduled_at=combine_to_utc(d_obj, t_obj, tz),
        notification_type="voice+notification",
        priority="medium",
        status="scheduled",
    )
    ev.suggest_reminder = False
    db.add(rem)
    db.commit()
    return {"created": True, "reminder_id": rem.id, "title": rem.title}


@router.patch("/{event_id}")
def update_event(
    event_id: str,
    payload: EventUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ev = db.query(Event).filter(Event.id == event_id, Event.user_id == current_user.id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Event not found.")
    for field in ("title", "description", "event_type", "event_date", "event_time", "location", "person_id", "source_context"):
        val = getattr(payload, field)
        if val is not None:
            setattr(ev, field, val if val != "" else None)
    db.commit()
    people_map = {p.id: p.name for p in db.query(Person).filter(Person.user_id == current_user.id).all()}
    return _serialize_event(ev, people_map)


@router.delete("/{event_id}")
def delete_event(
    event_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ev = db.query(Event).filter(Event.id == event_id, Event.user_id == current_user.id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Event not found.")
    db.delete(ev)
    db.commit()
    return {"deleted": True, "id": event_id}
