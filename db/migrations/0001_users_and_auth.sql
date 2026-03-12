PRAGMA foreign_keys = OFF;

BEGIN;

-- Minimal auth + user table for Kenobi template.
-- Purpose: allow local-first PIN login and attribution of actions.

CREATE TABLE IF NOT EXISTS people (
  id INTEGER PRIMARY KEY,
  username TEXT NOT NULL,
  display_name TEXT,
  role TEXT NOT NULL DEFAULT 'user',
  is_active INTEGER NOT NULL DEFAULT 1,
  first_name TEXT NOT NULL DEFAULT '',
  last_name TEXT NOT NULL DEFAULT '',
  permission_level TEXT NOT NULL DEFAULT 'standard', -- admin/tester/standard
  pin_hash TEXT NOT NULL DEFAULT '',
  pin_updated_at TEXT,
  last_login_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(username)
);

CREATE INDEX IF NOT EXISTS idx_people_permission_level
  ON people(permission_level);

CREATE TABLE IF NOT EXISTS auth_sessions (
  id INTEGER PRIMARY KEY,
  token_hash TEXT UNIQUE NOT NULL,
  person_id INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  FOREIGN KEY(person_id) REFERENCES people(id)
);

CREATE INDEX IF NOT EXISTS idx_auth_sessions_person_id
  ON auth_sessions(person_id);

COMMIT;

PRAGMA foreign_keys = ON;

