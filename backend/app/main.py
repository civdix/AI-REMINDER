"""FastAPI entrypoint for AI REMINDER — 'You Talk. We Remember.'"""

from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.api import (
    agents,
    assistant,
    auth,
    conversations,
    events,
    memories,
    notifications,
    people,
    privacy,
    reminders,
    settings as settings_api,
    tasks as tasks_router,
)
from app.auth.rate_limit import RateLimitMiddleware
from app.config import settings
from app.database.session import SessionLocal, init_db
from app.scheduler.local_scheduler import LocalReminderScheduler
from app.services.demo_seed import ensure_demo_account
from app.utils.logging import configure_logging

configure_logging()
_scheduler = LocalReminderScheduler(interval_seconds=20)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    if settings.enable_demo_mode:
        db = SessionLocal()
        try:
            ensure_demo_account(db)
        finally:
            db.close()
    if not settings.use_celery:
        _scheduler.start()
    yield
    if not settings.use_celery:
        await _scheduler.stop()


app = FastAPI(
    title="AI REMINDER API",
    description="Privacy-first personal AI memory and reminder assistant — You Talk. We Remember.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(RateLimitMiddleware, max_requests_per_minute=settings.rate_limit_per_minute)

# Register API routers
app.include_router(auth.router)
app.include_router(assistant.router)
app.include_router(conversations.router)
app.include_router(memories.router)
app.include_router(tasks_router.router)
app.include_router(reminders.router)
app.include_router(events.router)
app.include_router(people.router)
app.include_router(notifications.router)
app.include_router(privacy.router)
app.include_router(settings_api.router)
app.include_router(agents.router)


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "app": settings.app_name,
        "tagline": "You Talk. We Remember.",
        "privacy_default": "local-first",
        "scheduler": "celery" if settings.use_celery else "local-in-process",
        "demo_mode": settings.enable_demo_mode,
    }


# Serve static frontend (HTML/CSS/JS) cleanly
if settings.frontend_dir.exists():
    app.mount("/css", StaticFiles(directory=str(settings.frontend_dir / "css")), name="css")
    app.mount("/js", StaticFiles(directory=str(settings.frontend_dir / "js")), name="js")

    @app.get("/manifest.json")
    def manifest():
        return FileResponse(settings.frontend_dir / "manifest.json")

    @app.get("/")
    def index():
        return FileResponse(settings.frontend_dir / "index.html")
