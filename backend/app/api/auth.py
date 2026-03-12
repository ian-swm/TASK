from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

import sqlite3
import secrets

from ..core.auth import COOKIE_NAME, hash_pin, hash_session_token, new_session, utcnow_iso, verify_pin
from ..core.settings import get_settings
from ..core.todo_permissions import get_allowed_owner_ids
from ..db.connection import get_db


auth_router = APIRouter(prefix="/auth", tags=["auth"])


class UserOut(BaseModel):
    id: int
    first_name: str
    last_name: str
    permission_level: str


class BootstrapOut(BaseModel):
    has_users: bool


class UsersOut(BaseModel):
    items: list[UserOut]


class RegisterIn(BaseModel):
    first_name: str = Field(min_length=1)
    last_name: str = Field(min_length=1)
    pin: str = Field(min_length=4)
    permission_level: str | None = None  # first user defaults to admin


class LoginIn(BaseModel):
    person_id: int
    pin: str = Field(min_length=4)


class SetPinIn(BaseModel):
    """Set or reset PIN. Omit person_id to change own PIN; include it to set another user's PIN (admin or manager for direct reports)."""
    person_id: int | None = None
    pin: str = Field(min_length=4)


class ResetPinIn(BaseModel):
    """Reset PIN from login page (no auth). Use when user forgot PIN; anyone with access to the login page can reset."""
    person_id: int
    pin: str = Field(min_length=4)


def _validate_pin(pin: str) -> None:
    if not pin.isdigit():
        raise HTTPException(status_code=400, detail="PIN must be numeric")
    if len(pin) < 4:
        raise HTTPException(status_code=400, detail="PIN too short (min 4)")


def _validate_permission_level(level: str) -> None:
    if level not in {"admin", "manager", "contributor"}:
        raise HTTPException(status_code=400, detail="Invalid permission_level")


def _user_from_row(row) -> UserOut:
    return UserOut(
        id=int(row["id"]),
        first_name=str(row["first_name"]),
        last_name=str(row["last_name"]),
        permission_level=str(row["permission_level"]),
    )


def _set_session_cookie(resp: Response, token: str, ttl_hours: int) -> None:
    # Cookie is scoped to the SPA origin (Vite proxy in dev).
    resp.set_cookie(
        key=COOKIE_NAME,
        value=token,
        httponly=True,
        samesite="lax",
        secure=False,
        path="/",
        max_age=int(ttl_hours * 3600),
    )


@auth_router.get("/bootstrap", response_model=BootstrapOut)
def bootstrap():
    settings = get_settings()
    with get_db(settings) as conn:
        n = conn.execute("SELECT count(*) AS n FROM people WHERE is_active = 1").fetchone()["n"]
    return {"has_users": int(n) > 0}


@auth_router.get("/users", response_model=UsersOut)
def list_users():
    settings = get_settings()
    with get_db(settings) as conn:
        rows = conn.execute(
            """
            SELECT id, first_name, last_name, permission_level
            FROM people
            WHERE is_active = 1
            ORDER BY lower(last_name), lower(first_name), id
            """
        ).fetchall()
    return {"items": [_user_from_row(r) for r in rows]}


@auth_router.post("/register")
def register(payload: RegisterIn):
    _validate_pin(payload.pin)
    settings = get_settings()
    now = utcnow_iso()

    with get_db(settings) as conn:
        user_count = int(conn.execute("SELECT count(*) AS n FROM people").fetchone()["n"])
        is_first_user = user_count == 0

        level = payload.permission_level
        if not level:
            level = "admin" if is_first_user else "contributor"
        _validate_permission_level(level)

        username = f"user_{secrets.token_hex(8)}"
        pin_hash = hash_pin(payload.pin)

        try:
            cur = conn.execute(
                """
                INSERT INTO people (
                    username,
                    display_name,
                    role,
                    is_active,
                    first_name,
                    last_name,
                    permission_level,
                    pin_hash,
                    pin_updated_at
                )
                VALUES (?,?,?,?,?,?,?,?,?)
                """,
                (
                    username,
                    f"{payload.first_name} {payload.last_name}",
                    "user",
                    1,
                    payload.first_name,
                    payload.last_name,
                    level,
                    pin_hash,
                    now,
                ),
            )
        except sqlite3.IntegrityError as e:
            raise HTTPException(status_code=409, detail=str(e))

        person_id = int(cur.lastrowid)
        row = conn.execute(
            "SELECT id, first_name, last_name, permission_level FROM people WHERE id = ?",
            (person_id,),
        ).fetchone()
        if row is None:
            raise HTTPException(status_code=500, detail="User creation failed")

        sess = new_session(settings.session_ttl_hours)
        conn.execute(
            "INSERT INTO auth_sessions (token_hash, person_id, expires_at) VALUES (?,?,?)",
            (sess.token_hash, person_id, sess.expires_at),
        )

    resp = JSONResponse({"user": _user_from_row(row).model_dump()})
    _set_session_cookie(resp, sess.token, settings.session_ttl_hours)
    return resp


