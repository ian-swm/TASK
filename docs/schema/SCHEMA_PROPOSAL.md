# Schema Proposal — To-Do List Manager (KENOBI)

This document defines the database tables for the to-do list tool: users with manager/contributor permissions, lists, tasks, and document-based imports.

---

## 1) Summary

We store **users** (with role and reporting structure), **to-do lists** (manual or generated from documents), **tasks** (with status, due dates, owner, progress notes), and **relationships** between tasks (related/duplicate). Document uploads are tracked so we can auto-create lists from meeting notes (LLM) and link tasks back to their source.

**What we can do:**
- Sign in with username + PIN; enforce manager vs contributor visibility.
- Managers see their own tasks and all tasks owned by their direct reports; contributors see only their own.
- Managers can add tasks to a direct report’s list.
- Create lists manually or from uploaded documents (LLM extraction).
- Track task status, due date, duration, priority, owner, and progress notes; link related/duplicate tasks.

---

## 2) Core Concepts (glossary)

- **User (person)** — Someone who signs in with username and PIN. Has a **role** (manager or contributor) and optionally a **manager** (for contributors).
- **Direct report** — A user whose `manager_id` points to you. Managers see and can add to direct reports’ lists.
- **To-do list** — A named container for tasks (e.g. “Q1 goals”, “Meeting follow-ups”). Can be created manually or from an imported document.
- **Task** — A single to-do item: description, due date, duration, priority, status, owner, progress notes. Belongs to one list and one owner.
- **Task relation** — A link between two tasks: duplicate, related, or blocks/blocked-by (for future use).
- **Imported document** — A file (e.g. meeting notes) that was uploaded to auto-generate a to-do list; we store metadata and optional LLM output.

---

## 3) Tables (Excel-style)

### Table: `people` (extend existing)

**Represents:** Users who can sign in (username + PIN). Already exists; we add columns for role and reporting.

**Existing fields:**  
`id`, `username`, `display_name`, `role`, `is_active`, `first_name`, `last_name`, `permission_level`, `pin_hash`, `pin_updated_at`, `last_login_at`, `created_at`

**New/repurposed fields:**
- `manager_id` (integer, nullable) — FK to `people.id`. The manager of this person; NULL for top-level or sole user.
- **Role:** use existing **`permission_level`** with values `'admin'` | `'manager'` | `'contributor'` (Kenobi structure; no extra column).

**Relationships:**
- `people.manager_id` → `people.id` (who is my manager).

**Rules:**
- `username` unique; `manager_id` must reference an existing person and ideally a manager (enforced in app logic).
- Contributors see only their own tasks; managers see own + all tasks owned by users where `manager_id = self`.

---

### Table: `todo_lists`

**Represents:** A named to-do list. Can be manual or created from an imported document.

**Fields:**
- `id` (integer, PK, auto)
- `name` (text, required) — e.g. “Q1 deliverables”, “Meeting 2024-03-05”
- `owner_id` (integer, required) — FK to `people.id`; the user who “owns” this list (whose list it is).
- `source` (text, required) — `'manual'` | `'document_import'`
- `source_document_id` (integer, nullable) — FK to `imported_documents.id` when `source = 'document_import'`
- `created_at` (text, ISO 8601)
- `updated_at` (text, ISO 8601)

**Relationships:**
- `todo_lists.owner_id` → `people.id`
- `todo_lists.source_document_id` → `imported_documents.id`

**Rules:**
- Visibility: owner sees it; their manager sees it (via “see direct reports’ data”).

---

### Table: `tasks`

**Represents:** A single to-do item: description, dates, priority, status, owner, progress notes.

**Fields:**
- `id` (integer, PK, auto)
- `list_id` (integer, required) — FK to `todo_lists.id`
- `owner_id` (integer, required) — FK to `people.id`; who is responsible (task owner).
- `description` (text, required)
- `due_date` (text, nullable) — date or datetime, ISO 8601 or date-only
- `duration_minutes` (integer, nullable) — estimated duration
- `priority` (text, nullable) — e.g. `'low'` | `'medium'` | `'high'` | `'urgent'` (app-defined enum)
- `status` (text, required) — e.g. `'not_started'` | `'in_progress'` | `'done'` | `'cancelled'`
- `progress_notes` (text, nullable) — free-form notes; for full history, add `task_progress_notes` later.
- `sort_order` (integer, nullable) — for manual ordering within a list
- `created_at` (text, ISO 8601)
- `updated_at` (text, ISO 8601)

