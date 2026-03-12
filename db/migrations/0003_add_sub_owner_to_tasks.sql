-- Add sub_owner column to tasks for non-user sub-owners.

PRAGMA foreign_keys = OFF;

BEGIN;

ALTER TABLE tasks ADD COLUMN sub_owner TEXT;

COMMIT;

PRAGMA foreign_keys = ON;

