from typing import Callable, List
import uuid

import jwt
from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.database import get_db
from app.core.exceptions import ForbiddenError, UnauthorizedError
from app.core.security import decode_access_token
from app.models.auth import Role, User

bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if not credentials or not credentials.credentials:
        raise UnauthorizedError("Missing bearer token")

    try:
        payload = decode_access_token(credentials.credentials)
    except jwt.ExpiredSignatureError:
        raise UnauthorizedError("Access token expired")
    except jwt.PyJWTError:
        raise UnauthorizedError("Invalid access token")

    user_id_str = payload.get("sub")
    if not user_id_str:
        raise UnauthorizedError("Invalid token subject")

    try:
        user_id = uuid.UUID(user_id_str)
    except ValueError:
        raise UnauthorizedError("Malformed user identifier")

    user = db.scalar(
        select(User)
        .options(selectinload(User.role).selectinload(Role.permissions))
        .where(User.id == user_id)
    )
    if not user or user.deleted_at is not None or not user.is_active:
        raise UnauthorizedError("Account is inactive or unavailable")

    return user


def get_user_permissions(user: User) -> List[str]:
    if not user.role:
        return []
    return [perm.code for perm in user.role.permissions]


def require_permission(*required_permissions: str) -> Callable[[User], User]:
    def dependency(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role and current_user.role.name == "super_admin":
            return current_user
        user_perms = set(get_user_permissions(current_user))
        missing = [perm for perm in required_permissions if perm not in user_perms]
        if missing:
            raise ForbiddenError(
                message="You do not have permission to perform this action",
                details={"missing_permissions": missing},
            )
        return current_user

    return dependency


def require_roles(*allowed_roles: str) -> Callable[[User], User]:
    def dependency(current_user: User = Depends(get_current_user)) -> User:
        role_name = current_user.role.name if current_user.role else ""
        if role_name not in allowed_roles:
            raise ForbiddenError(
                message="Role not authorized for this resource",
                details={"required_roles": list(allowed_roles)},
            )
        return current_user

    return dependency


def extract_client_meta(request: Request) -> tuple[str | None, str | None]:
    forwarded = request.headers.get("x-forwarded-for")
    ip = forwarded.split(",")[0].strip() if forwarded else (request.client.host if request.client else None)
    ua = request.headers.get("user-agent")
    if ua and len(ua) > 255:
        ua = ua[:255]
    return ip, ua
