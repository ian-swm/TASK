# KENOBI (Dyme Tool Template)

This repo is a simple “internal tool” template you can reuse to build small apps for everyday work:
tracking tasks, invoices, project status, checklists, asset logs, meeting follow-ups, etc.

It uses a **very simple cookbook**:
- **Backend API**: FastAPI (Python)
- **Database**: SQLite (a single `.db` file on your computer)
- **Frontend UI**: React + Vite + TypeScript

If you are a non-technical project manager, start with: `START_HERE.md`.

This repo also includes an `AGENTS.md` file that tells Codex to be extra hand‑holding and to avoid over‑engineering.

---

## What You Get (and what “done” looks like)

When everything is running locally you will have:
- **API docs** at `http://127.0.0.1:50021/docs`
- **UI** at `http://127.0.0.1:40121/`
- A **database viewer + simple CRUD UI** (so you can add/edit rows without building custom screens yet)

Reserved dev ports:
- API (FastAPI): `http://localhost:50021`
- Frontend (Vite): `http://localhost:40121`

---

## Step 0 — Install the basics (one-time setup)

You only do this once per computer.

### 0.1 Install Git
Verify:
- `git --version`

### 0.2 Install Node.js (LTS)
You need Node for the frontend and for installing Codex CLI.
Verify:
- `node -v`
- `npm -v`

### 0.3 Install Python 3.11+
You need Python for the backend API.
Verify:
- `python --version`

### 0.4 Install Codex CLI
Codex CLI is the “AI teammate” you run in your terminal inside the repo folder.

Install (global):
- `npm install -g @openai/codex`

Verify:
- `codex --version`

If Codex CLI asks you to sign in or set credentials, follow its prompts (or run `codex login`).

Windows note: Codex CLI support on Windows can be experimental. If you hit issues, run it inside WSL (Windows Subsystem for Linux).

---

## Step 1 — Get the template onto your computer

If you already have this folder on your machine, skip to Step 2.

