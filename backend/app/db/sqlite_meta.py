from __future__ import annotations

import sqlite3

from .safe_sql import quote_ident


def get_table_columns(conn: sqlite3.Connection, table: str) -> list[dict]:
    q_table = quote_ident(table)
    rows = conn.execute(f"PRAGMA table_info({q_table});").fetchall()
    cols: list[dict] = []
    for r in rows:
        cols.append(
            {
                "cid": r["cid"],
                "name": r["name"],
                "type": (r["type"] or "").upper(),
                "notnull": bool(r["notnull"]),
                "default": r["dflt_value"],
                "pk": bool(r["pk"]),
            }
        )
    return cols


def get_table_foreign_keys(conn: sqlite3.Connection, table: str) -> list[dict]:
    q_table = quote_ident(table)
    rows = conn.execute(f"PRAGMA foreign_key_list({q_table});").fetchall()
    fks: list[dict] = []
    for r in rows:
        fks.append(
            {
                "id": r["id"],
                "seq": r["seq"],
                "table": r["table"],
                "from": r["from"],
                "to": r["to"],
                "on_update": r["on_update"],
                "on_delete": r["on_delete"],
            }
        )
    return fks

