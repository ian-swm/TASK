# Scripts

One-off utilities for importing/exporting data and generating reports.

Guidelines:
- Scripts should be reproducible and accept inputs via args/env vars.
- Put sensitive outputs under `reports/` (gitignored) and never commit raw proprietary data.

## Env initialization
Create local `.env` files from tracked templates:
- `.\_InitEnv.ps1`

This creates:
- `backend/.env` from `backend/.env.example`
- `frontend/.env` from `frontend/.env.example`

To overwrite existing local `.env` files from examples:
  - `.\_InitEnv.ps1 -Force`

## Project initialization (recommended for new tools)
One-time helper to set up env + choose agent mode + (optionally) set a codename:
- `.\_InitProject.ps1`

## Agent user mode (non-technical vs technical)
Switch the `AGENTS.md` guardrail strictness via `.kenobi/user_mode.txt` (local, gitignored, no secrets):
- `.\_SetUserMode.ps1 -Mode technical`
- `.\_SetUserMode.ps1 -Mode non_technical`

## Migrations
- Apply DB migrations (creates `C:\swm_data\KENOBI\...` folders if needed):
  - `.\_ApplyMigrations.ps1`
- Or directly:
  - `python .\apply_migrations.py --ensure-dirs --verbose`

Tip (new tools): set a project codename so DB/artifacts move out of the Kenobi defaults:
- `.\_SetCodename.ps1 -Codename <YOUR_TOOL_CODENAME>`

## Ports
Update the default dev ports for both frontend + backend (and keep the frontend proxy in sync):
- Increment both ports by N:
  - `.\_SetPorts.ps1 7`
- Set ports explicitly:
  - `.\_SetPorts.ps1 -FrontendPort 40121 -BackendPort 50021`

## Codename
Set the per-project codename (UI title/branding + backend config) without renaming the Kenobi template itself:
- `.\_SetCodename.ps1 -Codename Dexter`

If you already have local dev data you want to keep (move the current DB + artifacts folder on disk):
- `.\_SetCodename.ps1 -Codename Dexter -MoveExistingData`

If you intentionally want backend env vars to override `backend/config.ini` too:
- `.\_SetCodename.ps1 -Codename Dexter -SyncBackendEnvOverrides`
