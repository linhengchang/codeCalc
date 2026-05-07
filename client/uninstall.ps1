$ErrorActionPreference = 'Stop'

param(
    [string]$repo = "",
    [switch]$Purge
)

$CodeCalcHome = Join-Path $env:USERPROFILE ".codecalc"
$ManifestFile = Join-Path $CodeCalcHome "install-manifest.json"

function Remove-CodeCalcBlock {
    param([string]$Path)
    if (-not (Test-Path $Path)) { return }
    $content = Get-Content $Path -Raw
    $next = [regex]::Replace($content, "(?ms)\r?\n?# CODECALC_HOOK_BEGIN.*?# CODECALC_HOOK_END\r?\n?", "`r`n")
    if ($next.Trim().Length -eq 0) {
        Remove-Item $Path -Force
    } else {
        Set-Content -Path $Path -Value $next
    }
}

if ($repo) {
    Remove-CodeCalcBlock -Path (Join-Path $repo ".git\hooks\commit-msg")
    Write-Host "Removed CodeCalc hook from $repo"
    exit 0
}

if (Test-Path $ManifestFile) {
    $manifest = Get-Content $ManifestFile | ConvertFrom-Json
    foreach ($repoEntry in ($manifest.repos | Where-Object { $_.hookFile })) {
        Remove-CodeCalcBlock -Path $repoEntry.hookFile
    }
}

$ClaudeSettings = Join-Path $env:USERPROFILE ".claude\settings.json"
if (Test-Path $ClaudeSettings) {
    $nodeScript = @"
const fs = require('fs');
const file = process.env.CODECALC_TARGET_FILE;
const data = JSON.parse(fs.readFileSync(file, 'utf8'));
if (data.hooks && Array.isArray(data.hooks.PostToolUse)) {
  data.hooks.PostToolUse = data.hooks.PostToolUse.filter((item) => !(item && item.command && item.command.indexOf('\\\\.codecalc\\\\hooks\\\\ai-post-edit.js') >= 0));
}
fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8');
"@
    $env:CODECALC_TARGET_FILE = $ClaudeSettings
    & node -e $nodeScript
}

$CursorHooks = Join-Path $env:USERPROFILE ".cursor\hooks.json"
if (Test-Path $CursorHooks) {
    $nodeScript = @"
const fs = require('fs');
const file = process.env.CODECALC_TARGET_FILE;
const data = JSON.parse(fs.readFileSync(file, 'utf8'));
if (data.hooks && Array.isArray(data.hooks.postToolUse)) {
  data.hooks.postToolUse = data.hooks.postToolUse.filter((item) => !(item && item.command && item.command.indexOf('\\\\.codecalc\\\\hooks\\\\ai-post-edit.js') >= 0));
}
fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8');
"@
    $env:CODECALC_TARGET_FILE = $CursorHooks
    & node -e $nodeScript
}

$CodexConfig = Join-Path $env:USERPROFILE ".codex\config.toml"
if (Test-Path $CodexConfig) {
    $nodeScript = @"
const fs = require('fs');
const file = process.env.CODECALC_TARGET_FILE;
let content = fs.readFileSync(file, 'utf8');
content = content.replace(/\n?\[hooks\]\n\[hooks\.PostToolUse\]\nmatcher = 'Edit\|Write\|MultiEdit\|WriteFile\|apply_patch'\ncommand = "node .*?\/\.codecalc\/hooks\/ai-post-edit\.js"\n?/m, '\n');
content = content.replace(/\n{3,}/g, '\n\n');
fs.writeFileSync(file, content, 'utf8');
"@
    $env:CODECALC_TARGET_FILE = $CodexConfig
    & node -e $nodeScript
}

Remove-Item (Join-Path $CodeCalcHome "bin") -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item (Join-Path $CodeCalcHome "hooks") -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item (Join-Path $CodeCalcHome "lib") -Recurse -Force -ErrorAction SilentlyContinue

if ($Purge) {
    Remove-Item $CodeCalcHome -Recurse -Force -ErrorAction SilentlyContinue
} else {
    Remove-Item $ManifestFile -Force -ErrorAction SilentlyContinue
}

Write-Host "CodeCalc uninstall completed"
