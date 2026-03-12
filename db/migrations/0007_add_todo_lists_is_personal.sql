-- Add a personal flag to to-do lists so some lists are visible only to their owners.
PRAGMA foreign_keys = OFF;
BEGIN;

ALTER TABLE todo_lists
  ADD COLUMN is_personal INTEGER NOT NULL DEFAULT 0;

COMMIT;
PRAGMA foreign_keys = ON;

