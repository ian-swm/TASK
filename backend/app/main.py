from pathlib import Path

from fastapi import APIRouter, FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.responses import FileResponse, HTMLResponse, Response

from .core.auth import COOKIE_NAME, hash_session_token, utcnow_iso
from .core.settings import get_settings
from .db.connection import get_db
from .api.auth import auth_router
from .api.documents import documents_router
from .api.meta import meta_router
from .api.lookups import lookups_router
from .api.tables import tables_router

APP_TITLE = f"{get_settings().project_codename} API"

app = FastAPI(title=APP_TITLE)

FAVICON_PATH = Path(__file__).resolve().parent / "static" / "favicon.ico"

api = APIRouter(prefix="/api")
api.include_router(auth_router)
api.include_router(documents_router)
api.include_router(meta_router)
api.include_router(lookups_router)
api.include_router(tables_router)


UNAUTHENTICATED_API_PATHS = {
    "/api/health",
    "/api/auth/bootstrap",
    "/api/auth/users",
    "/api/auth/login",
    "/api/auth/register",
    "/api/auth/reset-pin",
}


@app.middleware("http")
async def auth_middleware(request: Request, call_next):
    path = request.url.path
    if path.startswith("/api/"):
        settings = get_settings()
        token = request.cookies.get(COOKIE_NAME)
        if token:
            token_hash = hash_session_token(token)
            now = utcnow_iso()
            with get_db(settings) as conn:
                row = conn.execute(
                    """
                    SELECT
                      p.id,
                      p.first_name,
                      p.last_name,
                      p.permission_level
                    FROM auth_sessions s
                    JOIN people p ON p.id = s.person_id
                    WHERE
                      s.token_hash = ?
                      AND s.revoked_at IS NULL
                      AND s.expires_at > ?
                      AND p.is_active = 1
                    LIMIT 1
                    """,
                    (token_hash, now),
                ).fetchone()
            if row is not None:
                request.state.user = {
                    "id": int(row["id"]),
                    "first_name": str(row["first_name"]),
                    "last_name": str(row["last_name"]),
                    "permission_level": str(row["permission_level"]),
                }

        if path not in UNAUTHENTICATED_API_PATHS and not getattr(request.state, "user", None):
            return JSONResponse({"detail": "Not authenticated"}, status_code=401)

    return await call_next(request)


@api.get("/health")
def api_health():
    settings = get_settings()
    db_ok = False
    db_error: str | None = None
    try:
        with get_db(settings) as conn:
            conn.execute("SELECT 1").fetchone()
        db_ok = True
    except Exception as e:  # pragma: no cover
        db_error = str(e)
    return {
        "status": "ok",
        "project_codename": settings.project_codename,
        "database_path": settings.database_path,
        "api_port": settings.api_port,
        "db_ok": db_ok,
        "db_error": db_error,
    }


@app.get("/health")
def health():
    return api_health()


@app.get("/", include_in_schema=False)
def landing() -> HTMLResponse:
    return HTMLResponse(
        """
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>{title}</title>
  </head>
  <body style="font-family: system-ui, sans-serif; padding: 16px;">
    <h1>API Healthy</h1>
    <p><a href="/docs">Open API Docs</a></p>
    <p><a href="/api/health">View JSON Health</a></p>
  </body>
</html>
""".strip().format(title=APP_TITLE)
    )


@app.get("/favicon.ico", include_in_schema=False)
def favicon() -> Response:
    if FAVICON_PATH.exists():
        return FileResponse(FAVICON_PATH)
    return Response(status_code=204)


app.include_router(api)


def main() -> None:
    settings = get_settings()
    import uvicorn

    uvicorn.run(
        "app.main:app",
        host=settings.api_host,
        port=settings.api_port,
        reload=True,
    )


if __name__ == "__main__":
    main()
