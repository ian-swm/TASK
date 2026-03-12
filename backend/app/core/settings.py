from __future__ import annotations

import configparser
import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

_DOTENV_LOADED_PATHS: set[Path] = set()


@dataclass(frozen=True)
class Settings:
    project_codename: str
    database_path: str
    api_host: str
    api_port: int
    session_ttl_hours: int
    artifacts_root: Path


def _load_dotenv(path: Path) -> None:
    resolved = path.resolve()
    if resolved in _DOTENV_LOADED_PATHS:
        return
    _DOTENV_LOADED_PATHS.add(resolved)

    # Keep existing process env as highest priority.
    load_dotenv(dotenv_path=resolved, override=False)


def _env_text(name: str) -> str | None:
    value = os.getenv(name)
    if value is None:
        return None
    value = value.strip()
    if value == "":
        return None
    return value


def _env_int(name: str, fallback: int) -> int:
    value = _env_text(name)
    if value is None:
        return fallback
    try:
        return int(value)
    except ValueError as exc:
        raise ValueError(f"{name} must be an integer. Got: {value!r}") from exc


def get_settings(config_path: str | Path | None = None) -> Settings:
    if config_path is None:
        config_path = Path(__file__).resolve().parents[2] / "config.ini"
    else:
        config_path = Path(config_path)

    _load_dotenv(config_path.with_name(".env"))

    parser = configparser.ConfigParser()
    read_ok = parser.read(config_path, encoding="utf-8")
    if not read_ok:
        raise FileNotFoundError(f"Could not read config file: {config_path}")

    project_codename = (
        _env_text("KENOBI_PROJECT_CODENAME")
        or parser.get("project", "codename", fallback="Kenobi")
        or "Kenobi"
    ).strip()

    # Allow env override so dev/test can run without editing config.ini.
    database_path = _env_text("KENOBI_DATABASE_PATH") or parser.get("database", "path")
    api_host = _env_text("KENOBI_API_HOST") or parser.get("api", "host", fallback="127.0.0.1")
    api_port = _env_int("KENOBI_API_PORT", parser.getint("api", "port", fallback=50004))
    session_ttl_hours = _env_int(
        "KENOBI_SESSION_TTL_HOURS",
        parser.getint("auth", "session_ttl_hours", fallback=24 * 14),
    )

    if parser.has_section("artifacts") and parser.has_option("artifacts", "root"):
        artifacts_root = Path(parser.get("artifacts", "root"))
    else:
        artifacts_root = Path(r"C:\swm_data\KENOBI\artifacts")

    return Settings(
        project_codename=project_codename,
        database_path=database_path,
        api_host=api_host,
        api_port=api_port,
        session_ttl_hours=session_ttl_hours,
        artifacts_root=artifacts_root,
    )

