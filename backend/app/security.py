from datetime import datetime, timedelta, timezone
import hashlib

import bcrypt
import jwt

from .config import settings

ALGO = "HS256"


def hash_password(plain: str) -> str:
    return bcrypt.hashpw(plain.encode()[:72], bcrypt.gensalt()).decode()


def verify_password(plain: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(plain.encode()[:72], hashed.encode())
    except ValueError:
        return False


def password_version(password_hash: str) -> str:
    """Short fingerprint of the stored hash; changing it invalidates old tokens."""
    return hashlib.sha256(password_hash.encode("utf-8")).hexdigest()[:16]


def create_token(user_id: int, password_hash: str) -> str:
    exp = datetime.now(timezone.utc) + timedelta(minutes=settings.jwt_expire_minutes)
    return jwt.encode(
        {"sub": str(user_id), "exp": exp, "pwd": password_version(password_hash)},
        settings.jwt_secret_value,
        algorithm=ALGO,
    )


def decode_token(token: str, password_hash: str | None = None) -> int | None:
    try:
        payload = jwt.decode(token, settings.jwt_secret_value, algorithms=[ALGO])
        if password_hash is not None and payload.get("pwd") != password_version(password_hash):
            return None
        return int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        return None
