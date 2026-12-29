"""Privacy Center operations: data export, retention cleanup, full forget/delete."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session

from app.models.entities import (
    AuditLog,
    Conversation,
    Event,
    Memory,
    Notification,
    Person,
    Reminder,
    Task,
    Transcript,
    User,
    UserSetting,
)
from app.utils.crypto import decrypt_text


def export_user_data(db: Session, user: User) -> dict:
    """Export all user-owned records in portable JSON format."""
    people = db.query(Person).filter(Person.user_id == user.id).all()
    convs = db.query(Conversation).filter(Conversation.user_id == user.id).all()
    mems = db.query(Memory).filter(Memory.user_id == user.id).all()
    tasks = db.query(Task).filter(Task.user_id == user.id).all()
    rems = db.query(Reminder).filter(Reminder.user_id == user.id).all()
    evs = db.query(Event).filter(Event.user_id == user.id).all()

    return {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "app": "AI REMINDER",
        "user": {"id": user.id, "name": user.name, "email": user.email},
        "people": [
            {"id": p.id, "name": p.name, "role": p.role, "phone": p.phone, "notes": p.notes, "important_facts": p.important_facts}
            for p in people
        ],
        "conversations": [
            {
                "id": c.id,
                "title": c.title,
                "summary": c.summary,
                "recorded_at": c.recorded_at.isoformat(),
                "transcript": [
                    {"speaker": t.speaker, "text": decrypt_text(t.text)}
                    for t in c.transcripts
                ],
            }
            for c in convs
        ],
        "memories": [
            {
                "id": m.id,
                "type": m.type,
                "title": m.title,
                "content": decrypt_text(m.content),
                "importance": m.importance,
                "source_context": m.source_context,
                "created_at": m.created_at.isoformat(),
            }
            for m in mems
        ],
        "tasks": [
            {
                "id": t.id,
                "title": t.title,
                "description": t.description,
                "due_date": t.due_date,
                "due_time": t.due_time,
                "priority": t.priority,
                "status": t.status,
                "source_context": t.source_context,
            }
            for t in tasks
        ],
        "reminders": [
            {
                "id": r.id,
                "title": r.title,
                "message": r.message,
                "scheduled_at": r.scheduled_at.isoformat(),
                "notification_type": r.notification_type,
                "priority": r.priority,
                "status": r.status,
                "source_context": r.source_context,
            }
            for r in rems
        ],
        "events": [
            {
                "id": e.id,
                "title": e.title,
                "event_type": e.event_type,
                "event_date": e.event_date,
                "event_time": e.event_time,
                "description": e.description,
            }
            for e in evs
        ],
    }


def forget_person(db: Session, user_id: str, person_id: str) -> dict:
    """Completely forget a person and remove memories/references directly tied to them."""
    person = db.query(Person).filter(Person.id == person_id, Person.user_id == user_id).first()
    if not person:
        return {"deleted": False}
    name = person.name
    m_del = db.query(Memory).filter(Memory.user_id == user_id, Memory.person_id == person_id).delete()
    t_del = db.query(Task).filter(Task.user_id == user_id, Task.person_id == person_id).delete()
    r_del = db.query(Reminder).filter(Reminder.user_id == user_id, Reminder.person_id == person_id).delete()
    e_del = db.query(Event).filter(Event.user_id == user_id, Event.person_id == person_id).delete()
    db.delete(person)
    db.add(AuditLog(user_id=user_id, action="person_forgotten", entity_type="person", entity_id=person_id, details={"removed_memories": m_del, "removed_tasks": t_del}))
    db.commit()
    return {"deleted": True, "name": name, "removed_memories": m_del, "removed_tasks": t_del, "removed_reminders": r_del, "removed_events": e_del}


def delete_all_user_data(db: Session, user_id: str) -> dict:
    """Forget everything for a user (keeps account login intact)."""
    counts = {
        "notifications": db.query(Notification).filter(Notification.user_id == user_id).delete(),
        "reminders": db.query(Reminder).filter(Reminder.user_id == user_id).delete(),
        "tasks": db.query(Task).filter(Task.user_id == user_id).delete(),
        "events": db.query(Event).filter(Event.user_id == user_id).delete(),
        "memories": db.query(Memory).filter(Memory.user_id == user_id).delete(),
        "transcripts": db.query(Transcript).filter(Transcript.user_id == user_id).delete(),
        "conversations": db.query(Conversation).filter(Conversation.user_id == user_id).delete(),
        "people": db.query(Person).filter(Person.user_id == user_id).delete(),
    }
    db.add(AuditLog(user_id=user_id, action="all_data_deleted", entity_type="user", entity_id=user_id, details=counts))
    db.commit()
    return counts


def enforce_retention_policies(db: Session, user_id: str | None = None) -> dict:
    """Purge expired transcripts and memories based on each user's Privacy Center settings."""
    now = datetime.now(timezone.utc)
    q = db.query(UserSetting)
    if user_id:
        q = q.filter(UserSetting.user_id == user_id)
    purged_transcripts = 0
    purged_memories = 0
    for s in q.all():
        if s.transcript_auto_delete_days and s.transcript_auto_delete_days > 0:
            cutoff = now - timedelta(days=s.transcript_auto_delete_days)
            purged_transcripts += (
                db.query(Transcript)
                .filter(Transcript.user_id == s.user_id, Transcript.created_at < cutoff)
                .delete()
            )
        if s.memory_retention_days and s.memory_retention_days > 0:
            cutoff = now - timedelta(days=s.memory_retention_days)
            purged_memories += (
                db.query(Memory)
                .filter(Memory.user_id == s.user_id, Memory.created_at < cutoff)
                .delete()
            )
        # Also remove explicitly expired memories
        purged_memories += (
            db.query(Memory)
            .filter(Memory.user_id == s.user_id, Memory.expires_at.isnot(None), Memory.expires_at < now)
            .delete()
        )
    if purged_transcripts or purged_memories:
        db.commit()
    return {"purged_transcripts": purged_transcripts, "purged_memories": purged_memories}
