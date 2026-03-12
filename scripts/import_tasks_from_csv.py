from __future__ import annotations

import configparser
import csv
import sqlite3
import sys
from datetime import datetime
from pathlib import Path
from typing import Optional


def _repo_root() -> Path:
  # scripts/ -> repo root (swm_kenobi)
  return Path(__file__).resolve().parents[1]


def _load_db_path(repo_root: Path) -> Path:
  cfg = configparser.ConfigParser()
  ini_path = repo_root / "backend" / "config.ini"
  read_ok = cfg.read(ini_path, encoding="utf-8")
  if not read_ok:
    raise FileNotFoundError(f"Could not read config file: {ini_path}")
  return Path(cfg.get("database", "path"))


def _connect(db_path: Path) -> sqlite3.Connection:
  conn = sqlite3.connect(str(db_path), timeout=30, check_same_thread=False)
  conn.row_factory = sqlite3.Row
  conn.execute("PRAGMA foreign_keys = ON;")
  conn.execute("PRAGMA busy_timeout = 30000;")
  return conn


def _pick_default_owner(conn: sqlite3.Connection) -> int:
  row = conn.execute("SELECT id FROM people ORDER BY id LIMIT 1").fetchone()
  if not row:
    raise RuntimeError("No rows in people table; cannot choose owner_id for imported tasks.")
  return int(row["id"])


def _create_list(conn: sqlite3.Connection, owner_id: int, name: Optional[str] = None) -> int:
  if not name:
    ts = datetime.now().strftime("%Y-%m-%d %H:%M")
    name = f"Imported tasks ({ts})"
  cur = conn.execute(
    "INSERT INTO todo_lists (name, owner_id, source) VALUES (?, ?, 'manual')",
    (name, owner_id),
  )
  return int(cur.lastrowid)


def _map_priority(raw: str) -> Optional[str]:
  if not raw:
    return None
  s = raw.strip().lower()
  if not s:
    return None
  if s in {"low", "l"}:
    return "low"
  if s in {"medium", "med", "m"}:
    return "medium"
  if s in {"high", "hi", "h"}:
    return "high"
  if s in {"urgent", "critical", "u"}:
    return "urgent"
  # Fallback: try to pass through if it matches allowed values
  if s in {"low", "medium", "high", "urgent"}:
    return s
  return None


def _map_status(raw: str) -> str:
  if not raw:
    return "not_started"
  s = raw.strip().lower()
  if not s:
    return "not_started"
  if s in {"not started", "not_started", "todo", "to do", "to-do"}:
    return "not_started"
  if s in {"in progress", "in_progress", "doing", "working"}:
    return "in_progress"
  if s in {"done", "complete", "completed", "finished"}:
    return "done"
  if s in {"cancelled", "canceled"}:
    return "cancelled"
  # Fallback: if it already looks like a valid enum, use it; otherwise default
  if s in {"not_started", "in_progress", "done", "cancelled"}:
    return s
  return "not_started"


def import_tasks(csv_path: Path) -> None:
  repo_root = _repo_root()
  db_path = _load_db_path(repo_root)

  if not csv_path.exists():
    raise FileNotFoundError(f"CSV not found: {csv_path}")

  conn = _connect(db_path)
  try:
    owner_id = _pick_default_owner(conn)
    list_id = _create_list(conn, owner_id)

    inserted = 0
    with csv_path.open("r", encoding="utf-8-sig", newline="") as f:
      reader = csv.reader(f)
      for idx, row in enumerate(reader, start=1):
        # Skip first two rows (headers / notes)
        if idx <= 2:
          continue
        if not row:
          continue

        # Columns: A = description, B = ignore, C = priority, D = status
        description = (row[0] or "").strip() if len(row) >= 1 else ""
        if not description:
          continue

        raw_priority = row[2] if len(row) >= 3 else ""
        raw_status = row[3] if len(row) >= 4 else ""

        priority = _map_priority(raw_priority or "")
        status = _map_status(raw_status or "")

        sort_order = inserted + 1

        conn.execute(
          """
          INSERT INTO tasks (list_id, owner_id, description, priority, status, sort_order)
          VALUES (?, ?, ?, ?, ?, ?)
          """,
          (list_id, owner_id, description, priority, status, sort_order),
        )
        inserted += 1

    conn.commit()
    print(f"Imported {inserted} tasks into todo_list id={list_id} for owner_id={owner_id}")
  finally:
    conn.close()


def main(argv: list[str]) -> int:
  repo_root = _repo_root()
  default_csv = repo_root / "db" / "imports" / "tasks.csv"
  csv_path = default_csv
  if len(argv) >= 2 and argv[0] == "--csv":
    csv_path = Path(argv[1])
  import_tasks(csv_path)
  return 0


if __name__ == "__main__":
  raise SystemExit(main(sys.argv[1:]))

