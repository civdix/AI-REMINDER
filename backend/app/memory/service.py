"""Memory & People persistence service with encryption support and strict user isolation."""

from __future__ import annotations

from datetime import datetime, timezone
from sqlalchemy.orm import Session

from app.models.entities import Category, Memory, Person, UserSetting
from app.utils.crypto import decrypt_text, encrypt_text

DEFAULT_CATEGORIES = [
    ("MEMORY", "#3b82f6", "🧠", "Important facts and personal memories"),
    ("TASK", "#f97316", "✅", "Action items to complete"),
    ("REMINDER", "#ef4444", "⏰", "Time-sensitive alerts"),
    ("EVENT", "#8b5cf6", "📅", "Meetings, birthdays, and appointments"),
    ("NOTE", "#10b981", "📝", "General notes and preferences"),
]


def ensure_default_categories(db: Session, user_id: str) -> None:
    existing = {c.name for c in db.query(Category).filter(Category.user_id == user_id).all()}
    for name, color, icon, desc in DEFAULT_CATEGORIES:
        if name not in existing:
            db.add(Category(user_id=user_id, name=name, color=color, icon=icon, description=desc))
    db.flush()


def get_or_create_person(
    db: Session,
    user_id: str,
    name: str,
    role: str = "Contact",
    facts: list[str] | None = None,
) -> Person:
    clean_name = name.strip()
    existing = (
        db.query(Person)
        .filter(Person.user_id == user_id)
        .all()
    )
    match = next((p for p in existing if p.name.lower() == clean_name.lower()), None)
    if match:
        if role and role != "Contact" and match.role == "Contact":
            match.role = role
        if facts:
            merged = list(dict.fromkeys((match.important_facts or []) + facts))
            match.important_facts = merged
        match.last_contact_at = datetime.now(timezone.utc)
        db.flush()
        return match
    person = Person(
        user_id=user_id,
        name=clean_name,
        role=role or "Contact",
        important_facts=facts or [],
        last_contact_at=datetime.now(timezone.utc),
    )
    db.add(person)
    db.flush()
    return person


def create_memory_record(
    db: Session,
    user_id: str,
    title: str,
    content: str,
    mem_type: str = "MEMORY",
    person_id: str | None = None,
    source_conversation_id: str | None = None,
    importance: str = "memory",
    source_context: str | None = None,
    metadata: dict | None = None,
    expires_at: datetime | None = None,
) -> Memory:
    user_settings = db.query(UserSetting).filter(UserSetting.user_id == user_id).first()
    encrypt_flag = bool(user_settings.encrypt_local_data) if user_settings else True
    stored_content, is_enc = encrypt_text(content, enabled=encrypt_flag)
    mem = Memory(
        user_id=user_id,
        type=(mem_type or "MEMORY").upper(),
        title=title[:220],
        content=stored_content,
        is_encrypted=is_enc,
        person_id=person_id,
        source_conversation_id=source_conversation_id,
        importance=importance or "memory",
        source_context=source_context,
        metadata_json=metadata or {},
        expires_at=expires_at,
    )
    db.add(mem)
    db.flush()
    return mem


def serialize_memory(m: Memory, people_map: dict[str, str] | None = None) -> dict:
    return {
        "id": m.id,
        "type": m.type,
        "title": m.title,
        "content": decrypt_text(m.content),
        "is_encrypted": m.is_encrypted,
        "person_id": m.person_id,
        "person_name": people_map.get(m.person_id) if (people_map and m.person_id) else None,
        "source_conversation_id": m.source_conversation_id,
        "importance": m.importance,
        "source_context": m.source_context,
        "metadata": m.metadata_json or {},
        "created_at": m.created_at.isoformat(),
        "updated_at": m.updated_at.isoformat(),
        "expires_at": m.expires_at.isoformat() if m.expires_at else None,
    }
