"""In-process async fallback scheduler so reminders trigger locally without Redis/Celery."""

from __future__ import annotations

import asyncio
import logging

from app.database.session import SessionLocal
from app.reminders.service import check_and_trigger_due_reminders
from app.services.privacy_service import enforce_retention_policies

logger = logging.getLogger("ai_reminder.scheduler")


class LocalReminderScheduler:
    def __init__(self, interval_seconds: int = 20):
        self.interval = interval_seconds
        self._task: asyncio.Task | None = None
        self._running = False

    def start(self) -> None:
        if self._running:
            return
        self._running = True
        self._task = asyncio.create_task(self._loop())
        logger.info("Local reminder scheduler started (interval=%ss).", self.interval)

    async def stop(self) -> None:
        self._running = False
        if self._task:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
            self._task = None

    async def _loop(self) -> None:
        ticks = 0
        while self._running:
            try:
                db = SessionLocal()
                try:
                    triggered = check_and_trigger_due_reminders(db)
                    if triggered:
                        logger.info("Triggered %s due reminder(s).", triggered)
                    ticks += 1
                    if ticks % 180 == 0:  # roughly hourly
                        enforce_retention_policies(db)
                finally:
                    db.close()
            except Exception as exc:
                logger.warning("Scheduler tick error (%s).", type(exc).__name__)
            await asyncio.sleep(self.interval)
