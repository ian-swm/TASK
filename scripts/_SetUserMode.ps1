<#
.SYNOPSIS
  Sets the Kenobi agent "user mode" (non_technical vs technical).

.DESCRIPTION
  This updates a dedicated per-developer (gitignored) file that contains no secrets:
    `.kenobi/user_mode.txt`

  The file content is a single token:
    non_technical|technical

  Default behavior remains non_technical unless you switch it.

.PARAMETER Mode
  Either `non_technical` (default guardrails) or `technical` (looser guardrails).

.PARAMETER Force
  Disables the interactive confirmation prompt.

.EXAMPLE
  .\_SetUserMode.ps1 -Mode technical
#>
[CmdletBinding(SupportsShouldProcess = $true)]
param(
  [Parameter(Mandatory = $true)]
  [ValidateSet("non_technical", "technical")]
  [string]$Mode,

  [switch]$Force
)

$ErrorActionPreference = "Stop"

function Normalize-Newlines([string]$text) {
  return ($text -replace "`r?`n", "`r`n")
}

function Get-Text([string]$path) {
  if (-not (Test-Path -LiteralPath $path)) { throw "File not found: $path" }
  return Get-Content -LiteralPath $path -Raw -Encoding utf8
}

function Get-TextOrEmpty([string]$path) {
  if (-not (Test-Path -LiteralPath $path)) { return "" }
  return Get-Content -LiteralPath $path -Raw -Encoding utf8
}

function Set-Text([string]$path, [string]$text) {
  $old = $null
  if (Test-Path -LiteralPath $path) {
    $old = Get-Text $path
    if ($old -ceq $text) { return $false }
  }
  if (-not $PSCmdlet.ShouldProcess($path, "Update contents")) { return $false }

  # Write UTF-8 without BOM and without an implicit trailing newline.
  $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
  [System.IO.File]::WriteAllText($path, $text, $utf8NoBom)
  return $true
}

$here = Resolve-Path $PSScriptRoot
$root = Resolve-Path (Join-Path $here "..")
$kenobiDir = Join-Path $root ".kenobi"
$modePath = Join-Path $kenobiDir "user_mode.txt"

$modeCanonical = $Mode.Trim().ToLowerInvariant()
if ($modeCanonical -ne "non_technical" -and $modeCanonical -ne "technical") {
  throw "Invalid -Mode '$Mode'. Use 'non_technical' or 'technical'."
}

if (-not (Test-Path -LiteralPath $kenobiDir)) {
  if ($PSCmdlet.ShouldProcess($kenobiDir, "Create directory")) {
    New-Item -ItemType Directory -Path $kenobiDir -Force | Out-Null
  }
}

$currentRaw = (Get-TextOrEmpty $modePath)
$currentTrimmed = (($currentRaw -replace "^\uFEFF", "")).Trim()
$currentShown = $currentTrimmed
if ($currentShown -eq "") { $currentShown = "(unset; defaults to non_technical)" }

$nextText = $modeCanonical

$currentCanonical = $currentTrimmed.ToLowerInvariant()
if ($currentTrimmed -ne "" -and $currentCanonical -ne "non_technical" -and $currentCanonical -ne "technical") {
  $currentShown = "$currentTrimmed (invalid)"
}

if ((Test-Path -LiteralPath $modePath) -and $currentCanonical -ceq $modeCanonical) {
  Write-Host ""
  Write-Host "No changes needed."
  Write-Host ("Mode is already: {0}" -f $modeCanonical)
  exit 0
}

Write-Host ""
Write-Host "Set Kenobi agent user mode:"
Write-Host ("  {0} -> {1}" -f $currentShown, $modeCanonical)
Write-Host ""

if (-not $Force) {
  $resp = Read-Host "Proceed? (y/N)"
  if ($resp.ToLowerInvariant() -ne "y") {
    Write-Host "Cancelled."
    exit 1
  }
}

$changedFiles = New-Object System.Collections.Generic.List[string]
if (Set-Text $modePath $nextText) { $changedFiles.Add($modePath) | Out-Null }

Write-Host ""
Write-Host "Done."
Write-Host ""
Write-Host "Files updated:"
if ($changedFiles.Count -eq 0) {
  Write-Host "  (none)"
} else {
  foreach ($f in $changedFiles) {
    Write-Host ("  - {0}" -f $f)
  }
}
