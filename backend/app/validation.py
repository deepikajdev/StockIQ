"""Shared password policy for API-created or changed credentials.

Bootstrap passwords are validated separately in ``app.config``; this module is
for passwords accepted by authenticated API endpoints. It never logs or returns
the value it validates.
"""
from __future__ import annotations

from .config import INSECURE_BOOTSTRAP_PASSWORDS

MIN_PASSWORD_LENGTH = 12
MAX_PASSWORD_BYTES = 72  # bcrypt silently truncates beyond this boundary.
_WEAK_PASSWORDS = {value.lower() for value in INSECURE_BOOTSTRAP_PASSWORDS}


def validate_new_password(value: str) -> str:
    """Return a permitted new password or raise a generic validation error."""
    if len(value) < MIN_PASSWORD_LENGTH:
        raise ValueError(f"Password must be at least {MIN_PASSWORD_LENGTH} characters")
    if len(value.encode("utf-8")) > MAX_PASSWORD_BYTES:
        raise ValueError("Password must be at most 72 bytes")
    if value.strip().lower() in _WEAK_PASSWORDS:
        raise ValueError("Password is too common")
    if not any(character.isalpha() for character in value):
        raise ValueError("Password must include a letter")
    if not any(character.isdigit() for character in value):
        raise ValueError("Password must include a number")
    return value
