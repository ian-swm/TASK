from __future__ import annotations

import sqlite3
from collections.abc import Mapping

from fastapi import HTTPException

from .registry import TableConfig
from .safe_sql import quote_ident
from .sqlite_meta import get_table_columns


def _coerce_value(col_type: str, value: str) -> object:
    t = (col_type or "").upper()
    if "INT" in t:
        return int(value)
    return value


def list_rows(
    conn: sqlite3.Connection,
    table: str,
    cfg: TableConfig,
    query_params: Mapping[str, str],
    *,
    extra_where: tuple[str, list[object]] | None = None,
) -> dict:
    columns = get_table_columns(conn, table)
    col_by_name = {c["name"]: c for c in columns}

    limit = int(query_params.get("limit", "50"))
    offset = int(query_params.get("offset", "0"))
    limit = max(1, min(500, limit))
    offset = max(0, offset)

    q = query_params.get("q", "").strip()
    sort = query_params.get("sort", cfg.default_sort).strip() or cfg.default_sort

    sort_dir = "ASC"
    sort_col = "id"
    if sort.startswith("-"):
        sort_dir = "DESC"
        sort_col = sort[1:]
    elif sort.startswith("+"):
        sort_col = sort[1:]
    else:
        sort_col = sort

    if sort_col not in col_by_name:
        sort_col = "id"

    where_parts: list[str] = []
    params: list[object] = []

    reserved = {"limit", "offset", "sort", "q"}
    for k, v in query_params.items():
        if k in reserved or v is None:
            continue
        if k not in col_by_name:
            continue
        if v == "":
            continue
        where_parts.append(f"{quote_ident(k)} = ?")
        params.append(_coerce_value(col_by_name[k]["type"], v))

    from_sql = quote_ident(table)

    if q:
        search_cols = cfg.search_columns or tuple(
            c["name"]
            for c in columns
            if "TEXT" in (c["type"] or "").upper() and c["name"] not in {"created_at"}
        )
        like = f"%{q.lower()}%"
        or_parts = [f"lower({quote_ident(c)}) LIKE ?" for c in search_cols if c in col_by_name]
        if or_parts:
            where_parts.append("(" + " OR ".join(or_parts) + ")")
            params.extend([like] * len(or_parts))

    if extra_where:
        extra_sql, extra_params = extra_where
        where_parts.append(f"({extra_sql})")
        params.extend(extra_params)

    where_sql = ""
    if where_parts:
        where_sql = " WHERE " + " AND ".join(where_parts)

    q_sort_col = quote_ident(sort_col)

    total = conn.execute(f"SELECT count(*) AS n FROM {from_sql}{where_sql}", params).fetchone()["n"]
    items = conn.execute(
        f"SELECT * FROM {from_sql}{where_sql} ORDER BY {q_sort_col} {sort_dir} LIMIT ? OFFSET ?",
        [*params, limit, offset],
    ).fetchall()

    return {
        "items": [dict(r) for r in items],
        "total": total,
        "limit": limit,
        "offset": offset,
        "sort": f"{'-' if sort_dir == 'DESC' else ''}{sort_col}",
        "q": q,
    }


def get_row(conn: sqlite3.Connection, table: str, row_id: int) -> dict | None:
    q_table = quote_ident(table)
    row = conn.execute(f"SELECT * FROM {q_table} WHERE id = ?", (row_id,)).fetchone()
    return dict(row) if row else None