@auth_router.post("/login")
def login(payload: LoginIn):
    _validate_pin(payload.pin)
    settings = get_settings()
    now = utcnow_iso()

    with get_db(settings) as conn:
        row = conn.execute(
            """
            SELECT id, first_name, last_name, permission_level, pin_hash
            FROM people
            WHERE id = ? AND is_active = 1
            """,
            (payload.person_id,),
        ).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="User not found")

        if not verify_pin(payload.pin, str(row["pin_hash"])):
            raise HTTPException(status_code=401, detail="Invalid PIN")

        conn.execute("UPDATE people SET last_login_at = ? WHERE id = ?", (now, int(row["id"])))

        sess = new_session(settings.session_ttl_hours)
        conn.execute(
            "INSERT INTO auth_sessions (token_hash, person_id, expires_at) VALUES (?,?,?)",
            (sess.token_hash, int(row["id"]), sess.expires_at),
        )

    resp = JSONResponse({"user": _user_from_row(row).model_dump()})
    _set_session_cookie(resp, sess.token, settings.session_ttl_hours)
    return resp


@auth_router.post("/logout")
def logout(request: Request):
    settings = get_settings()
    now = utcnow_iso()

    token = request.cookies.get(COOKIE_NAME)
    if token:
        token_hash = hash_session_token(token)
        with get_db(settings) as conn:
            conn.execute(
                "UPDATE auth_sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL",
                (now, token_hash),
            )

    resp = JSONResponse({"ok": True})
    resp.delete_cookie(key=COOKIE_NAME, path="/")
    return resp


@auth_router.get("/me")
def me(request: Request):
    user = getattr(request.state, "user", None)
    if not user:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return {"user": user}


@auth_router.post("/set-pin")
def set_pin(request: Request, payload: SetPinIn):
    """Set or reset a user's PIN. Omit person_id to change your own PIN; admins and managers can set PIN for others (managers only for direct reports)."""
    user = getattr(request.state, "user", None)
    if not user:
        raise HTTPException(status_code=401, detail="Not authenticated")

    _validate_pin(payload.pin)
    target_id = payload.person_id if payload.person_id is not None else user["id"]

    settings = get_settings()
    with get_db(settings) as conn:
        if target_id != user["id"]:
            allowed = get_allowed_owner_ids(conn, user["id"], user.get("permission_level") or "contributor")
            if target_id not in allowed:
                raise HTTPException(status_code=403, detail="Not allowed to set PIN for this user")

        row = conn.execute(
            "SELECT id FROM people WHERE id = ? AND is_active = 1",
            (target_id,),
        ).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="User not found")

        now = utcnow_iso()
        pin_hash = hash_pin(payload.pin)
        conn.execute(
            "UPDATE people SET pin_hash = ?, pin_updated_at = ? WHERE id = ?",
            (pin_hash, now, target_id),
        )

    return {"ok": True, "message": "PIN updated"}


@auth_router.post("/reset-pin")
def reset_pin(payload: ResetPinIn):
    """Reset a user's PIN from the login page (no auth required). Use when someone forgot their PIN. Only use on a trusted network."""
    _validate_pin(payload.pin)
    settings = get_settings()
    with get_db(settings) as conn:
        row = conn.execute(
            "SELECT id FROM people WHERE id = ? AND is_active = 1",
            (payload.person_id,),
        ).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="User not found")
        now = utcnow_iso()
        pin_hash = hash_pin(payload.pin)
        conn.execute(
            "UPDATE people SET pin_hash = ?, pin_updated_at = ? WHERE id = ?",
            (pin_hash, now, payload.person_id),
        )
    return {"ok": True, "message": "PIN updated. You can sign in now."}
