"""Encryption helpers for sensitive local fields using Fernet."""

from __future__ import annotations

import base64
import hashlib
import logging

from app.config import settings

logger = logging.getLogger("ai_reminder.crypto")

try:
    from cryptography.fernet import Fernet, InvalidToken
    _HAS_CRYPTO = True
except ImportError:  # pragma: no cover
    Fernet = None  # type: ignore[assignment]
    InvalidToken = Exception  # type: ignore[assignment]
    _HAS_CRYPTO = False

ENC_PREFIX = "enc:v1:"


def _build_fernet() -> Fernet | None:
    if not _HAS_CRYPTO:
        return None
    if settings.data_encryption_key:
        raw_key = settings.data_encryption_key.encode("utf-8")
        try:
            return Fernet(raw_key)
        except Exception:
            derived = base64.urlsafe_b64encode(hashlib.sha256(raw_key).digest())
            return Fernet(derived)
    derived = base64.urlsafe_b64encode(
        hashlib.sha256(f"ai-reminder-local:{settings.secret_key}".encode("utf-8")).digest()
    )
    return Fernet(derived)


_FERNET = _build_fernet()


def encrypt_text(plain: str, enabled: bool = True) -> tuple[str, bool]:
    if not enabled or not plain or _FERNET is None:
        return plain, False
    if plain.startswith(ENC_PREFIX):
        return plain, True
    token = _FERNET.encrypt(plain.encode("utf-8")).decode("utf-8")
    return f"{ENC_PREFIX}{token}", True


def decrypt_text(value: str | None) -> str:
    if not value:
        return ""
    if not value.startswith(ENC_PREFIX):
        return value
    if _FERNET is None:
        return "[Encrypted content - encryption library unavailable]"
    token = value[len(ENC_PREFIX):]
    try:
        return _FERNET.decrypt(token.encode("utf-8")).decode("utf-8")
    except InvalidToken:
        logger.warning("Failed to decrypt a stored field (key mismatch).")
        return "[Encrypted content - unable to decrypt with current key]"


def crypto_available() -> bool:
    return _FERNET is not None
