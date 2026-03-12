# Database (SQLite)

This folder is reserved for schema/migrations and developer-local DB artifacts.

Rules:
- Do not commit real data or proprietary exports/logs.
- SQLite database files (`*.db`, `*.db-wal`, `*.db-shm`) are gitignored.

Migrations:
- Place versioned SQL files in `db/migrations/` (e.g. `0001_init.sql`, `0002_add_invoices.sql`).
- When we define the initial schema, we'll add a small script in `scripts/` to apply migrations to the local DB.

