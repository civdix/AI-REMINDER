"""Authentication API router (register, login, demo login, me, PIN lock verify)."""

from __future__ import annotations

from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth.deps import get_current_user
from app.auth.security import create_access_token, hash_password, verify_password
from app.config import settings
from app.database.session import get_db
from app.memory.service import ensure_default_categories
from app.models.entities import AuditLog, User, UserSetting
from app.schemas.auth import AuthResponse, LoginRequest, PinVerifyRequest, RegisterRequest, UserOut
from app.services.demo_seed import ensure_demo_account

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _user_out(user: User) -> UserOut:
    return UserOut(
        id=user.id,
        name=user.name,
        email=user.email,
        is_demo=user.is_demo,
        created_at=user.created_at,
    )


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    existing = db.query(User).filter(User.email == payload.email).first()
    if existing:
        raise HTTPException(status_code=400, detail="An account with this email already exists.")

    user = User(
        name=payload.name.strip(),
        email=payload.email,
        password_hash=hash_password(payload.password),
        is_demo=False,
        is_active=True,
    )
    db.add(user)
    db.flush()

    db.add(
        UserSetting(
            user_id=user.id,
            consent_policy_accepted_at=datetime.now(timezone.utc) if payload.consent_accepted else None,
        )
    )
    ensure_default_categories(db, user.id)
    db.add(AuditLog(user_id=user.id, action="user_registered", entity_type="user", entity_id=user.id))
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id)
    return AuthResponse(access_token=token, user=_user_out(user))


@router.post("/login", response_model=AuthResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email, User.is_active.is_(True)).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    db.add(AuditLog(user_id=user.id, action="user_login", entity_type="user", entity_id=user.id))
    db.commit()
    token = create_access_token(user.id)
    return AuthResponse(access_token=token, user=_user_out(user))


@router.post("/demo", response_model=AuthResponse)
def demo_login(db: Session = Depends(get_db)):
    if not settings.enable_demo_mode:
        raise HTTPException(status_code=403, detail="Demo mode is disabled on this server.")
    user = ensure_demo_account(db)
    token = create_access_token(user.id)
    return AuthResponse(access_token=token, user=_user_out(user))


@router.get("/me", response_model=UserOut)
def me(current_user: User = Depends(get_current_user)):
    return _user_out(current_user)


@router.post("/verify-pin")
def verify_pin(
    payload: PinVerifyRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user_settings = db.query(UserSetting).filter(UserSetting.user_id == current_user.id).first()
    if not user_settings or not user_settings.app_lock_enabled or not user_settings.pin_hash:
        return {"unlocked": True}
    if verify_password(payload.pin, user_settings.pin_hash):
        return {"unlocked": True}
    raise HTTPException(status_code=403, detail="Incorrect PIN.")
