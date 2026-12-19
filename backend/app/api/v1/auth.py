from datetime import datetime, timedelta, timezone
from typing import List
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.exceptions import ConflictError, NotFoundError, UnauthorizedError
from app.core.limiter import limiter
from app.core.security import (
    create_access_token,
    generate_refresh_token,
    hash_password,
    hash_token,
    verify_password,
)
from app.middleware.auth import (
    extract_client_meta,
    get_current_user,
    get_user_permissions,
    require_permission,
)
from app.models.auth import RefreshToken, Role, User
from app.schemas.auth import (
    LoginRequest,
    LogoutRequest,
    RefreshRequest,
    RoleOut,
    TokenResponse,
    UserCreate,
    UserOut,
    UserUpdate,
)
from app.services.audit_service import record_audit_log

router = APIRouter(prefix="/auth", tags=["Authentication & Users"])


def _to_user_out(user: User) -> UserOut:
    return UserOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        phone=user.phone,
        is_active=user.is_active,
        role_name=user.role.name if user.role else "",
        role_display_name=user.role.display_name if user.role else "",
        permissions=get_user_permissions(user),
        last_login_at=user.last_login_at,
        created_at=user.created_at,
    )


@router.post("/login", response_model=TokenResponse)
@limiter.limit("10/minute")
def login(request: Request, payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.scalar(
        select(User).where(User.email == payload.email.lower(), User.deleted_at.is_(None))
    )
    if not user or not verify_password(payload.password, user.password_hash):
        raise UnauthorizedError("Invalid email or password")
    if not user.is_active:
        raise UnauthorizedError("Your account has been deactivated")

    settings = get_settings()
    now = datetime.now(timezone.utc)
    ip, ua = extract_client_meta(request)

    perms = get_user_permissions(user)
    access_token = create_access_token(
        user_id=str(user.id),
        role=user.role.name,
        permissions=perms,
    )
    raw_refresh, refresh_hash = generate_refresh_token()
    rt = RefreshToken(
        user_id=user.id,
        token_hash=refresh_hash,
        family_id=uuid4(),
        expires_at=now + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
        user_agent=ua,
        ip_address=ip,
    )
    db.add(rt)
    user.last_login_at = now

    record_audit_log(
        db,
        actor_user_id=user.id,
        action="auth.login",
        entity_type="user",
        entity_id=str(user.id),
        ip_address=ip,
        user_agent=ua,
    )
    db.commit()

    return TokenResponse(
        access_token=access_token,
        refresh_token=raw_refresh,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        user=_to_user_out(user),
    )


@router.post("/refresh", response_model=TokenResponse)
@limiter.limit("30/minute")
def refresh_token(request: Request, payload: RefreshRequest, db: Session = Depends(get_db)):
    settings = get_settings()
    now = datetime.now(timezone.utc)
    token_hash = hash_token(payload.refresh_token)

    existing = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == token_hash))
    if not existing:
        raise UnauthorizedError("Invalid refresh token")

    # Refresh token reuse detection: revoke entire token family if already revoked
    if existing.revoked_at is not None:
        family_tokens = db.scalars(
            select(RefreshToken).where(RefreshToken.family_id == existing.family_id)
        ).all()
        for t in family_tokens:
            if t.revoked_at is None:
                t.revoked_at = now
        db.commit()
        raise UnauthorizedError("Refresh token reuse detected; session revoked")

    if existing.expires_at <= now:
        raise UnauthorizedError("Refresh token expired")

    user = db.get(User, existing.user_id)
    if not user or user.deleted_at is not None or not user.is_active:
        raise UnauthorizedError("User account inactive")

    ip, ua = extract_client_meta(request)
    new_raw, new_hash = generate_refresh_token()
    new_rt = RefreshToken(
        user_id=user.id,
        token_hash=new_hash,
        family_id=existing.family_id,
        expires_at=now + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
        user_agent=ua,
        ip_address=ip,
    )
    db.add(new_rt)
    db.flush()

    existing.revoked_at = now
    existing.replaced_by_id = new_rt.id

    access_token = create_access_token(
        user_id=str(user.id),
        role=user.role.name,
        permissions=get_user_permissions(user),
    )
    db.commit()

    return TokenResponse(
        access_token=access_token,
        refresh_token=new_raw,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        user=_to_user_out(user),
    )


