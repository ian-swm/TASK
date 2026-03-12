<#
.SYNOPSIS
  Sets the per-project codename (branding + data paths).

.DESCRIPTION
  This repo is the Kenobi template/agent, but each project should have its own codename.

  This script updates:
  - Backend codename in `backend/config.ini` under `[project] codename = ...`
  - (Optional, default ON) Backend data paths in `backend/config.ini`:
      `[database] path = C:\swm_data\<slug>\<slug>.dev.db`
      `[artifacts] root = C:\swm_data\<slug>\artifacts`
  - Frontend codename in `frontend/.env` (`VITE_PROJECT_CODENAME=...`)
  - (Optional, opt-in) Backend env overrides in `backend/.env`:
      `KENOBI_PROJECT_CODENAME=...`
      `KENOBI_DATABASE_PATH=...` (when -SkipDataPaths is not set)

  It does NOT rename the repo or remove Kenobi references from docs.

.PARAMETER Codename
  New project codename (display name).

.PARAMETER DataRoot
  Root folder for per-project data. Default: `C:\swm_data`

.PARAMETER SkipDataPaths
  If set, do not change `[database] path` or `[artifacts] root` in `backend/config.ini`.

.PARAMETER MoveExistingData
  If set, attempts to move the currently-configured DB file and artifacts folder on disk to the new locations.
  This is helpful when you already have local dev data you want to keep.

.PARAMETER SyncBackendEnvOverrides
  If set, also writes codename/database override keys into `backend/.env`.
  This is useful when you intentionally want env vars to override `backend/config.ini`.

.PARAMETER Force
  Disables the interactive confirmation prompt.

.EXAMPLE
  .\_SetCodename.ps1 -Codename Dexter

.EXAMPLE
  .\_SetCodename.ps1 -Codename "Project Phoenix" -DataRoot "D:\swm_data"

.EXAMPLE
  .\_SetCodename.ps1 -Codename Dexter -SyncBackendEnvOverrides
#>
[CmdletBinding(SupportsShouldProcess = $true)]
param(
  [Parameter(Mandatory = $true)]
  [string]$Codename,

  [string]$DataRoot = "C:\\swm_data",

  [switch]$SkipDataPaths,
  [switch]$MoveExistingData,
  [switch]$SyncBackendEnvOverrides,
  [switch]$Force
)

$ErrorActionPreference = "Stop"

function Get-Text([string]$path) {
  if (-not (Test-Path $path)) { throw "File not found: $path" }
  return Get-Content -LiteralPath $path -Raw -Encoding utf8
}

function Set-Text([string]$path, [string]$text) {
  $old = $null
  if (Test-Path -LiteralPath $path) {
    $old = Get-Text $path
    if ($old -ceq $text) { return $false }
  }
  if ($PSCmdlet.ShouldProcess($path, "Update contents")) {
    Set-Content -LiteralPath $path -Value $text -Encoding utf8
  }
  return $true
}

function Get-IniValue([string]$iniText, [string]$sectionName, [string]$keyName) {
  $inSection = $false
  foreach ($line in ($iniText -split "`r?`n")) {
    if ($line -match "^\s*\[$([regex]::Escape($sectionName))\]\s*$") { $inSection = $true; continue }
    if ($line -match '^\s*\[.*\]\s*$') { $inSection = $false; continue }
    if ($inSection -and $line -match "^\s*$([regex]::Escape($keyName))\s*=\s*(.*)\s*$") {
      return $Matches[1].Trim()
    }
  }
  return $null
}

function Set-IniValue([string]$iniText, [string]$sectionName, [string]$keyName, [string]$value) {
  $lines = $iniText -split "`r?`n"
  $inSection = $false
  $foundSection = $false
  $foundKey = $false

  for ($i = 0; $i -lt $lines.Length; $i++) {
    $line = $lines[$i]

    if ($line -match "^\s*\[$([regex]::Escape($sectionName))\]\s*$") {
      $inSection = $true
      $foundSection = $true
      continue
    }
    if ($line -match '^\s*\[.*\]\s*$') {
      if ($inSection -and -not $foundKey) {
        $lines = $lines[0..($i-1)] + @("$keyName = $value") + $lines[$i..($lines.Length-1)]
        $foundKey = $true
        $i++
      }
      $inSection = $false
      continue
    }

    if ($inSection -and $line -match "^\s*$([regex]::Escape($keyName))\s*=\s*.*$") {
      $lines[$i] = "$keyName = $value"
      $foundKey = $true
    }
  }

  if ($foundSection -and -not $foundKey) {
    $lines += "$keyName = $value"
    $foundKey = $true
  }

  if (-not $foundSection) {
    if ($lines.Length -gt 0 -and $lines[-1].Trim() -ne "") { $lines += "" }
    $lines += "[$sectionName]"
    $lines += "$keyName = $value"
  }

  return ($lines -join "`r`n")
}

