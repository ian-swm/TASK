<#
.SYNOPSIS
  One-time initialization helper for a new Kenobi-derived project.

.DESCRIPTION
  This is a convenience wrapper that:
  - Initializes local `.env` files (from `.env.example` templates)
  - Sets the agent user mode (non_technical vs technical)
  - Optionally sets a project codename (branding + data paths)

  It is safe to re-run; it will only update what needs updating.

.PARAMETER Codename
  Optional project codename (display name). If omitted, you will be prompted and may leave it blank.

.PARAMETER Mode
  Optional agent user mode: `non_technical` (default) or `technical`.

.PARAMETER Force
  Disables the interactive confirmation prompt in this wrapper (it will still avoid destructive actions).

.EXAMPLE
  .\_InitProject.ps1

.EXAMPLE
  .\_InitProject.ps1 -Codename Dexter -Mode technical -Force
#>
[CmdletBinding(SupportsShouldProcess = $true)]
param(
  [string]$Codename,

  [ValidateSet("non_technical", "technical")]
  [string]$Mode,

  [switch]$Force
)

$ErrorActionPreference = "Stop"

$here = Resolve-Path $PSScriptRoot

$initEnvScript = Join-Path $here "_InitEnv.ps1"
$setCodenameScript = Join-Path $here "_SetCodename.ps1"
$setUserModeScript = Join-Path $here "_SetUserMode.ps1"

if (-not (Test-Path -LiteralPath $initEnvScript)) { throw "Missing script: $initEnvScript" }
if (-not (Test-Path -LiteralPath $setCodenameScript)) { throw "Missing script: $setCodenameScript" }
if (-not (Test-Path -LiteralPath $setUserModeScript)) { throw "Missing script: $setUserModeScript" }

if ($null -eq $Mode -or $Mode.Trim() -eq "") {
  $resp = Read-Host "Developer mode? (non_technical/technical) [default: non_technical]"
  if ($null -eq $resp -or $resp.Trim() -eq "") {
    $Mode = "non_technical"
  } else {
    $Mode = $resp.Trim()
  }
}

if ($Mode -ne "non_technical" -and $Mode -ne "technical") {
  throw "Invalid -Mode '$Mode'. Use 'non_technical' or 'technical'."
}

if ($null -eq $Codename -or $Codename.Trim() -eq "") {
  $resp = Read-Host "Project codename? (optional; leave blank to keep Kenobi defaults)"
  if ($null -ne $resp) { $Codename = $resp }
}
if ($null -eq $Codename) { $Codename = "" }
$Codename = $Codename.Trim()

Write-Host ""
Write-Host "Init plan:"
Write-Host ("  - Init .env files: {0}" -f $initEnvScript)
Write-Host ("  - Set agent mode:  {0} -> {1}" -f ".kenobi/user_mode.txt (local)", $Mode)
if ($Codename -ne "") {
  Write-Host ("  - Set codename:    {0}" -f $Codename)
} else {
  Write-Host "  - Set codename:    (skip)"
}
Write-Host ""

if (-not $Force) {
  $resp2 = Read-Host "Proceed? (y/N)"
  if ($resp2.ToLowerInvariant() -ne "y") {
    Write-Host "Cancelled."
    exit 1
  }
}

& $initEnvScript -WhatIf:$WhatIfPreference
& $setUserModeScript -Mode $Mode -Force -WhatIf:$WhatIfPreference

if ($Codename -ne "") {
  & $setCodenameScript -Codename $Codename -Force -WhatIf:$WhatIfPreference
}
