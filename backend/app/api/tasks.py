"""Tasks CRUD API router."""

from __future__ import annotations

from datetime import date, datetime, time, timezone
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.auth.deps import get_current_user
from app.database.session import get_db
from app.models.entities import Person, Reminder, Task, User, UserSetting
from app.schemas.records import TaskCreate, TaskUpdate
from app.utils.datetime_parser import combine_to_utc

router = APIRouter(prefix="/api/tasks", tags=["tasks"])


def _serialize_task(t: Task, people_map: dict[str, str]) -> dict:
    return {
        "id": t.id,
        "title": t.title,
        "description": t.description,
        "person_id": t.person_id,
        "person_name": people_map.get(t.person_id) if t.person_id else None,
        "due_date": t.due_date,
        "due_time": t.due_time,
        "priority": t.priority,
        "status": t.status,
        "source_conversation_id": t.source_conversation_id,
        "source_context": t.source_context,
        "created_at": t.created_at.isoformat(),
        "completed_at": t.completed_at.isoformat() if t.completed_at else None,
    }


@router.get("")
def list_tasks(
    status: str | None = Query(default=None),
    priority: str | None = Query(default=None),
    person_id: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Task).filter(Task.user_id == current_user.id)
    if status:
        q = q.filter(Task.status == status)
    if priority:
        q = q.filter(Task.priority == priority)
    if person_id:
        q = q.filter(Task.person_id == person_id)
    rows = q.order_by(Task.due_date.asc().nullslast(), Task.created_at.desc()).all()
    people_map = {p.id: p.name for p in db.query(Person).filter(Person.user_id == current_user.id).all()}
    return {"items": [_serialize_task(t, people_map) for t in rows]}


@router.post("", status_code=201)
def create_task(
    payload: TaskCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.person_id:
        p = db.query(Person).filter(Person.id == payload.person_id, Person.user_id == current_user.id).first()
        if not p:
            raise HTTPException(status_code=404, detail="Referenced person not found.")
    task = Task(
        user_id=current_user.id,
        title=payload.title.strip(),
        description=payload.description,
        person_id=payload.person_id,
        due_date=payload.due_date,
        due_time=payload.due_time,
        priority=payload.priority,
        status="pending",
        source_context=payload.source_context or "Manually created",
    )
    db.add(task)
    db.flush()

    if payload.create_reminder and payload.due_date:
        s = db.query(UserSetting).filter(UserSetting.user_id == current_user.id).first()
        tz = s.timezone if s else "Asia/Kolkata"
        d_obj = date.fromisoformat(payload.due_date)
        t_obj = time(9, 0)
        if payload.due_time and ":" in payload.due_time:
            hs, ms = payload.due_time.split(":", 1)
            t_obj = time(int(hs), int(ms))
        db.add(
            Reminder(
                user_id=current_user.id,
                task_id=task.id,
                person_id=task.person_id,
                title=task.title,
                message=f"{current_user.name.split()[0]}, reminder: {task.title}.",
                source_context=task.source_context,
                scheduled_at=combine_to_utc(d_obj, t_obj, tz),
                notification_type=payload.notification_type,
                priority=task.priority,
                status="scheduled",
            )
        )
    db.commit()
    db.refresh(task)
    people_map = {p.id: p.name for p in db.query(Person).filter(Person.user_id == current_user.id).all()}
    return _serialize_task(task, people_map)


@router.patch("/{task_id}")
def update_task(
    task_id: str,
    payload: TaskUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    task = db.query(Task).filter(Task.id == task_id, Task.user_id == current_user.id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found.")
    for field in ("title", "description", "person_id", "due_date", "due_time", "priority", "source_context"):
        val = getattr(payload, field)
        if val is not None:
            setattr(task, field, val if val != "" else None)
    if payload.status is not None:
        task.status = payload.status
        task.completed_at = datetime.now(timezone.utc) if payload.status == "completed" else None
    db.commit()
    people_map = {p.id: p.name for p in db.query(Person).filter(Person.user_id == current_user.id).all()}
    return _serialize_task(task, people_map)


@router.post("/{task_id}/complete")
def complete_task(
    task_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    task = db.query(Task).filter(Task.id == task_id, Task.user_id == current_user.id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found.")
    task.status = "completed"
    task.completed_at = datetime.now(timezone.utc)
    db.commit()
    people_map = {p.id: p.name for p in db.query(Person).filter(Person.user_id == current_user.id).all()}
    return _serialize_task(task, people_map)


@router.delete("/{task_id}")
def delete_task(
    task_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    task = db.query(Task).filter(Task.id == task_id, Task.user_id == current_user.id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found.")
    db.delete(task)
    db.commit()
    return {"deleted": True, "id": task_id}
