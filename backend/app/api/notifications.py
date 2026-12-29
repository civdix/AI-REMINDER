"""Notifications API router."""

from __future__ import annotations

from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.auth.deps import get_current_user
from app.database.session import get_db
from app.models.entities import Notification, User
from app.notifications.service import dispatch_notification, serialize_notification

router = APIRouter(prefix="/api/notifications", tags=["notifications"])


@router.get("")
def list_notifications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id)
        .order_by(Notification.created_at.desc())
        .limit(100)
        .all()
    )
    return {
        "items": [serialize_notification(n) for n in rows],
        "unread_count": sum(1 for n in rows if n.status == "unread"),
    }


@router.post("/test")
def send_test_notification(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    n = dispatch_notification(
        db=db,
        user_id=current_user.id,
        title="AI REMINDER Test Alert",
        message=f"{current_user.name.split()[0]}, your voice, alarm, and browser notifications are active.",
        channel="voice",
        priority="high",
        metadata={"is_test": True},
    )
    db.commit()
    return serialize_notification(n)


@router.post("/{notification_id}/read")
def mark_read(
    notification_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    n = db.query(Notification).filter(Notification.id == notification_id, Notification.user_id == current_user.id).first()
    if not n:
        raise HTTPException(status_code=404, detail="Notification not found.")
    n.status = "read"
    n.read_at = datetime.now(timezone.utc)
    db.commit()
    return serialize_notification(n)


@router.post("/read-all")
def mark_all_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    db.query(Notification).filter(Notification.user_id == current_user.id, Notification.status == "unread").update(
        {"status": "read", "read_at": now}
    )
    db.commit()
    return {"ok": True}
