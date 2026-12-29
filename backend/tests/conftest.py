"""Pytest fixtures using an isolated temporary SQLite database."""

from __future__ import annotations

import os
import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

_TMP_DB = Path(tempfile.gettempdir()) / f"ai_reminder_test_{os.getpid()}.db"
os.environ["DATABASE_URL"] = f"sqlite:///{_TMP_DB.as_posix()}"
os.environ["USE_CELERY"] = "false"
os.environ["ENABLE_DEMO_MODE"] = "true"

from app.database.base import Base  # noqa: E402
from app.database.session import engine  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def _reset_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)
    engine.dispose()
    try:
        if _TMP_DB.exists():
            _TMP_DB.unlink()
    except OSError:
        pass


@pytest.fixture()
def client():
    with TestClient(app) as c:
        yield c
