from __future__ import annotations

from fastapi import APIRouter, Body, HTTPException, Request

from sqlite3 import Connection

from ..core.settings import get_settings
from ..core.todo_permissions import get_allowed_owner_ids
from ..db.connection import get_db
from ..db.crud import create_row, delete_row, get_row, list_rows, patch_row
from ..db.registry import table_config

tables_router = APIRouter(prefix="/tables", tags=["tables"])

# Tables that are scoped by task/list ownership (owner_id or task ownership)
SCOPED_OWNER_TABLES = ("todo_lists", "tasks")
SCOPED_TASK_RELATION_TABLE = "task_relations"
SCOPED_UPLOADER_TABLES = ("imported_documents",)
# All tables that need scope check on read/patch/delete
SCOPED_TABLES = SCOPED_OWNER_TABLES + (SCOPED_TASK_RELATION_TABLE,) + SCOPED_UPLOADER_TABLES


def _table_has_column(conn: Connection, table: str, column: str) -> bool:
    """Return True if the given table has the specified column."""
    rows = conn.execute(f"PRAGMA table_info({table})").fetchall()
    for r in rows:
        if str(r["name"]) == column:
            return True
    return False


def _get_scope_for_table(conn, table: str, user: dict) -> tuple[str, list] | None:
    """Return (extra_where_sql, params) for list_rows, or None if no scope."""
    if not user:
        return None
    uid = user.get("id")
    perm = user.get("permission_level") or "contributor"
    allowed = get_allowed_owner_ids(conn, uid, perm)
    if not allowed:
        return None
    placeholders = ",".join(["?"] * len(allowed))
    if table in SCOPED_OWNER_TABLES:
        # To-do lists and tasks are normally scoped by owner_id, but personal lists
        # should only be visible to their owner (even to managers/admins).
        if table == "todo_lists":
            if _table_has_column(conn, "todo_lists", "is_personal"):
                # Only include personal lists where owner_id = current user; otherwise
                # apply the normal owner_id scoping.
                return (
                    f"owner_id IN ({placeholders}) AND (coalesce(is_personal, 0) = 0 OR owner_id = ?)",
                    allowed + [uid],
                )
            # Legacy DB without is_personal column – fall back to original owner_id scoping.
            return (f"owner_id IN ({placeholders})", allowed)
        if table == "tasks":
            # Tasks are scoped by owner_id, but we must also hide tasks that belong
            # to someone else's personal list (task-level or list-level).
            base_sql = f"owner_id IN ({placeholders})"
            params: list[object] = list(allowed)

            # Task-level personal flag: only owner can see tasks where is_personal = 1.
            if _table_has_column(conn, "tasks", "is_personal"):
                base_sql += " AND (coalesce(is_personal, 0) = 0 OR owner_id = ?)"
                params.append(uid)

            if _table_has_column(conn, "todo_lists", "is_personal"):
                sub = (
                    "SELECT id FROM todo_lists "
                    f"WHERE owner_id IN ({placeholders}) "
                    "AND (coalesce(is_personal, 0) = 0 OR owner_id = ?)"
                )
                base_sql += f" AND list_id IN ({sub})"
                params.extend(allowed)
                params.append(uid)

            # Legacy DB without is_personal – just scope by owner_id as before.
            return (base_sql, params)
        return (f"owner_id IN ({placeholders})", allowed)
    if table == SCOPED_TASK_RELATION_TABLE:
        # Only show relations where both tasks are visible to user (tasks.owner_id in allowed)
        sub = f"SELECT id FROM tasks WHERE owner_id IN ({placeholders})"
        return (
            f"task_id IN ({sub}) AND related_task_id IN ({sub})",
            allowed + allowed,
        )
    if table in SCOPED_UPLOADER_TABLES:
        return (f"uploaded_by_id IN ({placeholders})", allowed)
    return None


def _row_in_scope(conn, user: dict, row: dict, table: str) -> bool:
    """True if this row is in scope for the user (by owner_id, uploaded_by_id, or task ownership)."""
    if table == "todo_lists":
        owner_id = row.get("owner_id")
        is_personal = 0
        if _table_has_column(conn, "todo_lists", "is_personal"):
            is_personal = int(row.get("is_personal") or 0)
        if owner_id is None:
            return False
        # Personal lists are only visible to their owner.
        if is_personal and int(owner_id) != int(user["id"]):
            return False
        allowed = get_allowed_owner_ids(conn, user["id"], user.get("permission_level") or "contributor")
        return int(owner_id) in allowed

    if table == "tasks":
        owner_id = row.get("owner_id")
        if owner_id is None:
            return False
        allowed = get_allowed_owner_ids(conn, user["id"], user.get("permission_level") or "contributor")
        if int(owner_id) not in allowed:
            return False
        # Task-level personal flag: only owner can see personal tasks (if column exists).
        if _table_has_column(conn, "tasks", "is_personal"):
            try:
                is_personal_task = int(row.get("is_personal") or 0)
            except (TypeError, ValueError):
                is_personal_task = 0
            if is_personal_task and int(owner_id) != int(user["id"]):
                return False
        # Hide tasks that belong to someone else's personal list (if supported by schema).
        list_id = row.get("list_id")
        if list_id is None:
            return True
        if _table_has_column(conn, "todo_lists", "is_personal"):
            tl = conn.execute(
                "SELECT owner_id, coalesce(is_personal, 0) AS is_personal FROM todo_lists WHERE id = ?",
                (list_id,),
            ).fetchone()
            if tl is None:
                return True
            if int(tl["is_personal"] or 0) and int(tl["owner_id"]) != int(user["id"]):
                return False
        return True

    if table == SCOPED_TASK_RELATION_TABLE:
        # Both tasks must be visible to user
        allowed = get_allowed_owner_ids(conn, user["id"], user.get("permission_level") or "contributor")
        if not allowed:
            return False
        placeholders = ",".join(["?"] * len(allowed))
        sub = f"SELECT id FROM tasks WHERE owner_id IN ({placeholders})"
        t1 = conn.execute(sub, allowed).fetchall()
        allowed_task_ids = {int(r["id"]) for r in t1}
        return (
            int(row.get("task_id") or 0) in allowed_task_ids
            and int(row.get("related_task_id") or 0) in allowed_task_ids
        )
    owner_id = row.get("owner_id") or row.get("uploaded_by_id")
    if owner_id is None:
        return True
    allowed = get_allowed_owner_ids(conn, user["id"], user.get("permission_level") or "contributor")
    return int(owner_id) in allowed