function Slugify([string]$s) {
  $t = $s.Trim()
  if ($t -eq "") { return "" }
  $t = $t -replace '[^A-Za-z0-9]+', "_"
  $t = $t -replace '_{2,}', "_"
  $t = $t.Trim("_")
  return $t.ToLowerInvariant()
}

function Set-EnvVarLine([string]$envText, [string]$name, [string]$value) {
  $line = "$name=$value"
  $lines = @()
  if ($envText.Trim() -ne "") {
    $lines = $envText -split "`r?`n"
  }

  $found = $false
  for ($i = 0; $i -lt $lines.Length; $i++) {
    if ($lines[$i] -match "^\s*$([regex]::Escape($name))\s*=") {
      $lines[$i] = $line
      $found = $true
    }
  }

  if (-not $found) {
    $lines += $line
  }

  $out = ($lines -join "`r`n").TrimEnd()
  return "$out`r`n"
}

$newCodename = $Codename.Trim()
if ($newCodename -eq "") { throw "Codename cannot be blank." }

$slug = Slugify $newCodename
if ($slug -eq "") { throw "Codename produced an empty slug. Use letters/numbers." }

$here = Resolve-Path $PSScriptRoot
$root = Resolve-Path (Join-Path $here "..")

$backendConfigPath = Join-Path $root "backend/config.ini"
$backendEnvPath = Join-Path $root "backend/.env"
$frontendEnvPath = Join-Path $root "frontend/.env"

$backendConfig = Get-Text $backendConfigPath
$currentCodename = Get-IniValue $backendConfig "project" "codename"
if ($null -eq $currentCodename -or $currentCodename.Trim() -eq "") { $currentCodename = "Kenobi" }

$currentDbPath = Get-IniValue $backendConfig "database" "path"
$currentArtifactsRoot = Get-IniValue $backendConfig "artifacts" "root"

$newDbPath = Join-Path (Join-Path $DataRoot $slug) "$slug.dev.db"
$newArtifactsRoot = Join-Path (Join-Path $DataRoot $slug) "artifacts"

if (-not $Force) {
  Write-Host ""
  Write-Host ("Current codename: {0}" -f $currentCodename)
  Write-Host ("New codename:     {0}" -f $newCodename)
  Write-Host ("Slug:             {0}" -f $slug)
  if (-not $SkipDataPaths) {
    Write-Host ""
    Write-Host "Backend data paths (will be set to):"
    Write-Host ("  DB:        {0}" -f $newDbPath)
    Write-Host ("  Artifacts: {0}" -f $newArtifactsRoot)
  }
  if ($MoveExistingData -and -not $SkipDataPaths) {
    $shownDb = $currentDbPath
    if ($null -eq $shownDb -or $shownDb.Trim() -eq "") { $shownDb = "(unknown)" }
    $shownArtifacts = $currentArtifactsRoot
    if ($null -eq $shownArtifacts -or $shownArtifacts.Trim() -eq "") { $shownArtifacts = "(unknown)" }

    Write-Host ""
    Write-Host "Move existing on-disk data:"
    Write-Host ("  DB:        {0} -> {1}" -f $shownDb, $newDbPath)
    Write-Host ("  Artifacts: {0} -> {1}" -f $shownArtifacts, $newArtifactsRoot)
  }
  if ($SyncBackendEnvOverrides) {
    Write-Host ""
    Write-Host "Backend env overrides (will be set in backend/.env):"
    Write-Host ("  KENOBI_PROJECT_CODENAME={0}" -f $newCodename)
    if (-not $SkipDataPaths) {
      Write-Host ("  KENOBI_DATABASE_PATH={0}" -f $newDbPath)
    }
  }
  Write-Host ""
  $resp = Read-Host "Proceed? (y/N)"
  if ($resp.ToLowerInvariant() -ne "y") {
    Write-Host "Cancelled."
    exit 1
  }
}

