"""API for importing documents (meeting minutes), extracting and accepting tasks."""
from __future__ import annotations

import json
import sqlite3
import uuid
from pathlib import Path

from fastapi import APIRouter, Body, File, HTTPException, Request, UploadFile

from ..core.document_extract import extract_text, parse_action_items
from ..core.settings import get_settings
from ..db.connection import get_db

documents_router = APIRouter(prefix="/documents", tags=["documents"])

ALLOWED_EXTENSIONS = {".pdf", ".docx"}
MAX_FILE_MB = 20


def _get_upload_dir() -> Path:
    settings = get_settings()
    root = settings.artifacts_root
    upload_dir = root / "documents"
    upload_dir.mkdir(parents=True, exist_ok=True)
    return upload_dir


def _user_id(request: Request) -> int:
    user = getattr(request.state, "user", None)
    if not user:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return int(user["id"])


@documents_router.post("/upload")
def upload_document(request: Request, file: UploadFile = File(...)):
    """Upload a meeting minutes file (PDF or Word .docx). Stores file and creates imported_documents row."""
    user_id = _user_id(request)
    filename = (file.filename or "document").strip()
    if not filename:
        raise HTTPException(status_code=400, detail="Missing filename")
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Only .pdf and .docx are allowed. Got: {ext}",
        )
    content = file.file.read()
    if len(content) > MAX_FILE_MB * 1024 * 1024:
        raise HTTPException(status_code=400, detail=f"File too large (max {MAX_FILE_MB}MB)")
    file.file.seek(0)

    upload_dir = _get_upload_dir()
    safe_name = f"{uuid.uuid4().hex}_{filename}"
    stored_path = upload_dir / safe_name
    stored_path.write_bytes(content)

    mime_type = file.content_type or ("application/pdf" if ext == ".pdf" else "application/vnd.openxmlformats-officedocument.wordprocessingml.document")
    settings = get_settings()
    with get_db(settings) as conn:
        cur = conn.execute(
            """
            INSERT INTO imported_documents (uploaded_by_id, original_filename, stored_path, mime_type, status)
            VALUES (?, ?, ?, ?, 'pending')
            """,
            (user_id, filename, str(stored_path), mime_type),
        )
        doc_id = cur.lastrowid
        conn.commit()
        row = conn.execute(
            "SELECT id, uploaded_by_id, original_filename, stored_path, mime_type, status, created_at FROM imported_documents WHERE id = ?",
            (doc_id,),
        ).fetchone()
    return {"item": dict(row)}


@documents_router.get("")
def list_documents(request: Request):
    """List imported documents for the current user (by uploaded_by_id)."""
    user_id = _user_id(request)
    settings = get_settings()
    with get_db(settings) as conn:
        conn.row_factory = sqlite3.Row
        rows = conn.execute(
            """
            SELECT id, uploaded_by_id, original_filename, stored_path, mime_type, status, created_at, processed_at
            FROM imported_documents
            WHERE uploaded_by_id = ?
            ORDER BY created_at DESC
            LIMIT 200
            """,
            (user_id,),
        ).fetchall()
    return {"items": [dict(r) for r in rows]}


@documents_router.get("/{doc_id}")
def get_document(request: Request, doc_id: int):
    """Get one imported document by id (must be owner)."""
    user_id = _user_id(request)
    settings = get_settings()
    with get_db(settings) as conn:
        conn.row_factory = sqlite3.Row
        row = conn.execute(
            "SELECT id, uploaded_by_id, original_filename, stored_path, mime_type, status, created_at, processed_at, error_message FROM imported_documents WHERE id = ?",
            (doc_id,),
        ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Document not found")
    if int(row["uploaded_by_id"]) != user_id:
        raise HTTPException(status_code=404, detail="Document not found")
    return {"item": dict(row)}


@documents_router.post("/{doc_id}/extract")
def extract_tasks(request: Request, doc_id: int):
    """Extract action items from the document and return proposed tasks for review."""
    user_id = _user_id(request)
    settings = get_settings()
    with get_db(settings) as conn:
        conn.row_factory = sqlite3.Row
        row = conn.execute(
            "SELECT id, uploaded_by_id, original_filename, stored_path, mime_type FROM imported_documents WHERE id = ?",
            (doc_id,),
        ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Document not found")
    if int(row["uploaded_by_id"]) != user_id:
        raise HTTPException(status_code=404, detail="Document not found")
    path = Path(row["stored_path"])
    if not path.is_file():
        raise HTTPException(status_code=404, detail="File no longer on disk")
    try:
        text = extract_text(path, row["mime_type"])
    except Exception as e:
        with get_db(settings) as conn:
            conn.execute(
                "UPDATE imported_documents SET status = 'failed', error_message = ? WHERE id = ?",
                (str(e), doc_id),
            )
            conn.commit()
        raise HTTPException(status_code=400, detail=str(e)) from e
    action_descriptions = parse_action_items(text)
    proposed = [
        {"description": d, "priority": None, "status": "not_started", "due_date": None}
        for d in action_descriptions
    ]
    with get_db(settings) as conn:
        conn.execute(
            "UPDATE imported_documents SET extracted_tasks_json = ?, status = 'processing' WHERE id = ?",
            (json.dumps(proposed), doc_id),
        )
        conn.commit()
    return {"document_id": doc_id, "proposed_tasks": proposed}


@documents_router.post("/{doc_id}/accept-tasks")
def accept_tasks(request: Request, doc_id: int, body: dict = Body(...)):
    """Accept (possibly edited) proposed tasks: create a new to-do list and tasks, link to document."""
    user_id = _user_id(request)
    tasks = body.get("tasks")
    list_name = body.get("list_name") or ""
    if not isinstance(tasks, list):
        raise HTTPException(status_code=400, detail="Body must include 'tasks' array")
    settings = get_settings()
    with get_db(settings) as conn:
        conn.row_factory = sqlite3.Row
        row = conn.execute(
            "SELECT id, uploaded_by_id, original_filename FROM imported_documents WHERE id = ?",
            (doc_id,),
        ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Document not found")
    if int(row["uploaded_by_id"]) != user_id:
        raise HTTPException(status_code=404, detail="Document not found")
    if not list_name.strip():
        list_name = f"From: {row['original_filename']}"
    with get_db(settings) as conn:
        conn.execute(
            "INSERT INTO todo_lists (name, owner_id, source, source_document_id) VALUES (?, ?, 'document_import', ?)",
            (list_name.strip(), user_id, doc_id),
        )
        list_id = conn.execute("SELECT last_insert_rowid()").fetchone()[0]
        for i, t in enumerate(tasks):
            if not isinstance(t, dict):
                continue
            desc = (t.get("description") or "").strip()
            if not desc:
                continue
            priority = t.get("priority")
            status = t.get("status") or "not_started"
            due_date = t.get("due_date")
            conn.execute(
                """
                INSERT INTO tasks (list_id, owner_id, description, priority, status, due_date, sort_order)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (list_id, user_id, desc, priority, status, due_date, i + 1),
            )
        conn.execute(
            "UPDATE imported_documents SET status = 'completed', processed_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'), extracted_tasks_json = ? WHERE id = ?",
            (json.dumps(tasks), doc_id),
        )
        conn.commit()
    return {"list_id": list_id, "tasks_created": len([t for t in tasks if isinstance(t, dict) and (t.get("description") or "").strip()])}
