$ErrorActionPreference = "Stop"

Clear-Host

Set-Location $PSScriptRoot

function Invoke-Checked([scriptblock]$Command, [string]$ErrorMessage) {
  & $Command
  if ($LASTEXITCODE -ne 0) {
    throw $ErrorMessage
  }
}

function Get-RequirementsHash([string]$RequirementsPath) {
  return (Get-FileHash -Path $RequirementsPath -Algorithm SHA256).Hash.ToLowerInvariant()
}

function Install-Requirements([string]$RequirementsPath, [string]$HashMarkerPath, [string]$CurrentHash) {
  Invoke-Checked { python -m pip install -r $RequirementsPath } "pip install failed"
  Set-Content -LiteralPath $HashMarkerPath -Value $CurrentHash -Encoding ascii
}

if (-not (Test-Path ".\\.venv\\Scripts\\Activate.ps1")) {
  Invoke-Checked { python -m venv .venv } "python -m venv failed"
}

./.venv/Scripts/Activate.ps1

$requirementsPath = ".\\requirements.txt"
$requirementsHashPath = ".\\.venv\\.requirements.sha256"
$currentRequirementsHash = Get-RequirementsHash -RequirementsPath $requirementsPath

$installedRequirementsHash = ""
if (Test-Path -LiteralPath $requirementsHashPath) {
  $installedRequirementsHash = (Get-Content -LiteralPath $requirementsHashPath -Raw).Trim().ToLowerInvariant()
}

if ($installedRequirementsHash -ne $currentRequirementsHash) {
  Install-Requirements `
    -RequirementsPath $requirementsPath `
    -HashMarkerPath $requirementsHashPath `
    -CurrentHash $currentRequirementsHash
}

python -m app.main
