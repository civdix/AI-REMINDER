"""Memories CRUD API router."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.auth.deps import get_current_user
from app.database.session import get_db
from app.memory.service import create_memory_record, serialize_memory
from app.models.entities import AuditLog, Memory, Person, User, UserSetting
from app.schemas.records import MemoryCreate, MemoryUpdate
from app.utils.crypto import encrypt_text

router = APIRouter(prefix="/api/memories", tags=["memories"])


@router.get("")
def list_memories(
    type: str | None = Query(default=None),
    importance: str | None = Query(default=None),
    person_id: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Memory).filter(Memory.user_id == current_user.id)
    if type:
        q = q.filter(Memory.type == type.upper())
    if importance:
        q = q.filter(Memory.importance == importance.lower())
    if person_id:
        q = q.filter(Memory.person_id == person_id)
    rows = q.order_by(Memory.created_at.desc()).all()
    people_map = {p.id: p.name for p in db.query(Person).filter(Person.user_id == current_user.id).all()}
    return {"items": [serialize_memory(m, people_map) for m in rows]}


@router.post("", status_code=201)
def create_memory(
    payload: MemoryCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.person_id:
        p = db.query(Person).filter(Person.id == payload.person_id, Person.user_id == current_user.id).first()
        if not p:
            raise HTTPException(status_code=404, detail="Referenced person not found.")
    mem = create_memory_record(
        db=db,
        user_id=current_user.id,
        title=payload.title,
        content=payload.content,
        mem_type=payload.type,
        person_id=payload.person_id,
        importance=payload.importance,
        source_context=payload.source_context or "Manually added",
        metadata=payload.metadata,
        expires_at=payload.expires_at,
    )
    db.commit()
    db.refresh(mem)
    people_map = {p.id: p.name for p in db.query(Person).filter(Person.user_id == current_user.id).all()}
    return serialize_memory(mem, people_map)


@router.patch("/{memory_id}")
def update_memory(
    memory_id: str,
    payload: MemoryUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    mem = db.query(Memory).filter(Memory.id == memory_id, Memory.user_id == current_user.id).first()
    if not mem:
        raise HTTPException(status_code=404, detail="Memory not found.")
    if payload.type is not None:
        mem.type = payload.type.upper()
    if payload.title is not None:
        mem.title = payload.title.strip()
    if payload.content is not None:
        s = db.query(UserSetting).filter(UserSetting.user_id == current_user.id).first()
        enc_txt, is_enc = encrypt_text(payload.content, enabled=bool(s.encrypt_local_data) if s else True)
        mem.content = enc_txt
        mem.is_encrypted = is_enc
    if payload.person_id is not None:
        mem.person_id = payload.person_id or None
    if payload.importance is not None:
        mem.importance = payload.importance
    if payload.source_context is not None:
        mem.source_context = payload.source_context
    if payload.expires_at is not None:
        mem.expires_at = payload.expires_at
    db.commit()
    people_map = {p.id: p.name for p in db.query(Person).filter(Person.user_id == current_user.id).all()}
    return serialize_memory(mem, people_map)


@router.delete("/{memory_id}")
def delete_memory(
    memory_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    mem = db.query(Memory).filter(Memory.id == memory_id, Memory.user_id == current_user.id).first()
    if not mem:
        raise HTTPException(status_code=404, detail="Memory not found.")
    db.delete(mem)
    db.add(AuditLog(user_id=current_user.id, action="memory_deleted", entity_type="memory", entity_id=memory_id))
    db.commit()
    return {"deleted": True, "id": memory_id}
