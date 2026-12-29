"""People Memory API router including 'Forget this person'."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.auth.deps import get_current_user
from app.database.session import get_db
from app.models.entities import (
    Conversation,
    ConversationParticipant,
    Event,
    Memory,
    Person,
    Task,
    User,
)
from app.schemas.records import PersonCreate, PersonUpdate
from app.services.privacy_service import forget_person
from app.utils.crypto import decrypt_text

router = APIRouter(prefix="/api/people", tags=["people"])


def _build_person_profile(db: Session, user_id: str, p: Person) -> dict:
    pending_tasks = (
        db.query(Task)
        .filter(Task.user_id == user_id, Task.person_id == p.id, Task.status == "pending")
        .all()
    )
    memories = (
        db.query(Memory)
        .filter(Memory.user_id == user_id, Memory.person_id == p.id)
        .order_by(Memory.created_at.desc())
        .all()
    )
    events = (
        db.query(Event)
        .filter(Event.user_id == user_id, Event.person_id == p.id)
        .order_by(Event.event_date.asc())
        .all()
    )
    conv_ids = [
        cp.conversation_id
        for cp in db.query(ConversationParticipant).filter(ConversationParticipant.person_id == p.id).all()
    ]
    recent_convs = []
    if conv_ids:
        convs = (
            db.query(Conversation)
            .filter(Conversation.user_id == user_id, Conversation.id.in_(conv_ids))
            .order_by(Conversation.recorded_at.desc())
            .limit(5)
            .all()
        )
        recent_convs = [
            {"id": c.id, "title": c.title, "recorded_at": c.recorded_at.isoformat()}
            for c in convs
        ]

    return {
        "id": p.id,
        "name": p.name,
        "role": p.role,
        "phone": p.phone,
        "email": p.email,
        "notes": p.notes,
        "important_facts": p.important_facts or [],
        "last_contact_at": p.last_contact_at.isoformat() if p.last_contact_at else None,
        "pending_tasks": [
            {"id": t.id, "title": t.title, "due_date": t.due_date, "priority": t.priority}
            for t in pending_tasks
        ],
        "memories": [
            {"id": m.id, "title": m.title, "content": decrypt_text(m.content), "type": m.type}
            for m in memories
        ],
        "upcoming_events": [
            {"id": e.id, "title": e.title, "event_date": e.event_date, "event_type": e.event_type}
            for e in events
        ],
        "recent_conversations": recent_convs,
    }


@router.get("")
def list_people(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = db.query(Person).filter(Person.user_id == current_user.id).order_by(Person.name.asc()).all()
    return {"items": [_build_person_profile(db, current_user.id, p) for p in rows]}


@router.post("", status_code=201)
def create_person(
    payload: PersonCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    p = Person(
        user_id=current_user.id,
        name=payload.name.strip(),
        role=payload.role.strip(),
        phone=payload.phone,
        email=payload.email,
        notes=payload.notes,
        important_facts=payload.important_facts,
    )
    db.add(p)
    db.commit()
    db.refresh(p)
    return _build_person_profile(db, current_user.id, p)


@router.patch("/{person_id}")
def update_person(
    person_id: str,
    payload: PersonUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    p = db.query(Person).filter(Person.id == person_id, Person.user_id == current_user.id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Person not found.")
    for field in ("name", "role", "phone", "email", "notes", "important_facts"):
        val = getattr(payload, field)
        if val is not None:
            setattr(p, field, val)
    db.commit()
    return _build_person_profile(db, current_user.id, p)


@router.delete("/{person_id}/forget")
def forget_person_endpoint(
    person_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    res = forget_person(db, current_user.id, person_id)
    if not res.get("deleted"):
        raise HTTPException(status_code=404, detail="Person not found.")
    return res


@router.delete("/{person_id}")
def delete_person(
    person_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    p = db.query(Person).filter(Person.id == person_id, Person.user_id == current_user.id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Person not found.")
    db.delete(p)
    db.commit()
    return {"deleted": True, "id": person_id}