1. Create a work folder anywhere (example):
   - `C:\dyme_repos\`
2. Open a terminal in that folder.
3. Clone the template repo (ask your team for the correct URL):
   - `git clone <REPO_URL_HERE>`
4. Open the new folder (example):
   - `cd <repo_folder_name>`

### Step 1.5 — Pick a project codename (recommended first task)
Kenobi is the template codename. Your first task for a new tool is to pick a codename for *your* project
(example: “Invoices”, “OpsHub”, “Runway”, etc.).

Then:
- Rename the repo/folder to your codename (optional but recommended)
- Update the database path in `backend/config.ini` to a new folder (recommended)

### Step 1.5.5 — Choose your Kenobi guidance mode (non‑technical vs technical)
By default, Kenobi assumes `non_technical` mode (extra hand‑holding + strict guardrails in `AGENTS.md`).

If you’re a more technical developer and want looser guardrails:
- From repo root: `cd scripts`
- Run: `.\_SetUserMode.ps1 -Mode technical`
  - This writes `technical` into `.kenobi/user_mode.txt` (local, gitignored, no secrets).

Or do a one‑time guided init (env + mode + optional codename):
- From repo root: `cd scripts`
- Run: `.\_InitProject.ps1`

---

## Step 1.6 — Fork vs new repo vs branch (what should you do?)

Once you start a real project, it won’t be “Kenobi” anymore — it will be your project repo.
You still keep the **Kenobi mentor** by keeping `AGENTS.md` in your repo.

Here are the common options and tradeoffs.

### Option A (recommended): create a brand‑new repo from Kenobi (template-style)
Best when: you want a clean project repo with your codename and you don’t plan to contribute code back to Kenobi often.

#### A1) Best on GitHub: “Use this template”
This is the simplest workflow for non-technical users.

On GitHub:
1. Open the Kenobi repo in your browser.
2. Click `Use this template` → `Create a new repository`.
3. Set the new repo name to your **project codename** (example: `invoices_tracker`).
4. Choose **Private** (recommended), then create the repository.

On your computer:
- `cd C:\dyme_repos`
- `git clone <YOUR_NEW_REPO_URL>`
- `cd <YOUR_NEW_REPO_FOLDER>`

Pros:
- Clean repo identity (your project name/codename from day 1)
- No confusion about “which branch is the template”
- You keep the mentor (`AGENTS.md`) with your project forever

Cons:
- Template improvements won’t automatically flow into your repo (you’ll pull them in only when you want)

Tip (optional, for future template updates):
- Add Kenobi as a second remote called `upstream` so you can cherry-pick or merge improvements later.

### Option B: fork Kenobi
Best when: you might contribute improvements back to Kenobi, or you want the simplest path to pull template updates.

Pros:
- Easy to sync changes from Kenobi later (pull from upstream)
- Easy to open PRs back to Kenobi

Cons:
- “Fork” can be confusing for non-technical users
- Repo may still look like “Kenobi-derived” in Git hosting tools

### Option C: keep Kenobi as-is and create a new branch per project (not recommended)
Pros:
- Fastest to start (no new repo)

Cons (big):
- Multiple projects get tangled together
- Hard to share/hand off one project cleanly
- Hard to keep the template clean over time

### Option D (fallback): clone Kenobi and reinitialize as a new repo
Use this if you can’t use “Use this template” and you don’t want a fork.

High level:
1) Clone Kenobi into a new folder named after your project codename  
2) Delete `.git` (removes Kenobi history) and reinitialize git  
3) Create a new empty repo on GitHub and push  

Commands (PowerShell; run inside your new project folder):
- `Remove-Item -Recurse -Force .git`
- `git init`
- `git add -A`
- `git commit -m "Initial commit from Kenobi template"`
- `git branch -M main`
- `git remote add origin <YOUR_NEW_REPO_URL>`
- `git push -u origin main`

---

## Step 2 — Create the local database (empty data; schema ready)

This template uses SQLite. The default DB file is:
- `C:\swm_data\KENOBI\kenobi.dev.db` (set in `backend/config.ini`)

Recommended once after clone (create local env files from tracked examples):
- `cd scripts`
- `.\_InitEnv.ps1`
  - Creates `backend/.env` (local secrets/overrides) and `frontend/.env`.

Recommended for new tools (per-project codename + data folder):
- `cd scripts`
- `.\_SetCodename.ps1 -Codename <YOUR_TOOL_CODENAME>`
  - This updates `backend/config.ini` + `frontend/.env` and moves data paths under `C:\swm_data\<codename_slug>\...`.
  - If `backend/.env` sets `KENOBI_PROJECT_CODENAME` or `KENOBI_DATABASE_PATH`, those override `config.ini`.
  - If you intentionally want `_SetCodename.ps1` to sync those backend override keys too, use `-SyncBackendEnvOverrides`.

To create the database file and apply schema migrations:
1. From the repo root:
   - `cd scripts`
   - `.\_ApplyMigrations.ps1`

What you should see:
- A message showing the DB path and “Applied: …”.

If you want a different DB location (recommended for new tools):
- Edit `backend/config.ini` → `[database] path = ...`
  - Example: `C:\swm_data\INVOICES\invoices.dev.db`
Then re-run `scripts\_ApplyMigrations.ps1`.

---

## Step 3 — Run the backend API (FastAPI)

Open a new terminal in `backend/` and run:
- `cd backend`
- `.\_vRun.ps1`

What it does:
- Creates a Python virtual environment in `backend/.venv` (first time)
- Installs Python packages (first time)
- Starts the API server

Check it:
- `http://127.0.0.1:50021/health`
- `http://127.0.0.1:50021/docs`

Keep this terminal open while you work.

---

## Step 4 — Run the frontend UI (React/Vite)

Open a second terminal in `frontend/` and run:
- `cd frontend`
- `npm install`
- `npm run dev`

Open:
- `http://127.0.0.1:40121/`

Keep this terminal open while you work.

---

## Step 5 — First login (create your first user)

On first run, you’ll create a user so the UI can log in:
1. Open the UI: `http://127.0.0.1:40121/`
2. Create/register a user (first user becomes admin)
3. Log in with your PIN

If anything looks stuck, confirm you ran migrations (Step 2).

---

## The “Safe, Simple” development workflow (how to build tools without getting lost)

Your goal is not to “build a perfect app.” Your goal is:
1) **Get the data right** (tables/fields)  
2) **Get basic CRUD working** (add/edit/search)  
3) Only then add nicer views/charts/imports

