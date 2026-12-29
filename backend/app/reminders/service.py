"""Reminder lifecycle, snooze escalation, and due-reminder processing."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session

from app.models.entities import Reminder, Task
from app.notifications.service import dispatch_notification


def serialize_reminder(r: Reminder, people_map: dict[str, str] | None = None) -> dict:
    escalation_prompt = None
    if r.snooze_count >= 3 and r.priority not in {"high", "critical"} and r.status in {"scheduled", "snoozed", "triggered"}:
        escalation_prompt = (
            f"You have postponed this reminder {r.snooze_count} times. "
            "Would you like me to mark it as high priority?"
        )
    return {
        "id": r.id,
        "task_id": r.task_id,
        "person_id": r.person_id,
        "person_name": people_map.get(r.person_id) if (people_map and r.person_id) else None,
        "source_conversation_id": r.source_conversation_id,
        "title": r.title,
        "message": r.message,
        "source_context": r.source_context,
        "scheduled_at": r.scheduled_at.isoformat(),
        "notification_type": r.notification_type,
        "priority": r.priority,
        "status": r.status,
        "repeat_rule": r.repeat_rule or "none",
        "snooze_count": r.snooze_count,
        "escalation_prompt": escalation_prompt,
        "action_type": r.action_type or "general",
        "action_target": r.action_target,
        "created_at": r.created_at.isoformat(),
        "completed_at": r.completed_at.isoformat() if r.completed_at else None,
    }


def complete_reminder(db: Session, reminder: Reminder) -> Reminder:
    now = datetime.now(timezone.utc)
    reminder.status = "completed"
    reminder.completed_at = now
    if reminder.task_id:
        task = db.query(Task).filter(Task.id == reminder.task_id, Task.user_id == reminder.user_id).first()
        if task and task.status == "pending":
            task.status = "completed"
            task.completed_at = now
    # Handle repeating reminder
    if reminder.repeat_rule and reminder.repeat_rule != "none":
        delta_map = {
            "daily": timedelta(days=1),
            "weekly": timedelta(days=7),
            "monthly": timedelta(days=30),
            "yearly": timedelta(days=365),
        }
        delta = delta_map.get(reminder.repeat_rule)
        if delta:
            db.add(
                Reminder(
                    user_id=reminder.user_id,
                    task_id=reminder.task_id,
                    person_id=reminder.person_id,
                    source_conversation_id=reminder.source_conversation_id,
                    title=reminder.title,
                    message=reminder.message,
                    source_context=reminder.source_context,
                    scheduled_at=reminder.scheduled_at + delta,
                    notification_type=reminder.notification_type,
                    priority=reminder.priority,
                    status="scheduled",
                    repeat_rule=reminder.repeat_rule,
                    action_type=reminder.action_type,
                    action_target=reminder.action_target,
                )
            )
    db.flush()
    return reminder


def snooze_reminder(
    db: Session,
    reminder: Reminder,
    minutes: int | None = None,
    tomorrow: bool = False,
    custom_scheduled_at: datetime | None = None,
) -> tuple[Reminder, str | None]:
    now = datetime.now(timezone.utc)
    if custom_scheduled_at is not None:
        target = custom_scheduled_at if custom_scheduled_at.tzinfo else custom_scheduled_at.replace(tzinfo=timezone.utc)
    elif tomorrow:
        target = (now + timedelta(days=1)).replace(hour=9, minute=0, second=0, microsecond=0)
    else:
        mins = minutes if (minutes and minutes > 0) else 10
        target = now + timedelta(minutes=mins)

    reminder.scheduled_at = target
    reminder.status = "snoozed"
    reminder.snooze_count = (reminder.snooze_count or 0) + 1
    db.flush()

    escalation = None
    if reminder.snooze_count >= 3 and reminder.priority not in {"high", "critical"}:
        escalation = (
            f"You have postponed this reminder {reminder.snooze_count} times. "
            "Would you like me to mark it as high priority?"
        )
    return reminder, escalation


def check_and_trigger_due_reminders(db: Session, user_id: str | None = None) -> int:
    """Find due scheduled/snoozed reminders and dispatch notifications."""
    now = datetime.now(timezone.utc)
    query = db.query(Reminder).filter(Reminder.status.in_(["scheduled", "snoozed"]))
    if user_id:
        query = query.filter(Reminder.user_id == user_id)
    candidates = query.all()
    triggered = 0
    for rem in candidates:
        sched = rem.scheduled_at if rem.scheduled_at.tzinfo else rem.scheduled_at.replace(tzinfo=timezone.utc)
        if sched <= now:
            rem.status = "triggered"
            channel = "alarm" if "alarm" in (rem.notification_type or "") else ("voice" if "voice" in (rem.notification_type or "") else "in_app")
            dispatch_notification(
                db=db,
                user_id=rem.user_id,
                title=rem.title,
                message=rem.message,
                channel=channel,
                priority=rem.priority,
                reminder_id=rem.id,
                metadata={
                    "notification_type": rem.notification_type,
                    "source_context": rem.source_context,
                    "action_type": rem.action_type,
                    "action_target": rem.action_target,
                    "snooze_count": rem.snooze_count,
                },
            )
            triggered += 1
    if triggered:
        db.commit()
    return triggered
