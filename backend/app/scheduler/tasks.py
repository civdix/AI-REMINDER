"""Celery background task definitions (reminder checks & privacy retention)."""

from __future__ import annotations

from app.database.session import SessionLocal
from app.reminders.service import check_and_trigger_due_reminders
from app.scheduler.celery_app import celery_app
from app.services.privacy_service import enforce_retention_policies


def _run_due_check() -> int:
    db = SessionLocal()
    try:
        return check_and_trigger_due_reminders(db)
    finally:
        db.close()


def _run_retention() -> dict:
    db = SessionLocal()
    try:
        return enforce_retention_policies(db)
    finally:
        db.close()


if celery_app is not None:
    @celery_app.task(name="app.scheduler.tasks.process_due_reminders")
    def process_due_reminders() -> int:
        return _run_due_check()

    @celery_app.task(name="app.scheduler.tasks.run_privacy_retention")
    def run_privacy_retention() -> dict:
        return _run_retention()
else:
    process_due_reminders = _run_due_check
    run_privacy_retention = _run_retention
