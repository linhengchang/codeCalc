$ErrorActionPreference = 'Stop'

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RootDir = Split-Path -Parent $ScriptDir
$CodeCalcHome = Join-Path $env:USERPROFILE ".codecalc"
$BinDir = Join-Path $CodeCalcHome "bin"
$HooksDir = Join-Path $CodeCalcHome "hooks"
$LibDir = Join-Path $CodeCalcHome "lib"
$ConfigFile = Join-Path $CodeCalcHome "config.json"
$ManifestFile = Join-Path $CodeCalcHome "install-manifest.json"
$ExampleConfig = Join-Path $RootDir "config\codecalc.example.json"
$RepoPath = (Get-Location).Path
$ServerUrl = ""

param(
    [string]$server = "",
    [string]$repo = "",
    [switch]$NoAiHooks,
    [switch]$Force
)

if ($server) { $ServerUrl = $server }
if ($repo) { $RepoPath = $repo }

if (-not (Test-Path (Join-Path $RepoPath ".git"))) {
    Write-Host "Target repo does not contain .git: $RepoPath" -ForegroundColor Red
    exit 1
}

try { & node --version | Out-Null } catch { Write-Host "node is required" -ForegroundColor Red; exit 1 }
try { & sqlite3 --version | Out-Null } catch { Write-Host "sqlite3 is required" -ForegroundColor Red; exit 1 }

New-Item -ItemType Directory -Force -Path $BinDir | Out-Null
New-Item -ItemType Directory -Force -Path $HooksDir | Out-Null
New-Item -ItemType Directory -Force -Path $LibDir | Out-Null

Copy-Item (Join-Path $ScriptDir "bin\*") $BinDir -Recurse -Force
Copy-Item (Join-Path $ScriptDir "hooks\*") $HooksDir -Recurse -Force
Copy-Item (Join-Path $ScriptDir "lib\*") $LibDir -Recurse -Force

if (-not (Test-Path $ConfigFile)) {
    Copy-Item $ExampleConfig $ConfigFile -Force
}

if ($ServerUrl) {
    $nodeScript = @"
const fs = require('fs');
const file = process.env.CODECALC_CONFIG_FILE;
const data = JSON.parse(fs.readFileSync(file, 'utf8'));
data.serverUrl = process.env.CODECALC_SERVER_URL;
fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8');
"@
    $env:CODECALC_CONFIG_FILE = $ConfigFile
    $env:CODECALC_SERVER_URL = $ServerUrl
    & node -e $nodeScript
}

$CommitMsgHook = Join-Path $RepoPath ".git\hooks\commit-msg"
$HookBlock = @"
# CODECALC_HOOK_BEGIN
node "$env:USERPROFILE\.codecalc\hooks\git-commit-msg.js" %*
# CODECALC_HOOK_END
"@

if (-not (Test-Path $CommitMsgHook)) {
    Set-Content -Path $CommitMsgHook -Value $HookBlock
} else {
    $existing = Get-Content $CommitMsgHook -Raw
    if ($existing -match "CODECALC_HOOK_BEGIN") {
        if (-not $Force) {
            Write-Host "CodeCalc hook block already exists in $CommitMsgHook"
        }
    } elseif ($existing -notmatch "CODECALC_HOOK_BEGIN") {
        Add-Content -Path $CommitMsgHook -Value "`r`n$HookBlock"
    }
}

