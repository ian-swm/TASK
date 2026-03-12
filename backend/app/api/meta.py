from __future__ import annotations

from fastapi import APIRouter, HTTPException

from ..core.settings import get_settings
from ..db.connection import get_db
from ..db.registry import list_tables, table_config
from ..db.sqlite_meta import get_table_columns, get_table_foreign_keys

meta_router = APIRouter(prefix="/meta", tags=["meta"])


@meta_router.get("/tables")
def get_tables():
    return {"tables": list_tables()}


@meta_router.get("/tables/{table}")
def get_table_meta(table: str):
    cfg = table_config(table)
    if cfg is None:
        raise HTTPException(status_code=404, detail="Unknown table")

    settings = get_settings()
    with get_db(settings) as conn:
        columns = get_table_columns(conn, table)
        fks = get_table_foreign_keys(conn, table)

    fk_by_from: dict[str, dict[str, str]] = {}
    for fk in fks:
        fk_by_from[fk["from"]] = {"table": fk["table"], "to": fk["to"]}

    for col in columns:
        if col["name"] in fk_by_from:
            col["fk"] = fk_by_from[col["name"]]
        col["editable"] = col["name"] in cfg.editable_columns(columns)
        col["list"] = col["name"] in cfg.list_columns(columns)
        col["required"] = (
            col["name"] in cfg.required_columns
            or (col["notnull"] and col["default"] is None and not col["pk"])
        )

        if col["name"] in cfg.enums:
            col["enum"] = cfg.enums[col["name"]]

    return {
        "name": table,
        "label": cfg.label,
        "group": cfg.group,
        "read_only": cfg.read_only,
        "columns": columns,
        "default_sort": cfg.default_sort,
    }
