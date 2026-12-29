"""Optional Celery configuration for Redis-backed background scheduling."""

from __future__ import annotations

from app.config import settings

try:
    from celery import Celery
    from celery.schedules import crontab

    celery_app = Celery(
        "ai_reminder",
        broker=settings.celery_broker_url,
        backend=settings.celery_result_backend,
        include=["app.scheduler.tasks"],
    )
    celery_app.conf.update(
        timezone="UTC",
        enable_utc=True,
        task_serializer="json",
        result_serializer="json",
        accept_content=["json"],
        beat_schedule={
            "check-due-reminders-every-minute": {
                "task": "app.scheduler.tasks.process_due_reminders",
                "schedule": 60.0,
            },
            "enforce-privacy-retention-daily": {
                "task": "app.scheduler.tasks.run_privacy_retention",
                "schedule": crontab(hour=3, minute=0),
            },
        },
    )
except ImportError:
    celery_app = None
