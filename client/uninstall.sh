#!/usr/bin/env bash
set -euo pipefail

CODECALC_HOME="${HOME}/.codecalc"
MANIFEST_FILE="$CODECALC_HOME/install-manifest.json"
PURGE=0
REPO_PATH=""

usage() {
  cat <<EOF
Usage:
  bash uninstall.sh [--repo PATH] [--purge]

Options:
  --repo PATH  Only remove hook from the target repository
  --purge      Remove ~/.codecalc entirely, including config and local database
EOF
}

while [ $# -gt 0 ]; do
  case "$1" in
    --repo)
      REPO_PATH="${2:-}"
      shift 2
      ;;
    --purge)
      PURGE=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
done

remove_hook_block() {
  local hook_file="$1"
  if [ ! -f "$hook_file" ]; then
    return
  fi

  CODECALC_HOOK_FILE="$hook_file" node <<'EOF'
const fs = require('fs');
const file = process.env.CODECALC_HOOK_FILE;
const content = fs.readFileSync(file, 'utf8');
let next = content.replace(/\n?# CODECALC_HOOK_BEGIN[\s\S]*?# CODECALC_HOOK_END\n?/m, '\n');
next = next.replace(/\n{3,}/g, '\n\n');
if (/^\s*#!\/usr\/bin\/env bash\s*$/.test(next.trim())) {
  fs.unlinkSync(file);
} else {
  fs.writeFileSync(file, next, 'utf8');
}
EOF
}

remove_claude_hooks() {
  local file="${HOME}/.claude/settings.json"
  [ -f "$file" ] || return
  CODECALC_TARGET_FILE="$file" node <<'EOF'
const fs = require('fs');
const file = process.env.CODECALC_TARGET_FILE;
const data = JSON.parse(fs.readFileSync(file, 'utf8'));
if (data.hooks && Array.isArray(data.hooks.PostToolUse)) {
  data.hooks.PostToolUse = data.hooks.PostToolUse.filter((item) => !(item && typeof item.command === 'string' && item.command.indexOf('/.codecalc/hooks/ai-post-edit.js') >= 0));
}
fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8');
EOF
}

remove_cursor_hooks() {
  local file="${HOME}/.cursor/hooks.json"
  [ -f "$file" ] || return
  CODECALC_TARGET_FILE="$file" node <<'EOF'
const fs = require('fs');
const file = process.env.CODECALC_TARGET_FILE;
const data = JSON.parse(fs.readFileSync(file, 'utf8'));
if (data.hooks && Array.isArray(data.hooks.postToolUse)) {
  data.hooks.postToolUse = data.hooks.postToolUse.filter((item) => !(item && typeof item.command === 'string' && item.command.indexOf('/.codecalc/hooks/ai-post-edit.js') >= 0));
}
fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8');
EOF
}

remove_codex_hooks() {
  local file="${HOME}/.codex/config.toml"
  [ -f "$file" ] || return
  CODECALC_TARGET_FILE="$file" node <<'EOF'
const fs = require('fs');
const file = process.env.CODECALC_TARGET_FILE;
let content = fs.readFileSync(file, 'utf8');
content = content.replace(/\n?\[hooks\]\n\[hooks\.PostToolUse\]\nmatcher = 'Edit\|Write\|MultiEdit\|WriteFile\|apply_patch'\ncommand = "node .*?\/\.codecalc\/hooks\/ai-post-edit\.js"\n?/m, '\n');
content = content.replace(/\n{3,}/g, '\n\n');
fs.writeFileSync(file, content, 'utf8');
EOF
}

if [ -n "$REPO_PATH" ]; then
  remove_hook_block "$REPO_PATH/.git/hooks/commit-msg"
  echo "Removed CodeCalc hook from $REPO_PATH"
  exit 0
fi

if [ -f "$MANIFEST_FILE" ]; then
  CODECALC_MANIFEST_FILE="$MANIFEST_FILE" node <<'EOF' | while IFS= read -r hook_file; do
const fs = require('fs');
const manifest = JSON.parse(fs.readFileSync(process.env.CODECALC_MANIFEST_FILE, 'utf8'));
for (const repo of (manifest.repos || [])) {
  console.log(repo.hookFile || '');
}
EOF
    [ -n "$hook_file" ] || continue
    remove_hook_block "$hook_file"
  done
fi

remove_claude_hooks
remove_cursor_hooks
remove_codex_hooks

rm -rf "$CODECALC_HOME/bin" "$CODECALC_HOME/hooks" "$CODECALC_HOME/lib"

if [ "$PURGE" -eq 1 ]; then
  rm -rf "$CODECALC_HOME"
else
  rm -f "$MANIFEST_FILE"
fi

echo "CodeCalc uninstall completed"
if [ "$PURGE" -eq 1 ]; then
  echo "  Purged: $CODECALC_HOME"
else
  echo "  Removed binaries/hooks/lib and manifest"
  echo "  Kept config and local database under $CODECALC_HOME"
fi
