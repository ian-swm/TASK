[CmdletBinding(SupportsShouldProcess = $true)]
param(
    [string]$SourcePath = "",
    [string]$DestinationPath = "",
    [string]$RemoteUrl,
    [switch]$RemoveSource
)

$ErrorActionPreference = "Stop"

if ([string]::IsNullOrWhiteSpace($SourcePath)) {
    $SourcePath = Join-Path $PSScriptRoot "swm_kenobi"
}

if ([string]::IsNullOrWhiteSpace($DestinationPath)) {
    $DestinationPath = $PSScriptRoot
}

function Require-Path {
    param(
        [string]$Path,
        [string]$Description
    )

    if (-not (Test-Path -LiteralPath $Path)) {
        throw "$Description not found: $Path"
    }
}

function Copy-TemplateContent {
    param(
        [string]$From,
        [string]$To
    )

    $items = Get-ChildItem -LiteralPath $From -Force
    foreach ($item in $items) {
        if ($item.Name -eq ".git") {
            continue
        }

        $target = Join-Path $To $item.Name
        if ($PSCmdlet.ShouldProcess($target, "Copy $($item.FullName)")) {
            Copy-Item -LiteralPath $item.FullName -Destination $target -Recurse -Force
        }
    }
}

function Ensure-IgnoredBackup {
    param(
        [string]$RepoRoot,
        [string]$BackupFolderName
    )

    if ($RemoveSource) {
        return
    }

    $gitignorePath = Join-Path $RepoRoot ".gitignore"
    $entry = "$BackupFolderName/"
    $content = @()

    if (Test-Path -LiteralPath $gitignorePath) {
        $content = Get-Content -LiteralPath $gitignorePath
        if ($content -contains $entry) {
            return
        }
    }

    $append = @(
        "",
        "# Preserve the original Kenobi template clone as a local backup.",
        $entry
    )

    if ($PSCmdlet.ShouldProcess($gitignorePath, "Add backup ignore entry")) {
        Add-Content -LiteralPath $gitignorePath -Value $append
    }
}

function Initialize-GitRepo {
    param(
        [string]$RepoRoot,
        [string]$RemoteUrl
    )

    if (Test-Path -LiteralPath (Join-Path $RepoRoot ".git")) {
        Write-Host "Skipping git init because $RepoRoot already contains a .git directory."
        return
    }

    if ($PSCmdlet.ShouldProcess($RepoRoot, "Initialize new git repository")) {
        git -C $RepoRoot init -b main | Out-Null
    }

    if (-not [string]::IsNullOrWhiteSpace($RemoteUrl)) {
        if ($PSCmdlet.ShouldProcess($RepoRoot, "Add origin remote")) {
            git -C $RepoRoot remote add origin $RemoteUrl
        }
    }
}

Require-Path -Path $SourcePath -Description "Source repository"
Require-Path -Path $DestinationPath -Description "Destination path"

$resolvedSource = Resolve-Path -LiteralPath $SourcePath
$resolvedDestination = Resolve-Path -LiteralPath $DestinationPath

Require-Path -Path (Join-Path $resolvedSource ".git") -Description "Source .git directory"

if ($resolvedSource.Path -eq $resolvedDestination.Path) {
    throw "Destination path must be different from the source repository path."
}

Copy-TemplateContent -From $resolvedSource -To $resolvedDestination
Ensure-IgnoredBackup -RepoRoot $resolvedDestination -BackupFolderName ([System.IO.Path]::GetFileName($resolvedSource))
Initialize-GitRepo -RepoRoot $resolvedDestination -RemoteUrl $RemoteUrl

if ($RemoveSource) {
    if ($PSCmdlet.ShouldProcess($resolvedSource, "Remove original template clone")) {
        Remove-Item -LiteralPath $resolvedSource -Recurse -Force
    }
}

Write-Host ""
Write-Host "Migration complete."
Write-Host "Next steps:"
Write-Host "  1. cd `"$resolvedDestination`""
Write-Host "  2. git status"
Write-Host "  3. git add ."
Write-Host "  4. git commit -m `"Initial TASK commit`""
if (-not [string]::IsNullOrWhiteSpace($RemoteUrl)) {
    Write-Host "  5. git push -u origin main"
} else {
    Write-Host "  5. git remote add origin <your-new-repo-url>"
    Write-Host "  6. git push -u origin main"
}
