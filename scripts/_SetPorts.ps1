<#
.SYNOPSIS
  Updates the default frontend + backend ports in this repo.

.DESCRIPTION
  - Backend port is stored in `backend/config.ini` under `[api] port = ...`
  - Frontend port is stored in `frontend/vite.config.ts` under `server.port`
  - Frontend proxy targets are updated to match the backend port.

  Default usage is "increment mode":
    `.\_SetPorts.ps1 7`
  which will increment both ports by 7.

.PARAMETER Increment
  Integer increment applied to BOTH ports (frontend + backend).

.PARAMETER FrontendPort
  Sets the frontend port explicitly (overrides increment mode for frontend).

.PARAMETER BackendPort
  Sets the backend port explicitly (overrides increment mode for backend).

.PARAMETER SkipDocs
  Skips updating docs files (READMEs/START_HERE/AGENTS) that reference ports.

.PARAMETER Force
  Disables the interactive confirmation prompt.

.EXAMPLE
  # Increment both frontend + backend ports by 7
  .\_SetPorts.ps1 7

.EXAMPLE
  # Set ports explicitly
  .\_SetPorts.ps1 -FrontendPort 40121 -BackendPort 50021

.EXAMPLE
  # Only change backend port (frontend proxy will still be updated)
  .\_SetPorts.ps1 -BackendPort 50021
#>
[CmdletBinding(SupportsShouldProcess = $true)]
param(
  [Parameter(Position = 0)]
  [int]$Increment,

  [int]$FrontendPort,
  [int]$BackendPort,

  [switch]$SkipDocs,
  [switch]$Force
)

$ErrorActionPreference = "Stop"

function Assert-Port([string]$name, [int]$port) {
  if ($port -lt 1 -or $port -gt 65535) {
    throw "$name must be between 1 and 65535. Got: $port"
  }
}

function Get-Text([string]$path) {
  if (-not (Test-Path $path)) {
    throw "File not found: $path"
  }
  return Get-Content -LiteralPath $path -Raw -Encoding utf8
}

function Set-Text([string]$path, [string]$text) {
  $old = Get-Text $path
  if ($old -ceq $text) {
    return $false
  }

  if ($PSCmdlet.ShouldProcess($path, "Update contents")) {
    Set-Content -LiteralPath $path -Value $text -Encoding utf8
  }
  return $true
}

function Get-IniApiPort([string]$iniText) {
  $inApi = $false
  foreach ($line in ($iniText -split "`r?`n")) {
    if ($line -match '^\s*\[api\]\s*$') { $inApi = $true; continue }
    if ($line -match '^\s*\[.*\]\s*$') { $inApi = $false; continue }
    if ($inApi -and $line -match '^\s*port\s*=\s*(\d+)\s*$') { return [int]$Matches[1] }
  }
  return $null
}

function Set-IniApiPort([string]$iniText, [int]$newPort) {
  $lines = $iniText -split "`r?`n"
  $inApi = $false
  $changed = $false
  $foundApi = $false
  $wrotePort = $false

  for ($i = 0; $i -lt $lines.Length; $i++) {
    $line = $lines[$i]

    if ($line -match '^\s*\[api\]\s*$') {
      $inApi = $true
      $foundApi = $true
      continue
    }
    if ($line -match '^\s*\[.*\]\s*$') {
      if ($inApi -and -not $wrotePort) {
        $lines = $lines[0..($i-1)] + @("port = $newPort") + $lines[$i..($lines.Length-1)]
        $changed = $true
        $wrotePort = $true
        $i++
      }
      $inApi = $false
      continue
    }

    if ($inApi -and $line -match '^\s*port\s*=\s*\d+\s*$') {
      $lines[$i] = "port = $newPort"
      $changed = $true
      $wrotePort = $true
    }
  }

  if ($foundApi -and -not $wrotePort) {
    $lines += "port = $newPort"
    $changed = $true
  }

  if (-not $foundApi) {
    $lines += ""
    $lines += "[api]"
    $lines += "port = $newPort"
    $changed = $true
  }

  return @{
    changed = $changed
    text = ($lines -join "`r`n")
  }
}

function Get-ViteFrontendPort([string]$viteText) {
  if ($viteText -match '(?m)^\s*port:\s*(\d+)\s*,\s*$') {
    return [int]$Matches[1]
  }
  return $null
}

function Set-ViteFrontendPort([string]$viteText, [int]$newPort) {
  $out = $viteText -replace '(?m)^(?<p>\s*port:\s*)\d+(?<s>\s*,\s*)$', "`${p}$newPort`${s}"
  return $out
}

function Set-ViteProxyBackendPort([string]$viteText, [int]$newBackendPort) {
  return $viteText -replace 'http://127\.0\.0\.1:\d+', "http://127.0.0.1:$newBackendPort"
}

function Get-PackagePreviewPort([string]$pkgText) {
  if ($pkgText -match '"preview"\s*:\s*"[^"]*--port\s+(\d+)[^"]*"') {
    return [int]$Matches[1]
  }
  return $null
}

function Set-PackagePreviewPort([string]$pkgText, [int]$newPort) {
  return $pkgText -replace '(?m)("preview"\s*:\s*"[^"]*--port\s+)\d+([^"]*")', "`${1}$newPort`${2}"
}

