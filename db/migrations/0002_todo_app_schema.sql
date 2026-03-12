-- To-do list app: lists, tasks, task relations, document imports.
-- Extends people with manager_id. Use permission_level (admin / manager / contributor) for visibility.

PRAGMA foreign_keys = OFF;

BEGIN;

-- Extend people for reporting (manager_id). Role = permission_level: admin, manager, contributor.
ALTER TABLE people ADD COLUMN manager_id INTEGER REFERENCES people(id);

CREATE INDEX IF NOT EXISTS idx_people_manager_id ON people(manager_id);

-- Imported documents (e.g. meeting notes) used to auto-create lists via LLM (created first so todo_lists can FK to it)
CREATE TABLE IF NOT EXISTS imported_documents (
  id INTEGER PRIMARY KEY,
  uploaded_by_id INTEGER NOT NULL REFERENCES people(id),
  original_filename TEXT NOT NULL,
  stored_path TEXT,
  mime_type TEXT,
  status TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'processing' | 'completed' | 'failed'
  extracted_tasks_json TEXT,
  error_message TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  processed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_imported_documents_uploaded_by_id ON imported_documents(uploaded_by_id);
CREATE INDEX IF NOT EXISTS idx_imported_documents_status ON imported_documents(status);

-- To-do lists (manual or from document import)
CREATE TABLE IF NOT EXISTS todo_lists (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  owner_id INTEGER NOT NULL REFERENCES people(id),
  source TEXT NOT NULL DEFAULT 'manual', -- 'manual' | 'document_import'
  source_document_id INTEGER REFERENCES imported_documents(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX IF NOT EXISTS idx_todo_lists_owner_id ON todo_lists(owner_id);
CREATE INDEX IF NOT EXISTS idx_todo_lists_source_document_id ON todo_lists(source_document_id);

-- Tasks belong to a list and have an owner
CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY,
  list_id INTEGER NOT NULL REFERENCES todo_lists(id),
  owner_id INTEGER NOT NULL REFERENCES people(id),
  description TEXT NOT NULL,
  due_date TEXT,
  duration_minutes INTEGER,
  priority TEXT, -- 'low' | 'medium' | 'high' | 'urgent'
  status TEXT NOT NULL DEFAULT 'not_started', -- 'not_started' | 'in_progress' | 'done' | 'cancelled'
  progress_notes TEXT,
  sort_order INTEGER,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX IF NOT EXISTS idx_tasks_list_id ON tasks(list_id);
CREATE INDEX IF NOT EXISTS idx_tasks_owner_id ON tasks(owner_id);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON tasks(due_date);

-- Related/duplicate task links
CREATE TABLE IF NOT EXISTS task_relations (
  id INTEGER PRIMARY KEY,
  task_id INTEGER NOT NULL REFERENCES tasks(id),
  related_task_id INTEGER NOT NULL REFERENCES tasks(id),
  relation_type TEXT NOT NULL, -- 'duplicate' | 'related' | 'blocks'
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK (task_id != related_task_id)
);

CREATE INDEX IF NOT EXISTS idx_task_relations_task_id ON task_relations(task_id);
CREATE INDEX IF NOT EXISTS idx_task_relations_related_task_id ON task_relations(related_task_id);

COMMIT;

PRAGMA foreign_keys = ON;