@router.post("/logout", status_code=status.HTTP_200_OK)
def logout(
    payload: LogoutRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    if payload.refresh_token:
        rt = db.scalar(
            select(RefreshToken).where(
                RefreshToken.token_hash == hash_token(payload.refresh_token),
                RefreshToken.user_id == current_user.id,
            )
        )
        if rt and rt.revoked_at is None:
            rt.revoked_at = now
    else:
        tokens = db.scalars(
            select(RefreshToken).where(
                RefreshToken.user_id == current_user.id,
                RefreshToken.revoked_at.is_(None),
            )
        ).all()
        for t in tokens:
            t.revoked_at = now

    record_audit_log(
        db,
        actor_user_id=current_user.id,
        action="auth.logout",
        entity_type="user",
        entity_id=str(current_user.id),
    )
    db.commit()
    return {"message": "Logged out successfully"}


@router.get("/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)):
    return _to_user_out(current_user)


@router.get("/roles", response_model=List[RoleOut])
def list_roles(
    _: User = Depends(require_permission("roles:read")),
    db: Session = Depends(get_db),
):
    return db.scalars(select(Role).order_by(Role.name)).all()


@router.get("/users", response_model=List[UserOut])
def list_users(
    _: User = Depends(require_permission("users:read")),
    db: Session = Depends(get_db),
):
    users = db.scalars(
        select(User).where(User.deleted_at.is_(None)).order_by(User.created_at.desc())
    ).all()
    return [_to_user_out(u) for u in users]


@router.post("/users", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def create_user(
    request: Request,
    payload: UserCreate,
    actor: User = Depends(require_permission("users:write")),
    db: Session = Depends(get_db),
):
    email_lower = payload.email.lower()
    if db.scalar(select(User).where(User.email == email_lower)):
        raise ConflictError(f"User with email '{email_lower}' already exists")

    role = db.scalar(select(Role).where(Role.name == payload.role_name))
    if not role:
        raise NotFoundError(f"Role '{payload.role_name}' not found")

    user = User(
        email=email_lower,
        full_name=payload.full_name.strip(),
        phone=payload.phone,
        password_hash=hash_password(payload.password),
        role_id=role.id,
        is_active=payload.is_active,
    )
    db.add(user)
    db.flush()

    ip, ua = extract_client_meta(request)
    record_audit_log(
        db,
        actor_user_id=actor.id,
        action="user.create",
        entity_type="user",
        entity_id=str(user.id),
        new_values={"email": user.email, "role": role.name, "is_active": user.is_active},
        ip_address=ip,
        user_agent=ua,
    )
    db.commit()
    db.refresh(user)
    return _to_user_out(user)


@router.patch("/users/{user_id}", response_model=UserOut)
def update_user(
    request: Request,
    user_id: UUID,
    payload: UserUpdate,
    actor: User = Depends(require_permission("users:write")),
    db: Session = Depends(get_db),
):
    user = db.get(User, user_id)
    if not user or user.deleted_at is not None:
        raise NotFoundError("User not found")

    old_vals = {
        "full_name": user.full_name,
        "role": user.role.name if user.role else None,
        "is_active": user.is_active,
    }
    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()
    if payload.phone is not None:
        user.phone = payload.phone
    if payload.password is not None:
        user.password_hash = hash_password(payload.password)
    if payload.role_name is not None:
        role = db.scalar(select(Role).where(Role.name == payload.role_name))
        if not role:
            raise NotFoundError(f"Role '{payload.role_name}' not found")
        user.role_id = role.id
    if payload.is_active is not None:
        if actor.id == user.id and not payload.is_active:
            raise ConflictError("You cannot deactivate your own active admin account")
        user.is_active = payload.is_active

    ip, ua = extract_client_meta(request)
    record_audit_log(
        db,
        actor_user_id=actor.id,
        action="user.update",
        entity_type="user",
        entity_id=str(user.id),
        old_values=old_vals,
        new_values={
            "full_name": user.full_name,
            "role_id": str(user.role_id),
            "is_active": user.is_active,
        },
        ip_address=ip,
        user_agent=ua,
    )
    db.commit()
    db.refresh(user)
    return _to_user_out(user)
