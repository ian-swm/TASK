from __future__ import annotations

import sqlite3
from contextlib import contextmanager

from fastapi import HTTPException

from ..core.settings import Settings


@contextmanager
def get_db(settings: Settings):
    conn = sqlite3.connect(
        settings.database_path,
        timeout=30,
        check_same_thread=False,
    )
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA busy_timeout = 30000;")
    try:
        yield conn
        conn.commit()
    except sqlite3.OperationalError as e:
        try:
            conn.rollback()
        except Exception:
            pass

        msg = str(e).lower()
        if "database is locked" in msg or "database is busy" in msg:
            raise HTTPException(
                status_code=503,
                detail="SQLite database is locked/busy. Close other apps using the DB and retry.",
            )
        if "readonly" in msg:
            raise HTTPException(
                status_code=500,
                detail="SQLite database is read-only. Check file permissions and database path.",
            )
        raise
    except Exception:
        try:
            conn.rollback()
        except Exception:
            pass
        raise
    finally:
        conn.close()
