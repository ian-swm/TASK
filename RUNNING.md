# How to run TASK (this app)

Step-by-step instructions to run the backend API and frontend UI on your machine.

---

## Prerequisites (one-time)

- **Python 3.11+** — `python --version`
- **Node.js (LTS)** — `node -v` and `npm -v`
- **Git** (optional, for clone) — `git --version`

---

## 1. One-time setup

### 1.1 Database and migrations

From the **project root** (the folder that contains `backend`, `frontend`, `db`, `scripts`):

```powershell
cd scripts
.\_ApplyMigrations.ps1
```

If you don’t have `_ApplyMigrations.ps1`, run migrations manually:

```powershell
cd <project-root>
python scripts/apply_migrations.py --ensure-dirs
```

You should see something like: `DB: C:\swm_data\KENOBI\kenobi.dev.db` and `Applied: …` or `Skipped: …`.

### 1.2 Backend dependencies (Python)

The backend needs `pypdf` and `python-docx` for **Imported Documents** (PDF/Word upload and task extraction).

From the **project root**:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Or use the run script once (it installs deps automatically):

```powershell
cd backend
.\_vRun.ps1
```

Then stop it (Ctrl+C) and run it again when you want to start the API (see step 2).

### 1.3 Frontend dependencies (Node)

From the **project root**:

```powershell
cd frontend
npm install
```

---

## 2. Run the backend API

Open a terminal and leave it open:

```powershell
cd <project-root>\backend
.\_vRun.ps1
```

- If you don’t have `_vRun.ps1`, activate the venv and run:
  ```powershell
  .\.venv\Scripts\Activate.ps1
  pip install -r requirements.txt
  python -m app.main
  ```

You should see the API starting. Then check:

- Health: **http://127.0.0.1:50021/health**
- API docs: **http://127.0.0.1:50021/docs**

Default port is **50021** (set in `backend/config.ini` under `[api] port`).

---

## 3. Run the frontend UI

Open a **second** terminal and leave it open:

```powershell
cd <project-root>\frontend
npm run dev
```

You should see Vite starting. Then open:

- **http://localhost:40121/**

Default port is **40121** (or the one printed by `npm run dev`). The frontend proxies `/api` to the backend (port 50021).

---

## 4. First use (login)

1. Open **http://localhost:40121/** (or the URL from step 3).
2. Create your first user (e.g. name + PIN); the first user is an admin.
3. Sign in with that PIN.

---

## 5. Using Imported Documents

1. In the sidebar, click **Imported Documents**.
2. **Upload:** Click “Choose file and upload” and select a meeting minutes file (**.pdf** or **.docx**). Max size 20MB.
3. **Extract tasks:** In the list of your documents, click **Extract tasks** for the one you want.
4. **Review:** A card appears with proposed tasks (parsed from an “Action items”–style section or from bullet/numbered lists). Edit description, priority, status, or due date as needed. Optionally change the “New list name”.
5. **Accept:** Click **Accept and add to task list**. A new to-do list is created and the tasks are added. You can open **View to-do lists** or **Tables → Tasks** to see them.

---

## 6. Configuration (optional)

- **Database path:** `backend/config.ini` → `[database] path`
- **API port:** `backend/config.ini` → `[api] port` (default 50021)
- **Where uploaded files are stored:** `backend/config.ini` → `[artifacts] root` (default `C:\swm_data\KENOBI\artifacts`). Uploaded documents go under `artifacts/documents/`.

---

## Troubleshooting

| Problem | What to do |
|--------|------------|
| “Not authenticated” in the UI | Make sure you’re logged in (create a user on first visit). |
| Frontend can’t reach the API | Ensure the backend is running (step 2) and the port matches (default 50021). The frontend proxies `/api` to that port. |
| Upload or “Extract tasks” fails | Ensure backend dependencies are installed: `pip install pypdf python-docx` in the backend venv. Restart the backend after installing. |
| “Column do_today_position missing” | Run migrations (step 1.1) so the `tasks` table has the Do Today column. |
| Port already in use | Change the API or frontend port in config, or stop the other process using that port. |
