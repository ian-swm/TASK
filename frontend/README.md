# Frontend (React + Vite + TypeScript)

## UI Stack
- Tailwind CSS (utility styling)
- shadcn/ui-style primitives in `src/components/ui/` (Button, Card, Input, etc.)
- Icons: `lucide-react`

## Dev Port
- UI: `http://localhost:40121`

## API
- Backend API (dev): `http://localhost:50021`
- Vite proxy: `/api/*` → `http://localhost:50021`

## Codename
- UI title/branding comes from `frontend/.env` → `VITE_PROJECT_CODENAME`.
- `frontend/.env` can be initialized from `frontend/.env.example` via `scripts\_InitEnv.ps1`.
- Recommended: from repo root run `scripts\_SetCodename.ps1 -Codename <YOUR_TOOL_CODENAME>`.

## Run (dev)
- `npm install`
- `npm run dev`

Note: if `package-lock.json` is out of sync after dependency changes, rerun `npm install` once and commit the updated lockfile.

## App
- Landing page: `http://127.0.0.1:40121/`
- Table viewer: `http://127.0.0.1:40121/tables/<table>`

