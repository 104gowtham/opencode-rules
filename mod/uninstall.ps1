<#
  benny mod - uninstall.ps1
  Takes benny back OUT of opencode, leaving opencode itself installed and working.

  Run from a NORMAL PowerShell window:
      cd C:\Users\Hp\git\opencode-rules
      .\mod\uninstall.ps1

  Options:
      -KeepSecrets   leave secrets.local.md + service.json in the config dir
      -DryRun        show what would be removed, delete nothing

  This does NOT touch:
      ~/.local/share/opencode/  (auth.json, mcp-auth.json, the session DB)
      the opencode binary itself
#>
[CmdletBinding()]
param(
    [switch]$KeepSecrets,
    [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
$ModRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$Config  = Join-Path $HOME '.config\opencode'
# test hook: matches install.ps1
if ($env:BENNY_CONFIG_ROOT) { $Config = $env:BENNY_CONFIG_ROOT }

function Step($m) { Write-Host ""; Write-Host $m -ForegroundColor Cyan }
function Ok($m)   { Write-Host "  [removed] $m" -ForegroundColor Green }
function SkipF($m)     { Write-Host "  [skip]    $m" -ForegroundColor DarkGray }

$paths = @(
    'AGENTS.md',
    'cli.json',
    'opencode.jsonc',
    'command',
    'agents',
    'plugins',
    'vision-mcp'
)
if (-not $KeepSecrets) { $paths += @('secrets.local.md', 'service.json') }

Step "removing benny from $Config"
if ($DryRun) { Write-Host "  [dry-run] nothing will be deleted" -ForegroundColor Magenta }

foreach ($rel in $paths) {
    $p = Join-Path $Config $rel
    if (-not (Test-Path $p)) { SkipF $rel; continue }
    if ($DryRun) { Ok $rel; continue }
    Remove-Item -Path $p -Recurse -Force
    Ok $rel
}

# stray backups my sessions left in the config dir
foreach ($junk in @('AGENTS.md.bak-before-shelffix')) {
    $p = Join-Path $Config $junk
    if (Test-Path $p) {
        if (-not $DryRun) { Remove-Item $p -Force }
        Ok "$junk (stray backup)"
    }
}

Write-Host ""
Write-Host "benny removed. opencode is untouched - restart it and you get stock opencode." -ForegroundColor Green
Write-Host "The memory ledger stays safe in: $ModRoot\.." -ForegroundColor Green
