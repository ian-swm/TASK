"""Resolve which owner_ids the current user is allowed to see (to-do lists and tasks)."""

from __future__ import annotations


def get_allowed_owner_ids(conn, person_id: int, permission_level: str) -> list[int]:
    """
    Returns list of people.id values whose lists/tasks this user can see.
    - Contributor: only self.
    - Manager or admin: self + direct reports (people where manager_id = person_id).
    """
    pid = int(person_id)
    level = (permission_level or "").strip().lower()
    if level in ("manager", "admin"):
        rows = conn.execute(
            """
            SELECT id FROM people WHERE id = ? OR manager_id = ?
            """,
            (pid, pid),
        ).fetchall()
        return [int(r["id"]) for r in rows]
    return [pid]
