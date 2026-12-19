import hashlib
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError, VerificationError, InvalidHashError
from cryptography.fernet import Fernet

from app.core.config import get_settings

password_hasher = PasswordHasher(
    time_cost=2,
    memory_cost=65536,
    parallelism=2,
    hash_len=32,
    salt_len=16,
)


def hash_password(password: str) -> str:
    return password_hasher.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    try:
        return password_hasher.verify(hashed_password, plain_password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def create_access_token(
    user_id: str,
    role: str,
    permissions: List[str],
    expires_delta: Optional[timedelta] = None,
) -> str:
    settings = get_settings()
    now = datetime.now(timezone.utc)
    expire = now + (expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES))
    payload: Dict[str, Any] = {
        "sub": str(user_id),
        "role": role,
        "permissions": permissions,
        "type": "access",
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp()),
        "jti": str(uuid.uuid4()),
    }
    return jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def decode_access_token(token: str) -> Dict[str, Any]:
    settings = get_settings()
    payload = jwt.decode(
        token,
        settings.JWT_SECRET_KEY,
        algorithms=[settings.JWT_ALGORITHM],
    )
    if payload.get("type") != "access":
        raise jwt.InvalidTokenError("Invalid token type")
    return payload


def generate_refresh_token() -> Tuple[str, str]:
    """Return (raw_token, sha256_hash) for opaque refresh token rotation."""
    raw = f"mcy_rt_{secrets.token_urlsafe(48)}"
    token_hash = hashlib.sha256(raw.encode("utf-8")).hexdigest()
    return raw, token_hash


def hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def _get_fernet() -> Fernet:
    settings = get_settings()
    key = settings.QR_ENCRYPTION_KEY.encode("utf-8")
    return Fernet(key)


def generate_qr_token() -> Tuple[str, str, str]:
    """
    Generate a cryptographically random QR token.
    Returns (raw_token, token_hash, encrypted_token).
    - raw_token is encoded into the QR image (contains zero PII / predictable IDs).
    - token_hash (SHA-256) is stored and indexed in DB for O(1) verification.
    - encrypted_token is Fernet-encrypted at rest so PDFs can be regenerated or reissued cleanly.
    """
    raw_token = f"MCY1.{secrets.token_urlsafe(32)}"
    token_hash = hash_token(raw_token)
    encrypted_token = _get_fernet().encrypt(raw_token.encode("utf-8")).decode("utf-8")
    return raw_token, token_hash, encrypted_token


def decrypt_qr_token(encrypted_token: str) -> str:
    return _get_fernet().decrypt(encrypted_token.encode("utf-8")).decode("utf-8")
