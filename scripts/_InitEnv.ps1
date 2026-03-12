<#
.SYNOPSIS
  Creates local .env files from tracked .env.example templates.

.DESCRIPTION
  Copies:
  - backend/.env.example -> backend/.env
  - frontend/.env.example -> frontend/.env

  Existing target files are left unchanged unless -Force is provided.

.PARAMETER Force
  Overwrite existing .env files from .env.example.

.EXAMPLE
  .\_InitEnv.ps1

.EXAMPLE
  .\_InitEnv.ps1 -Force
#>
[CmdletBinding(SupportsShouldProcess = $true)]
param(
  [switch]$Force
)

$ErrorActionPreference = "Stop"

$here = Resolve-Path $PSScriptRoot
$root = Resolve-Path (Join-Path $here "..")

$pairs = @(
  @{
    Example = Join-Path $root "backend/.env.example"
    Target  = Join-Path $root "backend/.env"
  },
  @{
    Example = Join-Path $root "frontend/.env.example"
    Target  = Join-Path $root "frontend/.env"
  }
)

$created = New-Object System.Collections.Generic.List[string]
$skipped = New-Object System.Collections.Generic.List[string]

foreach ($pair in $pairs) {
  $examplePath = $pair.Example
  $targetPath = $pair.Target

  if (-not (Test-Path -LiteralPath $examplePath)) {
    throw "Example file not found: $examplePath"
  }

  if ((Test-Path -LiteralPath $targetPath) -and -not $Force) {
    $skipped.Add($targetPath) | Out-Null
    continue
  }

  if ($PSCmdlet.ShouldProcess($targetPath, "Copy from $examplePath")) {
    Copy-Item -LiteralPath $examplePath -Destination $targetPath -Force:$Force
    $created.Add($targetPath) | Out-Null
  }
}

Write-Host ""
Write-Host "Done."
Write-Host ""
Write-Host "Created/updated:"
if ($created.Count -eq 0) {
  Write-Host "  (none)"
} else {
  foreach ($p in $created) {
    Write-Host ("  - {0}" -f $p)
  }
}
Write-Host ""
Write-Host "Skipped (already exists):"
if ($skipped.Count -eq 0) {
  Write-Host "  (none)"
} else {
  foreach ($p in $skipped) {
    Write-Host ("  - {0}" -f $p)
  }
}
