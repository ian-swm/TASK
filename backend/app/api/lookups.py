from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query

from ..core.settings import get_settings
from ..db.connection import get_db
from ..db.registry import table_config
from ..db.safe_sql import quote_ident

lookups_router = APIRouter(prefix="/lookups", tags=["lookups"])


@lookups_router.get("/{table}")
def lookup_table(
    table: str,
    q: str | None = None,
    id: int | None = None,
    limit: int = Query(25, ge=1, le=200),
):
    cfg = table_config(table)
    if cfg is None or cfg.lookup is None:
        raise HTTPException(status_code=404, detail="Lookup not supported")

    settings = get_settings()
    with get_db(settings) as conn:
        q_table = quote_ident(table)
        q_id = quote_ident(cfg.lookup.id_column)
        label_sql = cfg.lookup.label_sql

        if id is not None:
            row = conn.execute(
                f"SELECT {q_id} AS id, {label_sql} AS label FROM {q_table} WHERE {q_id} = ?",
                (id,),
            ).fetchone()
            if row is None:
                raise HTTPException(status_code=404, detail="Not found")
            return {"items": [{"id": row["id"], "label": row["label"]}]}

        sql = f"SELECT {q_id} AS id, {label_sql} AS label FROM {q_table}"
        params: list[object] = []
        if q:
            sql += f" WHERE lower({label_sql}) LIKE ?"
            params.append(f"%{q.lower()}%")
        sql += " ORDER BY label LIMIT ?"
        params.append(limit)

        rows = conn.execute(sql, params).fetchall()

    return {"items": [{"id": r["id"], "label": r["label"]} for r in rows]}

