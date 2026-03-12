-- Do Today: up to 5 tasks per list (1-5). NULL = not in Do Today.
PRAGMA foreign_keys = OFF;

BEGIN;

ALTER TABLE tasks ADD COLUMN do_today_position INTEGER;

COMMIT;

PRAGMA foreign_keys = ON;
