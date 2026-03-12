-- Per-task personal flag: tasks marked as personal are visible only to their owner.
PRAGMA foreign_keys = OFF;
BEGIN;

ALTER TABLE tasks
  ADD COLUMN is_personal INTEGER NOT NULL DEFAULT 0;

COMMIT;
PRAGMA foreign_keys = ON;

