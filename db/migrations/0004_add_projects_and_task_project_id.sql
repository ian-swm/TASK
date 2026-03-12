-- Projects table + link tasks.project_id.

PRAGMA foreign_keys = OFF;

BEGIN;

CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  color TEXT, -- hex or CSS color string used for badge background
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX IF NOT EXISTS idx_projects_name ON projects(name);

ALTER TABLE tasks ADD COLUMN project_id INTEGER REFERENCES projects(id);
CREATE INDEX IF NOT EXISTS idx_tasks_project_id ON tasks(project_id);

COMMIT;

PRAGMA foreign_keys = ON;

