"""Dashboard overview and Daily AI Briefing builder."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session

from app.models.entities import Event, Memory, Notification, Person, Reminder, Task, User, UserSetting
from app.reminders.service import serialize_reminder
from app.utils.crypto import decrypt_text
from app.utils.datetime_parser import format_human_date, local_now

PRIORITY_ORDER = {"critical": 0, "high": 1, "medium": 2, "low": 3, "memory": 4}


def build_daily_briefing(db: Session, user: User) -> dict:
    user_settings = db.query(UserSetting).filter(UserSetting.user_id == user.id).first()
    tz_name = user_settings.timezone if user_settings else "Asia/Kolkata"
    now_local = local_now(tz_name)
    today = now_local.date()
    today_str = today.isoformat()

    people_map = {p.id: p.name for p in db.query(Person).filter(Person.user_id == user.id).all()}

    active_rems = (
        db.query(Reminder)
        .filter(
            Reminder.user_id == user.id,
            Reminder.status.in_(["scheduled", "snoozed", "triggered"]),
        )
        .order_by(Reminder.scheduled_at.asc())
        .all()
    )

    today_reminders = []
    upcoming_reminders = []
    for r in active_rems:
        sched_utc = r.scheduled_at if r.scheduled_at.tzinfo else r.scheduled_at.replace(tzinfo=timezone.utc)
        sched_local = sched_utc.astimezone(now_local.tzinfo)
        ser = serialize_reminder(r, people_map)
        ser["display_time"] = sched_local.strftime("%I:%M %p").lstrip("0")
        ser["display_date"] = format_human_date(sched_local.date().isoformat(), today)
        if sched_local.date() <= today or r.status == "triggered":
            today_reminders.append(ser)
        else:
            upcoming_reminders.append(ser)

    # Sort NOW priority: triggered first, then highest priority, then earliest
    now_candidates = sorted(
        today_reminders,
        key=lambda x: (0 if x["status"] == "triggered" else 1, PRIORITY_ORDER.get(x["priority"], 3), x["scheduled_at"]),
    )
    now_item = now_candidates[0] if now_candidates else (upcoming_reminders[0] if upcoming_reminders else None)

    pending_tasks_rows = (
        db.query(Task)
        .filter(Task.user_id == user.id, Task.status == "pending")
        .all()
    )
    pending_tasks = []
    for t in pending_tasks_rows:
        pending_tasks.append({
            "id": t.id,
            "title": t.title,
            "description": t.description,
            "person_id": t.person_id,
            "person_name": people_map.get(t.person_id) if t.person_id else None,
            "due_date": t.due_date,
            "due_date_human": format_human_date(t.due_date, today) if t.due_date else None,
            "due_time": t.due_time,
            "priority": t.priority,
            "status": t.status,
            "source_context": t.source_context,
            "source_conversation_id": t.source_conversation_id,
        })
    pending_tasks.sort(key=lambda x: (PRIORITY_ORDER.get(x["priority"], 3), x["due_date"] or "9999-99-99"))

    recent_memories_rows = (
        db.query(Memory)
        .filter(Memory.user_id == user.id)
        .order_by(Memory.created_at.desc())
        .limit(5)
        .all()
    )
    important_memories = [
        {
            "id": m.id,
            "type": m.type,
            "title": m.title,
            "content": decrypt_text(m.content),
            "importance": m.importance,
            "person_name": people_map.get(m.person_id) if m.person_id else None,
            "source_context": m.source_context,
            "created_at": m.created_at.isoformat(),
        }
        for m in recent_memories_rows
    ]

    # Suggested birthday/wedding reminders (memory-first intelligence)
    suggested_events = []
    all_events = db.query(Event).filter(Event.user_id == user.id, Event.suggest_reminder.is_(True)).all()
    for ev in all_events:
        try:
            ev_d = datetime.fromisoformat(ev.event_date).date()
        except ValueError:
            continue
        days_away = (ev_d - today).days
        if 0 <= days_away <= 14:
            suggested_events.append({
                "id": ev.id,
                "title": ev.title,
                "event_type": ev.event_type,
                "event_date": ev.event_date,
                "days_away": days_away,
                "prompt": f"Would you like a reminder for {ev.title} on {ev_d.strftime('%B %d')}?",
            })

    unread_notifications = (
        db.query(Notification)
        .filter(Notification.user_id == user.id, Notification.status == "unread")
        .count()
    )

    hour = now_local.hour
    greeting = "Good Morning" if hour < 12 else ("Good Afternoon" if hour < 17 else "Good Evening")

    return {
        "greeting": f"{greeting}, {user.name.split()[0]}",
        "today_date": today_str,
        "today_display": today.strftime("%A, %B %d, %Y"),
        "now_item": now_item,
        "today_reminders": today_reminders,
        "upcoming_reminders": upcoming_reminders[:5],
        "pending_tasks": pending_tasks[:8],
        "important_memories": important_memories,
        "suggested_events": suggested_events,
        "stats": {
            "today_count": len(today_reminders),
            "pending_count": len(pending_tasks),
            "memories_count": db.query(Memory).filter(Memory.user_id == user.id).count(),
            "people_count": len(people_map),
            "unread_notifications": unread_notifications,
        },
    }
