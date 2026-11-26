<#
  benny mod - install.ps1
  Applies benny (ledger + memory wiring + tools) onto a clean opencode install.

  Run from a NORMAL PowerShell window (not inside opencode):
      cd C:\Users\Hp\git\opencode-rules
      .\mod\install.ps1

  Options:
      -NoDeps    skip "npm install" inside vision-mcp (you don't need the image MCP)
      -DryRun    show what would happen, touch nothing
#>
[CmdletBinding()]
param(
    [switch]$NoDeps,
    [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
$ModRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$Payload = Join-Path $ModRoot 'payload'
$Secrets = Join-Path $ModRoot 'secrets'
$Config  = Join-Path $HOME '.config\opencode'
$Share   = Join-Path $HOME '.local\share\opencode'
# test hook: point the installer at a sandbox instead of the real config
if ($env:BENNY_CONFIG_ROOT) { $Config = $env:BENNY_CONFIG_ROOT }
if ($env:BENNY_SHARE_ROOT)  { $Share  = $env:BENNY_SHARE_ROOT }
$stamp   = Get-Date -Format 'yyyyMMdd-HHmmss'
$Backup  = Join-Path $Config "_benny-backup-$stamp"
$script:warnCount = 0
$script:backedUp = @{}

function Step($m) { Write-Host ""; Write-Host $m -ForegroundColor Cyan }
function Ok($m)   { Write-Host "  [ok]   $m" -ForegroundColor Green }
function Warn($m) { Write-Host "  [warn] $m" -ForegroundColor Yellow; $script:warnCount++ }

function Backup-Path([string]$path) {
    if ($DryRun) { return }
    if (-not (Test-Path $path)) { return }
    $key = $path.ToLower()
    if ($script:backedUp.ContainsKey($key)) { return }
    $rel = $path.Substring($Config.Length).TrimStart('\')
    $dst = Join-Path $Backup $rel
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $dst) | Out-Null
    Copy-Item -Path $path -Destination $dst -Recurse -Force
    $script:backedUp[$key] = $true
}

# ---------------------------------------------------------------- 0. checks
Step "0. checks"
$opencode = Get-Command opencode -ErrorAction SilentlyContinue
if ($opencode) { Ok "opencode on PATH: $($opencode.Source)" }
else { Warn "opencode not found on PATH - install it first:  npm install -g @opencode/cli" }

if (-not (Test-Path $Payload)) { throw "payload folder missing: $Payload (run this from the repo checkout)" }
Ok "payload found: $Payload"

# ---------------------------------------------------------------- 0b. GENERATE fresh adapter from canonical
Step "0b. generate fresh adapter from canonical"
$GenScript = Join-Path $ModRoot '..\scripts\generate.mjs'
$GenOut = Join-Path $ModRoot '..\hosts\opencode\output'
if (-not (Test-Path $GenScript)) { throw "generator script missing: $GenScript" }
if (-not $DryRun) {
    $genResult = & node $GenScript opencode 2>&1
    if ($LASTEXITCODE -ne 0) { throw "generator failed: $genResult" }
    Ok "generated: $GenOut"
} else {
    Ok "(dry-run) would run generator"
}
if ($DryRun) { Write-Host "  [dry-run] no files will be changed" -ForegroundColor Magenta }

# ---------------------------------------------------------------- 1. dirs
Step "1. prepare target"
foreach ($d in @($Config, $Share, (Join-Path $Config 'benny'), (Join-Path $Config 'agents'), (Join-Path $Config 'plugins'), (Join-Path $Config 'vision-mcp'), (Join-Path $Config 'gaming'))) {
    if (-not $DryRun) { New-Item -ItemType Directory -Force -Path $d | Out-Null }
}
Ok "target: $Config"

# ---------------------------------------------------------------- 2. files
Step "2. copy GENERATED output -> config (existing files backed up first)"
$Generated = Join-Path $ModRoot '..\hosts\opencode\output'

# Files from generated output (fresh from canonical)
$genFileMap = @(
    @{ from = 'AGENTS.md';        to = 'AGENTS.md' },
    @{ from = 'opencode.jsonc';   to = 'opencode.jsonc' }
)
foreach ($f in $genFileMap) {
    $src = Join-Path $Generated $f.from
    $dst = Join-Path $Config $f.to
    if (-not (Test-Path $src)) { Warn "missing generated source, skipped: $src"; continue }
    Backup-Path $dst
    if (-not $DryRun) { Copy-Item -Path $src -Destination $dst -Force }
    Ok $f.to
}

# Static files still from payload (cli.json, dcp.jsonc)
$staticFileMap = @(
    @{ from = 'cli.json';         to = 'cli.json' },
    @{ from = 'dcp.jsonc';        to = 'dcp.jsonc' },
    @{ from = 'secrets.local.md'; to = 'secrets.local.md'; src = $Secrets },
    @{ from = 'service.json';     to = 'service.json';     src = $Secrets }
)
foreach ($f in $staticFileMap) {
    $srcDir = if ($f.src) { $f.src } else { $Payload }
    $src = Join-Path $srcDir $f.from
    $dst = Join-Path $Config $f.to
    if (-not (Test-Path $src)) { Warn "missing source, skipped: $src"; continue }
    Backup-Path $dst
    if (-not $DryRun) { Copy-Item -Path $src -Destination $dst -Force }
    Ok $f.to
}

# Subdirs: prefer generated, fall back to payload
foreach ($sub in @('benny', 'agents', 'plugins', 'vision-mcp', 'gaming', 'voice')) {
    $srcGen = Join-Path $Generated $sub
    $srcOld = Join-Path $Payload $sub
    if (Test-Path $srcGen) { $src = $srcGen; $srcLabel = 'generated' }
    elseif (Test-Path $srcOld) { $src = $srcOld; $srcLabel = 'payload' }
    else { Warn "missing $sub in both generated and payload, skipped"; continue }
    $dst = Join-Path $Config $sub
    Backup-Path $dst
    if (-not $DryRun) { Copy-Item -Path (Join-Path $src '*') -Destination $dst -Recurse -Force }
    Ok "$sub\ (from $srcLabel)"
}

# Legacy: the old discoverable command\ folder is replaced by private benny\commands.
$legacyCommands = Join-Path $Config 'command'
if (Test-Path $legacyCommands) {
    Backup-Path $legacyCommands
    if (-not $DryRun) { Remove-Item -Path $legacyCommands -Recurse -Force }
    Ok 'legacy command\ removed (backed up)'
}

# ---------------------------------------------------------------- 3. resolve placeholders + inject secrets
Step "3. resolve placeholders + inject secrets"
$jsonc = Join-Path $Config 'opencode.jsonc'
$keyFile = Join-Path $Secrets 'nvidia-api-key.txt'
$repoRoot = (Resolve-Path (Join-Path $ModRoot '..')).Path
$configPath = $Config.Replace('\', '/')
$sharePath = $Share.Replace('\', '/')
$repoPath = $repoRoot.Replace('\', '/')
if (Test-Path $jsonc) {
    $txt = Get-Content $jsonc -Raw
    $txt = $txt.Replace('${OPENCODE_CONFIG_DIR}', $configPath)
    $txt = $txt.Replace('${OPENCODE_SHARE_DIR}', $sharePath)
    $txt = $txt.Replace('${BENNY_ROOT}', $repoPath)
    if (Test-Path $keyFile) {
        $key = (Get-Content $keyFile -Raw).Trim()
        $txt = $txt.Replace('__NVIDIA_API_KEY__', $key)
        $txt = $txt.Replace('${NVIDIA_API_KEY}', $key)
        Ok "placeholders resolved + NVIDIA key injected"
    } else {
        Warn "secrets\nvidia-api-key.txt missing - NVIDIA_API_KEY placeholder left; set it yourself or 'opencode auth login'"
        Ok "path placeholders resolved"
    }
    if (-not $DryRun) {
        [System.IO.File]::WriteAllText($jsonc, $txt, (New-Object System.Text.UTF8Encoding($false)))
    }
} else {
    Warn "opencode.jsonc not found at $jsonc"
}

# TUI-only launcher plugin is registered in cli.json; merge, never replace user settings.
$cliSource = Join-Path $Payload 'cli.json'
$cliTarget = Join-Path $Config 'cli.json'
if (Test-Path $cliSource) {
    try {
        $cliAddon = Get-Content $cliSource -Raw -Encoding UTF8 | ConvertFrom-Json
        $cliLive = if (Test-Path $cliTarget) { Get-Content $cliTarget -Raw -Encoding UTF8 | ConvertFrom-Json } else { [pscustomobject]@{} }
        $cliMap = @{}
        foreach ($property in $cliLive.PSObject.Properties) { $cliMap[$property.Name] = $property.Value }
        $cliPlugins = @()
        if ($cliMap.ContainsKey('plugins') -and $cliMap['plugins']) { $cliPlugins = @($cliMap['plugins']) }
        foreach ($plugin in @($cliAddon.plugins)) {
            if ($cliPlugins -notcontains $plugin) { $cliPlugins += $plugin }
        }
        $cliMap['plugins'] = $cliPlugins
        if (-not $DryRun) {
            $cliJson = $cliMap | ConvertTo-Json -Depth 20
            [System.IO.File]::WriteAllText($cliTarget, $cliJson, (New-Object System.Text.UTF8Encoding($false)))
        }
        Ok 'cli.json: benny launcher registered'
    } catch {
        Warn "cli.json merge failed: $_"
    }
}

# ---------------------------------------------------------------- 4. creds
Step "4. restore credentials (skip re-login)"
foreach ($name in @('auth.json', 'mcp-auth.json')) {
    $src = Join-Path $Secrets $name
    $dst = Join-Path $Share $name
    if (-not (Test-Path $src)) { Warn "$name not in secrets - you will log in normally"; continue }
    if (-not $DryRun) { Copy-Item -Path $src -Destination $dst -Force }
    Ok "$name restored"
}

# ---------------------------------------------------------------- 5. deps
Step "5. vision-mcp dependencies"
$vm = Join-Path $Config 'vision-mcp'
if ($NoDeps) {
    Warn "skipped (-NoDeps) - the vision MCP will not start until you run npm install there"
} elseif (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
    Warn "npm not found on PATH - skipped"
} else {
    if (-not $DryRun) {
        Push-Location $vm
        try { & npm install --no-audit --no-fund 2>&1 | Out-Null } finally { Pop-Location }
        if ($LASTEXITCODE -eq 0) { Ok "npm install done in vision-mcp" } else { Warn "npm install returned $LASTEXITCODE" }
    } else { Ok "(dry-run) would npm install in vision-mcp" }
}

# ---------------------------------------------------------------- 6. verify
Step "6. verify"
$checks = @(
    @{ label = 'AGENTS.md';   path = (Join-Path $Config 'AGENTS.md') },
    @{ label = 'cli.json';    path = (Join-Path $Config 'cli.json') },
    @{ label = 'opencode.jsonc'; path = $jsonc },
    @{ label = 'benny\';      path = (Join-Path $Config 'benny') },
    @{ label = 'benny\launcher\tui.ts'; path = (Join-Path $Config 'benny/launcher/tui.ts') },
    @{ label = 'agents\';     path = (Join-Path $Config 'agents') },
    @{ label = 'plugins\';    path = (Join-Path $Config 'plugins') },
    @{ label = 'memory\index.md'; path = (Join-Path $ModRoot '..\memory\index.md') }
)
foreach ($c in $checks) {
    if (Test-Path $c.path) { Ok $c.label } else { Warn "$($c.label) MISSING" }
}
try {
    $txt = Get-Content (Join-Path $Config 'AGENTS.md') -Raw -Encoding UTF8
    if ($txt -match [char]0xFFFD) { Warn "AGENTS.md has replacement chars - encoding may be damaged" }
    else { Ok "AGENTS.md reads clean (UTF-8)" }
} catch { Warn "could not read AGENTS.md: $_" }

# ---------------------------------------------------------------- done
Write-Host ""
if ($script:warnCount -eq 0) { Write-Host "benny applied clean. Restart opencode." -ForegroundColor Green }
else { Write-Host "benny applied with $script:warnCount warning(s) above. Restart opencode." -ForegroundColor Yellow }
if (Test-Path $Backup) { Write-Host "pre-install backup: $Backup" }
Write-Host ""
Write-Host "Verify in a fresh opencode session:" -ForegroundColor Cyan
Write-Host "  tools:    rooms_list, room_walkin, push_git, sys_status"
Write-Host "  commands: /benny  -> type, autocomplete, pick from the 12 private commands"
Write-Host "  mcp:      cloudflare, cloudflare-docs, vision, pollinations"
Write-Host "  ledger:   benny answers as benny (greet + three doors on an empty open)"