### Rule 1: Start with the database (like you’d start with an Excel sheet)
Write down the rows you want to track and the columns you’d put in Excel.
Then we turn that into a SQLite table via a migration file.

### Rule 1.5: Write a 1-page PRD and MVP scope (before coding)
Copy templates from `docs/templates/` and keep them short:
- PRD: `docs/templates/PRD_TEMPLATE.md`
- MVP scope: `docs/templates/MVP_TEMPLATE.md`
- Schema proposal: `docs/templates/SCHEMA_PROPOSAL_TEMPLATE.md`

Put brainstorm notes and meeting minutes in `docs/notes/` so the agent can read them first.

### Rule 2: Every schema change is a migration file
- Put SQL files in `db/migrations/` (example: `0004_invoices.sql`)
- Apply them with: `scripts\_ApplyMigrations.ps1`
- Never “edit history” in an existing migration file for a shared project

### Rule 3: Prefer the built-in Table Viewer UI at first
The UI already has a generic “table viewer” route. This is how you get a tool working fast.

---

## Example: Add your first table (Invoices)

If your tool is “track invoices”, start here. This gives you a working CRUD screen quickly.

### 1) Add a migration
Create a new file in `db/migrations/` named something like `0004_invoices.sql`:

```sql
BEGIN;

CREATE TABLE IF NOT EXISTS invoices (
  id INTEGER PRIMARY KEY,
  vendor TEXT NOT NULL,
  invoice_number TEXT,
  amount_cents INTEGER NOT NULL,
  due_date TEXT, -- YYYY-MM-DD
  status TEXT NOT NULL DEFAULT 'open', -- open/paid/void
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX IF NOT EXISTS idx_invoices_vendor
  ON invoices(vendor);

CREATE INDEX IF NOT EXISTS idx_invoices_status
  ON invoices(status);

COMMIT;
```

### 2) Expose the table to the UI/API
Add an entry to the `TABLES` dictionary in `backend/app/db/registry.py` for `invoices`.
(This is what makes the table show up in the frontend table viewer.)

### 3) Apply migrations
- `cd scripts`
- `.\_ApplyMigrations.ps1`

### 4) Verify in the UI
- Open `http://127.0.0.1:40121/`
- Navigate to `http://127.0.0.1:40121/tables/invoices`
- Add a row and confirm it saves

---

## How to talk to Codex CLI (prompt templates)

Open a terminal in the repo root and run:
- `codex`

Tell it, in plain English, what you want to build. Keep it small.

### Prompt template (new tool feature)
Copy/paste and fill in the brackets:

“You are working inside the KENOBI template repo (FastAPI + SQLite + React/Vite).
I am a non-technical PM. Please do this in the simplest possible way and stop often to confirm.

(If you switched to `technical` mode: replace the line above with “I’m a technical developer. Be direct and don’t over‑explain.”)

Feature: [what I want users to do]
Data to track: [the list of things/records]
Fields per record: [a short list of columns]
Must have screens: [usually just the table viewer is fine]
Nice-to-have later: [imports, charts, dashboards]

Please implement this by:
1) adding/adjusting SQLite migrations in `db/migrations/`
2) exposing tables in `backend/app/db/registry.py`
3) keeping the UI minimal (table viewer first).”

### Prompt template (first-time setup help)
“I’m in the repo root. Walk me through running migrations, starting the backend, and starting the frontend.
Give me one command at a time and tell me what I should see after each command.”

---

## Migrations (apply SQL via command line or SQLite UI)

Recommended (this repo’s script):
- `cd scripts`
- `.\_ApplyMigrations.ps1`

Direct (same thing, more options):
- `python .\scripts\apply_migrations.py --ensure-dirs --verbose`

Using a SQLite CLI (optional):
- Open the DB file from `backend/config.ini`
- Run `.read path\\to\\your_migration.sql`

---

## Repo Layout (where things live)

- `backend/` — FastAPI API + auth + generic CRUD endpoints
- `frontend/` — React Vite TypeScript UI (includes table viewer)
- `db/` — schema/migrations (no real data)
- `scripts/` — utilities (migrations/imports/reports)
- `docs/` — notes for your specific tool (write requirements in plain English)

