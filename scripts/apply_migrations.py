from __future__ import annotations

import argparse
import configparser
import hashlib
import sqlite3
import sys
from datetime import datetime, timezone
from pathlib import Path


def _iso_utc_now() -> str:
    # ISO-8601-ish with Z to match other tables.
    return (
        datetime.now(timezone.utc)
        .isoformat(timespec="milliseconds")
        .replace("+00:00", "Z")
    )


def _sha256_bytes(data: bytes) -> str:
    h = hashlib.sha256()
    h.update(data)
    return h.hexdigest()


def _read_ini(path: Path) -> configparser.ConfigParser:
    p = configparser.ConfigParser()
    read_ok = p.read(path, encoding="utf-8")
    if not read_ok:
        raise FileNotFoundError(f"Could not read config file: {path}")
    return p


def _default_repo_root() -> Path:
    # scripts/ -> repo root
    return Path(__file__).resolve().parents[1]


def _get_db_path(cfg: configparser.ConfigParser) -> Path:
    return Path(cfg.get("database", "path"))


def _get_artifacts_root(cfg: configparser.ConfigParser) -> Path:
    if cfg.has_section("artifacts") and cfg.has_option("artifacts", "root"):
        return Path(cfg.get("artifacts", "root"))
    # Fallback for older configs.
    return Path(r"C:\swm_data\KENOBI\artifacts")


def _init_migrations_table(conn: sqlite3.Connection) -> None:
    conn.execute(
        """
CREATE TABLE IF NOT EXISTS schema_migrations (
  id INTEGER PRIMARY KEY,
  filename TEXT NOT NULL UNIQUE,
  sha256 TEXT NOT NULL,
  applied_at TEXT NOT NULL
);
""".strip()
    )


def _applied_migrations(conn: sqlite3.Connection) -> dict[str, str]:
    rows = conn.execute("SELECT filename, sha256 FROM schema_migrations ORDER BY filename").fetchall()
    return {r[0]: r[1] for r in rows}


def _list_migration_files(migrations_dir: Path) -> list[Path]:
    files = sorted(p for p in migrations_dir.glob("*.sql") if p.is_file())
    return files


def main(argv: list[str]) -> int:
    repo_root = _default_repo_root()

    ap = argparse.ArgumentParser(description="Apply db/migrations/*.sql to the configured SQLite DB.")
    ap.add_argument(
        "--config",
        type=Path,
        default=repo_root / "backend" / "config.ini",
        help="Path to backend config.ini (default: backend/config.ini)",
    )
    ap.add_argument(
        "--migrations-dir",
        type=Path,
        default=repo_root / "db" / "migrations",
        help="Directory containing .sql migrations (default: db/migrations)",
    )
    ap.add_argument(
        "--db",
        type=Path,
        default=None,
        help="Override SQLite DB path (otherwise read from config.ini)",
    )
    ap.add_argument(
        "--dry-run",
        action="store_true",
        help="Print what would be applied without modifying the DB.",
    )
    ap.add_argument(
        "--ensure-dirs",
        action="store_true",
        help="Create the DB parent directory and artifacts root directory if missing.",
    )
    ap.add_argument(
        "--verbose",
        action="store_true",
        help="Print per-migration details.",
    )

    args = ap.parse_args(argv)

    cfg = _read_ini(args.config)
    db_path = args.db if args.db is not None else _get_db_path(cfg)
    artifacts_root = _get_artifacts_root(cfg)

    migrations_dir = args.migrations_dir
    if not migrations_dir.exists():
        print(f"ERROR: migrations dir not found: {migrations_dir}", file=sys.stderr)
        return 2

    migration_files = _list_migration_files(migrations_dir)
    if not migration_files:
        print(f"No migrations found in {migrations_dir}")
        return 0

    if args.ensure_dirs:
        db_path.parent.mkdir(parents=True, exist_ok=True)
        artifacts_root.mkdir(parents=True, exist_ok=True)

    if args.dry_run:
        print(f"DB: {db_path}")
        print(f"Migrations: {migrations_dir}")
        print("Would apply:")
        for p in migration_files:
            data = p.read_bytes()
            print(f"- {p.name}  sha256={_sha256_bytes(data)}  bytes={len(data)}")
        return 0

    conn = sqlite3.connect(str(db_path), timeout=30, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA busy_timeout = 30000;")
    try:
        _init_migrations_table(conn)
        applied = _applied_migrations(conn)

        applied_count = 0
        skipped_count = 0

        for p in migration_files:
            sql_bytes = p.read_bytes()
            sha = _sha256_bytes(sql_bytes)
            already = applied.get(p.name)

            if already is not None:
                if already != sha:
                    print(
                        f"ERROR: migration already applied but checksum differs: {p.name}\n"
                        f"  db_sha256={already}\n"
                        f"  file_sha256={sha}\n"
                        "If this is a dev DB you can delete the DB and re-run, or create a new migration to evolve it.",
                        file=sys.stderr,
                    )
                    return 3
                skipped_count += 1
                if args.verbose:
                    print(f"skip {p.name}")
                continue

            if args.verbose:
                print(f"apply {p.name}")

            conn.executescript(sql_bytes.decode("utf-8"))
            conn.execute(
                "INSERT INTO schema_migrations (filename, sha256, applied_at) VALUES (?,?,?)",
                (p.name, sha, _iso_utc_now()),
            )
            conn.commit()
            applied_count += 1

        print(f"DB: {db_path}")
        print(f"Applied: {applied_count}, Skipped: {skipped_count}")
        if args.ensure_dirs:
            print(f"Artifacts dir ensured: {artifacts_root}")
        else:
            print(f"Artifacts root (from config): {artifacts_root}")
        return 0
    finally:
        conn.close()


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))

