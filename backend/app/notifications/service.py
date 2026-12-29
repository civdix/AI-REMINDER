"""Extensible multi-channel notification provider abstraction."""

from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any

from sqlalchemy.orm import Session

from app.models.entities import Notification


class NotificationProvider(ABC):
    channel: str

    @abstractmethod
    def send(self, db: Session, user_id: str, title: str, message: str, **kwargs) -> Notification:
        raise NotImplementedError


class InAppNotificationProvider(NotificationProvider):
    channel = "in_app"

    def send(self, db: Session, user_id: str, title: str, message: str, **kwargs) -> Notification:
        notif = Notification(
            user_id=user_id,
            reminder_id=kwargs.get("reminder_id"),
            title=title[:220],
            message=message,
            channel=kwargs.get("channel_override", self.channel),
            priority=kwargs.get("priority", "medium"),
            status="unread",
            metadata_json=kwargs.get("metadata") or {},
        )
        db.add(notif)
        db.flush()
        return notif


class BrowserPushProvider(NotificationProvider):
    """Stub adapter for Web Push VAPID integration."""

    channel = "push"

    def send(self, db: Session, user_id: str, title: str, message: str, **kwargs) -> Notification:
        return InAppNotificationProvider().send(
            db, user_id, title, message, channel_override="browser", **kwargs
        )


def dispatch_notification(
    db: Session,
    user_id: str,
    title: str,
    message: str,
    channel: str = "in_app",
    priority: str = "medium",
    reminder_id: str | None = None,
    metadata: dict[str, Any] | None = None,
) -> Notification:
    provider = InAppNotificationProvider()
    return provider.send(
        db=db,
        user_id=user_id,
        title=title,
        message=message,
        reminder_id=reminder_id,
        priority=priority,
        channel_override=channel,
        metadata=metadata or {},
    )


def serialize_notification(n: Notification) -> dict:
    return {
        "id": n.id,
        "reminder_id": n.reminder_id,
        "title": n.title,
        "message": n.message,
        "channel": n.channel,
        "priority": n.priority,
        "status": n.status,
        "metadata": n.metadata_json or {},
        "created_at": n.created_at.isoformat(),
        "read_at": n.read_at.isoformat() if n.read_at else None,
    }