def create_row(conn: sqlite3.Connection, table: str, cfg: TableConfig, payload: dict) -> dict:
    columns = get_table_columns(conn, table)
    col_by_name = {c["name"]: c for c in columns}
    editable = cfg.editable_columns(columns)

    data = {k: v for k, v in payload.items() if k in editable}

    # Apply configured defaults (especially for required fields with defaults like is_active/status).
    for k, v in cfg.create_defaults.items():
        if k in editable and (k not in data or data.get(k) is None):
            data[k] = v

    null_not_allowed: list[str] = []
    for k, v in data.items():
        c = col_by_name.get(k)
        if c and c["notnull"] and v is None:
            null_not_allowed.append(k)
    if null_not_allowed:
        raise HTTPException(status_code=400, detail={"null_not_allowed": null_not_allowed})

    missing: list[str] = []
    required = set(cfg.required_columns) | {
        c["name"] for c in columns if c["notnull"] and c["default"] is None and not c["pk"]
    }
    for name in sorted(required):
        if name in editable and (name not in data or data.get(name) is None):
            missing.append(name)
    if missing:
        raise HTTPException(status_code=400, detail={"missing_required": missing})

    if not data:
        raise HTTPException(status_code=400, detail="No writable fields provided")

    cols_sql = ", ".join(quote_ident(k) for k in data.keys())
    vals_sql = ", ".join(["?"] * len(data))
    q_table = quote_ident(table)

    try:
        cur = conn.execute(
            f"INSERT INTO {q_table} ({cols_sql}) VALUES ({vals_sql})",
            list(data.values()),
        )
    except sqlite3.IntegrityError as e:
        err_msg = str(e)
        if "FOREIGN KEY" in err_msg and table == "tasks":
            raise HTTPException(
                status_code=409,
                detail="Invalid list_id or owner_id. Create a To-Do List first (To-Do Lists table), then choose that list and a valid owner.",
            )
        if "FOREIGN KEY" in err_msg and table == "todo_lists":
            raise HTTPException(
                status_code=409,
                detail="Invalid owner_id. Choose a user from the People list.",
            )
        raise HTTPException(status_code=409, detail=err_msg)

    return get_row(conn, table, int(cur.lastrowid)) or {}


def patch_row(conn: sqlite3.Connection, table: str, cfg: TableConfig, row_id: int, payload: dict) -> dict | None:
    columns = get_table_columns(conn, table)
    col_by_name = {c["name"]: c for c in columns}
    editable = cfg.editable_columns(columns)
    data = {k: v for k, v in payload.items() if k in editable}

    # Do Today: always allow do_today_position for tasks (column added in migration 0006)
    if table == "tasks" and "do_today_position" in payload:
        v = payload["do_today_position"]
        try:
            if v is None or (isinstance(v, str) and v.strip() in ("", "null")):
                data["do_today_position"] = None
            elif isinstance(v, (int, float)) or (isinstance(v, str) and v.isdigit()):
                n = int(float(v)) if isinstance(v, str) else int(v)
                data["do_today_position"] = n if 1 <= n <= 5 else None
            else:
                data["do_today_position"] = None
        except (ValueError, TypeError):
            data["do_today_position"] = None

    if not data:
        raise HTTPException(status_code=400, detail="No writable fields provided")

    invalid_nulls: list[str] = []
    for k, v in data.items():
        c = col_by_name.get(k)
        if c and c["notnull"] and v is None:
            invalid_nulls.append(k)
    if invalid_nulls:
        raise HTTPException(status_code=400, detail={"null_not_allowed": invalid_nulls})

    assignments = ", ".join(f"{quote_ident(k)} = ?" for k in data.keys())
    q_table = quote_ident(table)
    values = [*data.values(), row_id]

    try:
        cur = conn.execute(
            f"UPDATE {q_table} SET {assignments} WHERE id = ?",
            values,
        )
    except sqlite3.OperationalError as e:
        if "no such column" in str(e).lower() and "do_today_position" in str(e):
            raise HTTPException(
                status_code=400,
                detail="Column do_today_position missing. Run: python scripts/apply_migrations.py",
            ) from e
        raise HTTPException(status_code=400, detail=str(e)) from e
    except sqlite3.IntegrityError as e:
        raise HTTPException(status_code=409, detail=str(e)) from e

    if cur.rowcount == 0:
        return None
    return get_row(conn, table, row_id)


def delete_row(conn: sqlite3.Connection, table: str, row_id: int) -> bool:
    q_table = quote_ident(table)
    try:
        cur = conn.execute(f"DELETE FROM {q_table} WHERE id = ?", (row_id,))
    except sqlite3.IntegrityError as e:
        raise HTTPException(status_code=409, detail=str(e))
    return cur.rowcount > 0
