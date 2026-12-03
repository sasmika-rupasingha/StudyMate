"""Passwords, sessions, CSRF and rate limiting."""

import hashlib
import hmac
import secrets
import time
from collections import defaultdict, deque
from datetime import UTC, datetime, timedelta

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError
from fastapi import Request, Response

from .config import get_settings

SESSION_COOKIE = "sm_session"
CSRF_COOKIE = "sm_csrf"
CSRF_HEADER = "X-CSRF-Token"

_hasher = PasswordHasher()  # argon2id with library defaults
# Verified against when the email is unknown, so login time doesn't reveal which emails exist.
_DUMMY_HASH = _hasher.hash("not-a-real-password")


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password_hash: str | None, password: str) -> bool:
    try:
        return _hasher.verify(password_hash or _DUMMY_HASH, password) and password_hash is not None
    except (VerifyMismatchError, InvalidHashError):
        return False


def new_token() -> str:
    return secrets.token_urlsafe(32)


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def new_id() -> str:
    return secrets.token_hex(8)


def session_expiry() -> datetime:
    return datetime.now(UTC) + timedelta(days=get_settings().session_days)


def set_auth_cookies(response: Response, session_token: str) -> None:
    s = get_settings()
    max_age = s.session_days * 86400
    response.set_cookie(
        SESSION_COOKIE,
        session_token,
        max_age=max_age,
        httponly=True,
        secure=s.cookie_secure,
        samesite="strict",
        path="/",
    )
    set_csrf_cookie(response)


def set_csrf_cookie(response: Response) -> str:
    s = get_settings()
    token = new_token()
    # Readable by the page (double-submit pattern), never by other sites thanks to SameSite.
    response.set_cookie(
        CSRF_COOKIE,
        token,
        max_age=s.session_days * 86400,
        httponly=False,
        secure=s.cookie_secure,
        samesite="strict",
        path="/",
    )
    return token


def clear_auth_cookies(response: Response) -> None:
    response.delete_cookie(SESSION_COOKIE, path="/")
    response.delete_cookie(CSRF_COOKIE, path="/")


def csrf_ok(request: Request) -> bool:
    cookie = request.cookies.get(CSRF_COOKIE, "")
    header = request.headers.get(CSRF_HEADER, "")
    return bool(cookie) and hmac.compare_digest(cookie, header)


class RateLimiter:
    """Sliding-window limiter kept in memory (one API process). Use Redis when scaling out."""

    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def allow(self, key: str, limit: int, window: float = 60.0) -> bool:
        now = time.monotonic()
        q = self._hits[key]
        while q and now - q[0] > window:
            q.popleft()
        if len(q) >= limit:
            return False
        q.append(now)
        return True

    def reset(self) -> None:
        self._hits.clear()


limiter = RateLimiter()