if (-not $NoAiHooks) {
    $ClaudeDir = Join-Path $env:USERPROFILE ".claude"
    New-Item -ItemType Directory -Force -Path $ClaudeDir | Out-Null
    $ClaudeSettings = Join-Path $ClaudeDir "settings.json"
    if (-not (Test-Path $ClaudeSettings)) { Set-Content -Path $ClaudeSettings -Value "{}" }
    $nodeScript = @"
const fs = require('fs');
const file = process.env.CODECALC_TARGET_FILE;
const data = JSON.parse(fs.readFileSync(file, 'utf8'));
data.hooks = data.hooks || {};
data.hooks.PostToolUse = data.hooks.PostToolUse || [];
const target = {
  matcher: 'Edit|Write|MultiEdit|WriteFile',
  command: 'node ' + process.env.USERPROFILE + '\\\\.codecalc\\\\hooks\\\\ai-post-edit.js'
};
if (!data.hooks.PostToolUse.some((item) => item && item.command === target.command)) {
  data.hooks.PostToolUse.push(target);
}
fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8');
"@
    $env:CODECALC_TARGET_FILE = $ClaudeSettings
    & node -e $nodeScript

    $CursorDir = Join-Path $env:USERPROFILE ".cursor"
    New-Item -ItemType Directory -Force -Path $CursorDir | Out-Null
    $CursorHooks = Join-Path $CursorDir "hooks.json"
    if (-not (Test-Path $CursorHooks)) { Set-Content -Path $CursorHooks -Value "{}" }
    $nodeScript = @"
const fs = require('fs');
const file = process.env.CODECALC_TARGET_FILE;
const data = JSON.parse(fs.readFileSync(file, 'utf8'));
data.hooks = data.hooks || {};
data.hooks.postToolUse = data.hooks.postToolUse || [];
const target = {
  tools: ['Edit', 'Write'],
  command: 'node ' + process.env.USERPROFILE + '\\\\.codecalc\\\\hooks\\\\ai-post-edit.js'
};
if (!data.hooks.postToolUse.some((item) => item && item.command === target.command)) {
  data.hooks.postToolUse.push(target);
}
fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8');
"@
    $env:CODECALC_TARGET_FILE = $CursorHooks
    & node -e $nodeScript

    $CodexDir = Join-Path $env:USERPROFILE ".codex"
    New-Item -ItemType Directory -Force -Path $CodexDir | Out-Null
    $CodexConfig = Join-Path $CodexDir "config.toml"
    if (-not (Test-Path $CodexConfig)) { Set-Content -Path $CodexConfig -Value "" }
    $nodeScript = @"
const fs = require('fs');
const file = process.env.CODECALC_TARGET_FILE;
const hookCommand = 'node ' + process.env.USERPROFILE.replace(/\\\\/g, '/') + '/.codecalc/hooks/ai-post-edit.js';
let content = fs.readFileSync(file, 'utf8');
if (content.indexOf('ai-post-edit.js') < 0) {
  const block = '\n[hooks]\n[hooks.PostToolUse]\nmatcher = ''Edit|Write|MultiEdit|WriteFile|apply_patch''\ncommand = "' + hookCommand.replace(/"/g, '\\"') + '"\n';
  fs.writeFileSync(file, content.replace(/\s*$/, '') + block, 'utf8');
}
"@
    $env:CODECALC_TARGET_FILE = $CodexConfig
    & node -e $nodeScript
}

$manifest = @{
    version = 1
    installedAt = (Get-Date).ToString("o")
    updatedAt = (Get-Date).ToString("o")
    repos = @(@{
        repoPath = $RepoPath
        hookFile = $CommitMsgHook
        installedAt = (Get-Date).ToString("o")
    })
    files = @($BinDir, $HooksDir, $LibDir)
    configPath = $ConfigFile
    aiHookTargets = @(
        (Join-Path $env:USERPROFILE ".claude\settings.json"),
        (Join-Path $env:USERPROFILE ".cursor\hooks.json"),
        (Join-Path $env:USERPROFILE ".codex\config.toml")
    )
}
$manifest | ConvertTo-Json -Depth 5 | Set-Content -Path $ManifestFile

Write-Host "CodeCalc installed" -ForegroundColor Green
Write-Host "  Home: $CodeCalcHome"
Write-Host "  Repo hook installed: $CommitMsgHook"
if ($ServerUrl) { Write-Host "  Server URL: $ServerUrl" }
