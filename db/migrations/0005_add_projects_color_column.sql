-- Add a color column to projects for TASK UI badges.

PRAGMA foreign_keys = OFF;

BEGIN;

ALTER TABLE projects ADD COLUMN color TEXT;

COMMIT;

PRAGMA foreign_keys = ON;

