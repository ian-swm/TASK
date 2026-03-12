$ErrorActionPreference = "Stop"

Set-Location $PSScriptRoot

# This applies SQL migrations to the SQLite DB path configured in backend/config.ini.
# Use -EnsureDirs to create the DB parent folder and artifacts folder if missing.
# Note: as shipped, the default is under C:\swm_data\KENOBI\..., but for new tools you can run:
#   scripts\_SetCodename.ps1 -Codename <YOUR_TOOL_CODENAME>

python .\apply_migrations.py --ensure-dirs --verbose