$changedFiles = New-Object System.Collections.Generic.List[string]

# backend/config.ini
$backendNext = $backendConfig
$backendNext = Set-IniValue $backendNext "project" "codename" $newCodename
if (-not $SkipDataPaths) {
  $backendNext = Set-IniValue $backendNext "database" "path" $newDbPath
  $backendNext = Set-IniValue $backendNext "artifacts" "root" $newArtifactsRoot
}
if (Set-Text $backendConfigPath $backendNext) { $changedFiles.Add($backendConfigPath) | Out-Null }

# Optional: backend/.env overrides
if ($SyncBackendEnvOverrides) {
  $backendEnv = ""
  if (Test-Path $backendEnvPath) { $backendEnv = Get-Text $backendEnvPath }
  $backendEnvNext = Set-EnvVarLine $backendEnv "KENOBI_PROJECT_CODENAME" $newCodename
  if (-not $SkipDataPaths) {
    $backendEnvNext = Set-EnvVarLine $backendEnvNext "KENOBI_DATABASE_PATH" $newDbPath
  }
  if (Set-Text $backendEnvPath $backendEnvNext) { $changedFiles.Add($backendEnvPath) | Out-Null }
}

# Optionally move existing on-disk DB + artifacts to the new locations.
if ($MoveExistingData -and -not $SkipDataPaths) {
  if ($currentDbPath) {
    $oldDb = $currentDbPath.Trim()
    if ($oldDb -ne "" -and (Test-Path -LiteralPath $oldDb)) {
      $destDb = $newDbPath
      if (Test-Path -LiteralPath $destDb) {
        throw "Refusing to overwrite existing DB at: $destDb"
      }
      $destDir = Split-Path -Parent $destDb
      if (-not (Test-Path -LiteralPath $destDir)) {
        if ($PSCmdlet.ShouldProcess($destDir, "Create directory")) {
          New-Item -ItemType Directory -Path $destDir -Force | Out-Null
        }
      }
      if ($PSCmdlet.ShouldProcess($oldDb, "Move DB to $destDb")) {
        Move-Item -LiteralPath $oldDb -Destination $destDb
      }
    }
  }

  if ($currentArtifactsRoot) {
    $oldArtifacts = $currentArtifactsRoot.Trim()
    if ($oldArtifacts -ne "" -and (Test-Path -LiteralPath $oldArtifacts)) {
      $destArtifacts = $newArtifactsRoot
      if (Test-Path -LiteralPath $destArtifacts) {
        throw "Refusing to overwrite existing artifacts dir at: $destArtifacts"
      }
      $destParent = Split-Path -Parent $destArtifacts
      if (-not (Test-Path -LiteralPath $destParent)) {
        if ($PSCmdlet.ShouldProcess($destParent, "Create directory")) {
          New-Item -ItemType Directory -Path $destParent -Force | Out-Null
        }
      }
      if ($PSCmdlet.ShouldProcess($oldArtifacts, "Move artifacts dir to $destArtifacts")) {
        Move-Item -LiteralPath $oldArtifacts -Destination $destArtifacts
      }
    }
  }
}

# frontend/.env
$frontendEnv = ""
if (Test-Path $frontendEnvPath) { $frontendEnv = Get-Text $frontendEnvPath }
$frontendEnvNext = Set-EnvVarLine $frontendEnv "VITE_PROJECT_CODENAME" $newCodename
if (Set-Text $frontendEnvPath $frontendEnvNext) { $changedFiles.Add($frontendEnvPath) | Out-Null }

Write-Host ""
Write-Host "Done."
Write-Host ("Codename: {0} -> {1}" -f $currentCodename, $newCodename)
Write-Host ""
Write-Host "Files updated:"
if ($changedFiles.Count -eq 0) {
  Write-Host "  (none)"
} else {
  foreach ($f in $changedFiles) { Write-Host ("  - {0}" -f $f) }
}
