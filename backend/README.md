# Backend (FastAPI + Tools)

## Config
- `backend/config.ini` is the local runtime configuration.
- `backend/.env` can override `config.ini` values and store local secrets.
- Precedence: OS env vars > `backend/.env` > `backend/config.ini`.
- Database path (as shipped): `C:\swm_data\KENOBI\kenobi.dev.db`
- Per-project codename (recommended): from repo root run `scripts\_SetCodename.ps1 -Codename <YOUR_TOOL_CODENAME>`

## Dev Port
- API: `http://localhost:50021`

## Run (dev)
- `python -m venv .venv`
- `.venv\Scripts\activate`
- `pip install -r requirements.txt`
- `python -m app.main`

## Run (dev, PowerShell helper)
- `.\_vRun.ps1`

