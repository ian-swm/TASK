from __future__ import annotations

import base64
import hashlib
import hmac
import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone


COOKIE_NAME = "kenobi_session"

# A PIN is low-entropy; keep the work factor reasonably high.
PBKDF2_ITERATIONS = 250_000


def utcnow_iso() -> str:
    # Lexicographically sortable, SQLite-friendly, explicit UTC.
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def _b64e(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).decode("ascii").rstrip("=")


def _b64d(s: str) -> bytes:
    pad = "=" * ((4 - (len(s) % 4)) % 4)
    return base64.urlsafe_b64decode((s + pad).encode("ascii"))


def hash_pin(pin: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac("sha256", pin.encode("utf-8"), salt, PBKDF2_ITERATIONS, dklen=32)
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${_b64e(salt)}${_b64e(dk)}"


def verify_pin(pin: str, stored: str) -> bool:
    try:
        algo, iter_s, salt_s, hash_s = stored.split("$", 3)
        if algo != "pbkdf2_sha256":
            return False
        iters = int(iter_s)
        if iters < 50_000:
            # Refuse obviously-too-weak hashes.
            return False
        salt = _b64d(salt_s)
        expected = _b64d(hash_s)
    except Exception:
        return False

    dk = hashlib.pbkdf2_hmac("sha256", pin.encode("utf-8"), salt, iters, dklen=len(expected))
    return hmac.compare_digest(dk, expected)


def new_session_token() -> str:
    # URL-safe, high entropy, compact enough for cookies.
    return secrets.token_urlsafe(32)


def hash_session_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


@dataclass(frozen=True)
class Session:
    token: str
    token_hash: str
    expires_at: str


def new_session(ttl_hours: int) -> Session:
    token = new_session_token()
    token_hash = hash_session_token(token)
    expires = datetime.now(timezone.utc) + timedelta(hours=max(1, ttl_hours))
    expires_at = expires.isoformat(timespec="milliseconds").replace("+00:00", "Z")
    return Session(token=token, token_hash=token_hash, expires_at=expires_at)

