"""Application configuration loaded from environment variables."""

from __future__ import annotations

import os
import secrets
from dataclasses import dataclass, field
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BASE_DIR.parent
FRONTEND_DIR = PROJECT_ROOT / "frontend"


def _load_dotenv(env_path: Path) -> None:
    if not env_path.exists():
        return
    for raw in env_path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        os.environ.setdefault(key, value)


_load_dotenv(PROJECT_ROOT / ".env")
_load_dotenv(BASE_DIR / ".env")


def _get_bool(key: str, default: bool = False) -> bool:
    val = os.getenv(key)
    if val is None:
        return default
    return val.strip().lower() in {"1", "true", "yes", "on"}


def _get_int(key: str, default: int) -> int:
    val = os.getenv(key)
    if val is None:
        return default
    try:
        return int(val.strip())
    except ValueError:
        return default


def _get_secret_key() -> str:
    env_key = os.getenv("SECRET_KEY", "").strip()
    if env_key and env_key != "change-this-to-a-long-random-secret-key-at-least-32-chars":
        return env_key
    # Persist a local generated key for dev sessions so tokens stay valid across restarts
    key_file = BASE_DIR / ".secret_key"
    if key_file.exists():
        existing = key_file.read_text(encoding="utf-8").strip()
        if existing:
            return existing
    generated = secrets.token_urlsafe(48)
    try:
        key_file.write_text(generated, encoding="utf-8")
    except OSError:
        pass
    return generated


@dataclass
class Settings:
    app_name: str = os.getenv("APP_NAME", "AI REMINDER")
    app_env: str = os.getenv("APP_ENV", "development")
    debug: bool = _get_bool("DEBUG", False)
    secret_key: str = field(default_factory=_get_secret_key)
    data_encryption_key: str = os.getenv("DATA_ENCRYPTION_KEY", "").strip()

    database_url: str = os.getenv(
        "DATABASE_URL",
        f"sqlite:///{(BASE_DIR / 'ai_reminder.db').as_posix()}",
    )

    use_celery: bool = _get_bool("USE_CELERY", False)
    redis_url: str = os.getenv("REDIS_URL", "redis://localhost:6379/0")
    celery_broker_url: str = os.getenv("CELERY_BROKER_URL", "redis://localhost:6379/0")
    celery_result_backend: str = os.getenv("CELERY_RESULT_BACKEND", "redis://localhost:6379/1")

    access_token_expire_minutes: int = _get_int("ACCESS_TOKEN_EXPIRE_MINUTES", 1440)
    rate_limit_per_minute: int = _get_int("RATE_LIMIT_PER_MINUTE", 180)
    cors_origins: list[str] = field(
        default_factory=lambda: [
            o.strip()
            for o in os.getenv(
                "CORS_ORIGINS",
                "http://localhost:8000,http://127.0.0.1:8000",
            ).split(",")
            if o.strip()
        ]
    )

    default_audio_retention_hours: int = _get_int("DEFAULT_AUDIO_RETENTION_HOURS", 0)
    default_transcript_retention_days: int = _get_int("DEFAULT_TRANSCRIPT_RETENTION_DAYS", 90)
    default_memory_retention_days: int = _get_int("DEFAULT_MEMORY_RETENTION_DAYS", 365)

    ai_default_provider: str = os.getenv("AI_DEFAULT_PROVIDER", "local").strip().lower()
    cloud_llm_api_key: str = os.getenv("CLOUD_LLM_API_KEY", "").strip()
    cloud_llm_base_url: str = os.getenv("CLOUD_LLM_BASE_URL", "https://api.openai.com/v1").strip().rstrip("/")
    cloud_llm_model: str = os.getenv("CLOUD_LLM_MODEL", "gpt-4o-mini").strip()

    stt_provider: str = os.getenv("STT_PROVIDER", "browser").strip().lower()
    whisper_model: str = os.getenv("WHISPER_MODEL", "small").strip()
    cloud_stt_api_key: str = os.getenv("CLOUD_STT_API_KEY", "").strip()
    cloud_stt_base_url: str = os.getenv("CLOUD_STT_BASE_URL", "").strip()

    tts_provider: str = os.getenv("TTS_PROVIDER", "browser").strip().lower()
    enable_demo_mode: bool = _get_bool("ENABLE_DEMO_MODE", True)

    audio_temp_dir: Path = BASE_DIR / "tmp_audio"
    frontend_dir: Path = FRONTEND_DIR


settings = Settings()
settings.audio_temp_dir.mkdir(parents=True, exist_ok=True)