@tables_router.get("/{table}")
def list_table(table: str, request: Request):
    cfg = table_config(table)
    if cfg is None:
        raise HTTPException(status_code=404, detail="Unknown table")

    settings = get_settings()
    user = getattr(request.state, "user", None)
    with get_db(settings) as conn:
        extra = _get_scope_for_table(conn, table, user) if user else None
        return list_rows(conn, table, cfg, request.query_params, extra_where=extra)


@tables_router.post("/{table}")
def create_table_row(table: str, request: Request, payload: dict = Body(...)):
    cfg = table_config(table)
    if cfg is None:
        raise HTTPException(status_code=404, detail="Unknown table")
    if cfg.read_only:
        raise HTTPException(status_code=405, detail="Table is read-only")

    user = getattr(request.state, "user", None)
    settings = get_settings()
    with get_db(settings) as conn:
        if user and table in SCOPED_OWNER_TABLES:
            allowed = get_allowed_owner_ids(conn, user["id"], user.get("permission_level") or "contributor")
            owner_id = payload.get("owner_id")
            if owner_id is not None and int(owner_id) not in allowed:
                raise HTTPException(status_code=403, detail="Cannot assign to that owner")
            if owner_id is None and allowed:
                payload = {**payload, "owner_id": user["id"]}
        if user and table in SCOPED_UPLOADER_TABLES:
            # Ensure uploaded_by_id is self or a direct report
            allowed = get_allowed_owner_ids(conn, user["id"], user.get("permission_level") or "contributor")
            uploader = payload.get("uploaded_by_id")
            if uploader is not None and int(uploader) not in allowed:
                raise HTTPException(status_code=403, detail="Invalid uploaded_by_id")
            if uploader is None and allowed:
                payload = {**payload, "uploaded_by_id": user["id"]}
        return create_row(conn, table, cfg, payload)


@tables_router.get("/{table}/{row_id}")
def read_table_row(table: str, request: Request, row_id: int):
    cfg = table_config(table)
    if cfg is None:
        raise HTTPException(status_code=404, detail="Unknown table")

    user = getattr(request.state, "user", None)
    settings = get_settings()
    with get_db(settings) as conn:
        row = get_row(conn, table, row_id)
        if row is None:
            raise HTTPException(status_code=404, detail="Not found")
        if user and table in SCOPED_TABLES:
            if not _row_in_scope(conn, user, row, table):
                raise HTTPException(status_code=404, detail="Not found")
        return {"item": row}


@tables_router.patch("/{table}/{row_id}")
def patch_table_row(table: str, request: Request, row_id: int, payload: dict = Body(...)):
    cfg = table_config(table)
    if cfg is None:
        raise HTTPException(status_code=404, detail="Unknown table")
    if cfg.read_only:
        raise HTTPException(status_code=405, detail="Table is read-only")

    user = getattr(request.state, "user", None)
    settings = get_settings()
    with get_db(settings) as conn:
        existing = get_row(conn, table, row_id)
        if existing is None:
            raise HTTPException(status_code=404, detail="Not found")
        if user and table in SCOPED_TABLES:
            if not _row_in_scope(conn, user, existing, table):
                raise HTTPException(status_code=404, detail="Not found")
            if table in SCOPED_OWNER_TABLES:
                owner_id = payload.get("owner_id")
                if owner_id is not None:
                    allowed = get_allowed_owner_ids(conn, user["id"], user.get("permission_level") or "contributor")
                    if int(owner_id) not in allowed:
                        raise HTTPException(status_code=403, detail="Cannot assign to that owner")
        row = patch_row(conn, table, cfg, row_id, payload)
        if row is None:
            raise HTTPException(status_code=404, detail="Not found")
        return {"item": row}


@tables_router.delete("/{table}/{row_id}")
def delete_table_row(table: str, request: Request, row_id: int):
    cfg = table_config(table)
    if cfg is None:
        raise HTTPException(status_code=404, detail="Unknown table")
    if cfg.read_only:
        raise HTTPException(status_code=405, detail="Table is read-only")

    user = getattr(request.state, "user", None)
    settings = get_settings()
    with get_db(settings) as conn:
        if user and table in SCOPED_TABLES:
            row = get_row(conn, table, row_id)
            if row is None:
                raise HTTPException(status_code=404, detail="Not found")
            if not _row_in_scope(conn, user, row, table):
                raise HTTPException(status_code=404, detail="Not found")
        deleted = delete_row(conn, table, row_id)
        if not deleted:
            raise HTTPException(status_code=404, detail="Not found")
        return {"deleted": True}