**Relationships:**
- `tasks.list_id` → `todo_lists.id`
- `tasks.owner_id` → `people.id`

**Rules:**
- Contributor: can only see/edit tasks where `owner_id = self`.
- Manager: can see tasks where `owner_id = self` OR `owner_id` is a direct report; can add tasks to a direct report’s list (setting `owner_id` to that report).

---

### Table: `task_relations`

**Represents:** A link between two tasks: duplicate, related, or dependency (blocks).

**Fields:**
- `id` (integer, PK, auto)
- `task_id` (integer, required) — FK to `tasks.id`
- `related_task_id` (integer, required) — FK to `tasks.id`
- `relation_type` (text, required) — `'duplicate'` | `'related'` | `'blocks'`
- `created_at` (text, ISO 8601)

**Relationships:**
- `task_relations.task_id` → `tasks.id`
- `task_relations.related_task_id` → `tasks.id`

**Rules:**
- `task_id != related_task_id`.
- For “duplicate”, either task can be marked resolved/merged in app logic; both tasks remain visible until then.
- Visibility: only show relation if the current user is allowed to see both tasks.

---

### Table: `imported_documents`

**Represents:** A document (e.g. meeting notes) uploaded to auto-generate a to-do list. Stores metadata and optional LLM result.

**Fields:**
- `id` (integer, PK, auto)
- `uploaded_by_id` (integer, required) — FK to `people.id`
- `original_filename` (text, required)
- `stored_path` (text, nullable) — path or blob reference where file is stored (gitignored location).
- `mime_type` (text, nullable)
- `status` (text, required) — `'pending'` | `'processing'` | `'completed'` | `'failed'`
- `extracted_tasks_json` (text, nullable) — JSON array of extracted task-like items from LLM (for audit/debug).
- `error_message` (text, nullable) — if `status = 'failed'`
- `created_at` (text, ISO 8601)
- `processed_at` (text, nullable) — when LLM processing finished

**Relationships:**
- `imported_documents.uploaded_by_id` → `people.id`

**Rules:**
- When status becomes `'completed'`, app creates one `todo_lists` row (source = document_import, source_document_id = this) and N `tasks` rows from `extracted_tasks_json`.

---

## 4) Reporting / Views (what questions we want to answer)

- My tasks (and, for managers, my direct reports’ tasks) with due date and status.
- Tasks by list, with priority and owner.
- Overdue tasks (due_date < today and status not done/cancelled).
- Which tasks are duplicates or related (from `task_relations`).
- Lists created from documents (join `todo_lists` ↔ `imported_documents`).

---

## 5) First Migration Plan

- **0001_users_and_auth.sql** — Already present (people + auth_sessions).
- **0002_todo_app_schema.sql** — Add:
  - `people.manager_id` only (role = existing `permission_level`: admin / manager / contributor).
  - `imported_documents`, `todo_lists`, `tasks`, `task_relations`.
  - Indexes: `todo_lists(owner_id)`, `tasks(list_id)`, `tasks(owner_id)`, `tasks(status)`, `task_relations(task_id)`, `task_relations(related_task_id)`, `imported_documents(uploaded_by_id)`.

---

## 6) Open Questions

- **Naming:** Keep table name `people` (template) or introduce `users` and a one-to-one view? Recommendation: keep `people`, add `manager_id` and role in place.
- **Role:** Resolved — use existing `permission_level` with values `admin` / `manager` / `contributor` (Kenobi structure).
- **Progress notes:** Single `progress_notes` text field on `tasks` is enough for MVP; later you can add `task_progress_notes(id, task_id, note_text, created_at)` for full history.
- **LLM:** No new tables needed for LLM; use `imported_documents` + app logic to create lists/tasks. Store extracted JSON in `extracted_tasks_json` for traceability.

---

## 7) Suggested next steps

1. Confirm role/reporting model (manager_id + app_role vs permission_level).
2. Add migration `0002_todo_app_schema.sql` with the tables above.
3. Register `todo_lists`, `tasks`, `task_relations`, `imported_documents` in `backend/app/db/registry.py` (and any read-only or permission-aware config).
4. Implement auth and API rules: “contributor sees own tasks only”; “manager sees own + direct reports’ tasks and can add to their lists.”