function Replace-PortInDocs([string]$text, [int]$oldPort, [int]$newPort) {
  if ($oldPort -eq $newPort) { return $text }
  return $text -replace ":(?:$oldPort)\b", ":$newPort"
}

$here = Resolve-Path $PSScriptRoot
$root = Resolve-Path (Join-Path $here "..")

$backendConfigPath = Join-Path $root "backend/config.ini"
$frontendVitePath = Join-Path $root "frontend/vite.config.ts"
$frontendPkgPath = Join-Path $root "frontend/package.json"

$backendConfig = Get-Text $backendConfigPath
$frontendVite = Get-Text $frontendVitePath
$frontendPkg = Get-Text $frontendPkgPath

$currentBackendPort = Get-IniApiPort $backendConfig
$currentFrontendPort = Get-ViteFrontendPort $frontendVite
$currentPreviewPort = Get-PackagePreviewPort $frontendPkg

if ($null -eq $currentBackendPort) { throw "Could not detect backend port in $backendConfigPath" }
if ($null -eq $currentFrontendPort) { throw "Could not detect frontend port in $frontendVitePath" }
if ($null -eq $currentPreviewPort) { throw "Could not detect preview port in $frontendPkgPath" }

if (-not $PSBoundParameters.ContainsKey("Increment") -and
    -not $PSBoundParameters.ContainsKey("FrontendPort") -and
    -not $PSBoundParameters.ContainsKey("BackendPort")) {
  throw "Provide an increment (positional int) and/or -FrontendPort / -BackendPort. Example: .\\_SetPorts.ps1 7"
}

$targetFrontendPort = $currentFrontendPort
$targetBackendPort = $currentBackendPort

if ($PSBoundParameters.ContainsKey("Increment")) {
  $targetFrontendPort = $currentFrontendPort + $Increment
  $targetBackendPort = $currentBackendPort + $Increment
}

if ($PSBoundParameters.ContainsKey("FrontendPort")) { $targetFrontendPort = $FrontendPort }
if ($PSBoundParameters.ContainsKey("BackendPort")) { $targetBackendPort = $BackendPort }

Assert-Port "FrontendPort" $targetFrontendPort
Assert-Port "BackendPort" $targetBackendPort

if (-not $Force) {
  Write-Host ""
  Write-Host "Current ports:"
  Write-Host ("  Frontend: {0} (dev), {1} (preview)" -f $currentFrontendPort, $currentPreviewPort)
  Write-Host ("  Backend:  {0}" -f $currentBackendPort)
  Write-Host ""
  Write-Host "New ports:"
  Write-Host ("  Frontend: {0} (dev + preview)" -f $targetFrontendPort)
  Write-Host ("  Backend:  {0}" -f $targetBackendPort)
  Write-Host ""

  $resp = Read-Host "Proceed? (y/N)"
  if ($resp.ToLowerInvariant() -ne "y") {
    Write-Host "Cancelled."
    exit 1
  }
}

$changedFiles = New-Object System.Collections.Generic.List[string]

# backend/config.ini
$backendUpdate = Set-IniApiPort $backendConfig $targetBackendPort
if ($backendUpdate.changed) {
  if (Set-Text $backendConfigPath $backendUpdate.text) { $changedFiles.Add($backendConfigPath) | Out-Null }
}

# frontend/vite.config.ts
$viteNext = Set-ViteFrontendPort -viteText $frontendVite -newPort $targetFrontendPort
$viteNext = Set-ViteProxyBackendPort -viteText $viteNext -newBackendPort $targetBackendPort
if (Set-Text $frontendVitePath $viteNext) { $changedFiles.Add($frontendVitePath) | Out-Null }

# frontend/package.json (preview port)
$pkgNext = Set-PackagePreviewPort -pkgText $frontendPkg -newPort $targetFrontendPort
if (Set-Text $frontendPkgPath $pkgNext) { $changedFiles.Add($frontendPkgPath) | Out-Null }

if (-not $SkipDocs) {
  $docPaths = @(
    (Join-Path $root "README.md"),
    (Join-Path $root "START_HERE.md"),
    (Join-Path $root "AGENTS.md"),
    (Join-Path $root "frontend/README.md"),
    (Join-Path $root "backend/README.md")
  ) | Where-Object { Test-Path $_ }

  foreach ($p in $docPaths) {
    $t = Get-Text $p
    $t2 = $t
    $t2 = Replace-PortInDocs -text $t2 -oldPort $currentFrontendPort -newPort $targetFrontendPort
    $t2 = Replace-PortInDocs -text $t2 -oldPort $currentBackendPort -newPort $targetBackendPort
    if (Set-Text $p $t2) { $changedFiles.Add($p) | Out-Null }
  }
}

Write-Host ""
Write-Host "Done."
Write-Host ("Frontend port: {0} -> {1}" -f $currentFrontendPort, $targetFrontendPort)
Write-Host ("Backend port:  {0} -> {1}" -f $currentBackendPort, $targetBackendPort)
Write-Host ""
Write-Host "Files updated:"
if ($changedFiles.Count -eq 0) {
  Write-Host "  (none)"
} else {
  foreach ($f in $changedFiles) {
    Write-Host ("  - {0}" -f $f)
  }
}
