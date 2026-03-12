# START HERE (Non‑Technical Quickstart)

This is a one‑page “do the basics” guide. For the full hand‑holding version, read `README.md`.

## 1) Install prerequisites (one time)
- Git: `git --version`
- Node (LTS): `node -v` and `npm -v`
- Python 3.11+: `python --version`
- Codex CLI: `npm install -g @openai/codex` then `codex --version`

Windows note: Codex CLI support on Windows can be experimental. If you hit issues, use WSL.

## 2) Get the template repo
If you don’t have it yet:
- Create a folder like `C:\dyme_repos\`
- In that folder: `git clone <REPO_URL_HERE>`
- Enter it: `cd <your_folder_name>`

## 2.1) Pick a project codename (recommended first task)
Kenobi is the template codename. Pick a codename for your tool and (optionally) rename the folder/repo to match.
Example: `invoices_tracker`, `ops_hub`, `runway_dashboard`.

## 2.1.5) Choose your Kenobi guidance mode (non‑technical vs technical)
Default is `non_technical` (extra hand‑holding + strict guardrails).

If you’re a more technical developer and want looser guardrails:
- From repo root: `cd scripts`
- Run: `.\_SetUserMode.ps1 -Mode technical`
  - This writes `technical` into `.kenobi/user_mode.txt` (local, gitignored, no secrets).

Or do a one‑time guided init (env + mode + optional codename):
- From repo root: `cd scripts`
- Run: `.\_InitProject.ps1`

## 2.2) Start a new project from Kenobi (GitHub “Use this template”) — recommended
This makes a **brand-new repo** with your codename (not a fork), but keeps the Kenobi mentor behavior via `AGENTS.md`.

On GitHub (in your browser):
1. Open the Kenobi repo.
2. Click `Use this template` → `Create a new repository`.
3. Set:
   - **Repository name** = your project codename (example: `invoices_tracker`)
   - Choose **Private** (recommended)
4. Click `Create repository`.

On your computer (terminal):
1. `cd C:\dyme_repos`
2. `git clone <YOUR_NEW_REPO_URL>`
3. `cd <YOUR_NEW_REPO_FOLDER>`

Then continue with Step 3 (migrations) and Step 4/5 (backend/frontend).

## 2.3) Fallback (GitHub): clone Kenobi and reinitialize as a new repo
Use this if you can’t use “Use this template”.

1) Clone Kenobi into your project folder:
- `cd C:\dyme_repos`
- `git clone <KENOBI_REPO_URL> <YOUR_PROJECT_CODENAME>`
- `cd <YOUR_PROJECT_CODENAME>`

2) Reinitialize git (this removes Kenobi history; do this ONLY inside your new project folder):
- `Remove-Item -Recurse -Force .git`
- `git init`
- `git add -A`
- `git commit -m "Initial commit from Kenobi template"`

3) Create a new empty repo on GitHub (named after your codename), then connect + push:
- `git branch -M main`
- `git remote add origin <YOUR_NEW_REPO_URL>`
- `git push -u origin main`

Tip: This still keeps the Kenobi mentor because `AGENTS.md` is copied into your project repo.

## 2.5) Make sure the repo has an `AGENTS.md`
This repo already includes one. If you’re starting from a different folder/repo, copy this template’s `AGENTS.md` into that repo’s root so Codex knows to be extra hand-holding.

## 2.6) Initialize local `.env` files (recommended)
From repo root:
- `cd scripts`
- `.\_InitEnv.ps1`

This creates:
- `backend/.env` (for local secrets and optional config overrides)
- `frontend/.env` (for UI codename)

## 3) Create the database (schema only; no real data)
From repo root:
- `cd scripts`
- `.\_ApplyMigrations.ps1`

Tip: change the DB location in `backend/config.ini` if you want a separate DB per tool.

## 4) Run the backend API
In a terminal:
- `cd backend`
- `.\_vRun.ps1`

Check: `http://127.0.0.1:50021/docs`

## 4.1) (Recommended) Set your project codename + data paths
If you’re starting a new tool, set a unique codename so your DB/artifacts don’t live under the Kenobi defaults.
- From repo root:
  - `cd scripts`
  - `.\_SetCodename.ps1 -Codename <YOUR_TOOL_CODENAME>`

## 5) Run the frontend UI
In a second terminal:
- `cd frontend`
- `npm install`
- `npm run dev`

Open: `http://127.0.0.1:40121/`

## 6) Start building with Codex CLI
In a third terminal (repo root):
- `codex`

## 6.1) (Recommended) Create a 1-page PRD + schema note first
Copy these templates (keep them short):
- `docs/templates/PRD_TEMPLATE.md`
- `docs/templates/MVP_TEMPLATE.md`
- `docs/templates/SCHEMA_PROPOSAL_TEMPLATE.md`

First prompt (copy/paste):

“I’m a non‑technical PM. You are my hand‑holding mentor.
We’re using this template (FastAPI + SQLite + React/Vite).

Here’s what I want to build: [describe it in 2–4 sentences]
What data should we store? Please propose the simplest tables/fields first.
Then implement it using:
1) a migration in `db/migrations/`
2) exposing the table in `backend/app/db/registry.py`
3) using the existing table viewer UI (no custom screens yet).”

Tip: if you have meeting minutes or brainstorm notes, put them in `docs/notes/` and tell the agent to read them first.

If you switched to `technical` mode, you can shorten the first line to:
“I’m a technical developer. Be direct and don’t over‑explain.”

