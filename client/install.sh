#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
CODECALC_HOME="${HOME}/.codecalc"
BIN_DIR="$CODECALC_HOME/bin"
HOOKS_DIR="$CODECALC_HOME/hooks"
LIB_DIR="$CODECALC_HOME/lib"
CONFIG_FILE="$CODECALC_HOME/config.json"
SERVER_URL=""
REPO_PATH=""
FORCE=0
INSTALL_AI_HOOKS=1

EXAMPLE_CONFIG="$SCRIPT_DIR/config/codecalc.example.json"
if [ ! -f "$EXAMPLE_CONFIG" ]; then
  EXAMPLE_CONFIG="$ROOT_DIR/config/codecalc.example.json"
fi

usage() {
  cat <<EOF
Usage:
  bash install.sh [--server URL] [--repo PATH] [--force] [--no-ai-hooks]

Options:
  --server URL   Set serverUrl in ~/.codecalc/config.json
  --repo PATH    Install git hook into the target repository. Default: current directory
  --force        Overwrite existing CodeCalc hook block if present
  --no-ai-hooks  Skip Claude/Cursor global hook setup
EOF
}

while [ $# -gt 0 ]; do
  case "$1" in
    --server)
      SERVER_URL="${2:-}"
      shift 2
      ;;
    --repo)
      REPO_PATH="${2:-}"
      shift 2
      ;;
    --force)
      FORCE=1
      shift
      ;;
    --no-ai-hooks)
      INSTALL_AI_HOOKS=0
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

if [ -z "$REPO_PATH" ]; then
  REPO_PATH="$(pwd)"
fi

if [ ! -d "$REPO_PATH/.git" ]; then
  echo "Target repo does not contain .git: $REPO_PATH" >&2
  exit 1
fi

ensure_home() {
  if ! command -v node >/dev/null 2>&1; then
    echo "node is required but not found" >&2
    exit 1
  fi
  if ! command -v sqlite3 >/dev/null 2>&1; then
    echo "sqlite3 is required but not found" >&2
    exit 1
  fi
  mkdir -p "$BIN_DIR" "$HOOKS_DIR" "$LIB_DIR" "$CODECALC_HOME"
}

install_files() {
  local rollback_file="$CODECALC_HOME/.install-rollback"
  : > "$rollback_file"
  cp -R "$SCRIPT_DIR/bin/." "$BIN_DIR/" && echo "$BIN_DIR" >> "$rollback_file"
  cp -R "$SCRIPT_DIR/hooks/." "$HOOKS_DIR/" && echo "$HOOKS_DIR" >> "$rollback_file"
  cp -R "$SCRIPT_DIR/lib/." "$LIB_DIR/" && echo "$LIB_DIR" >> "$rollback_file"
}

ensure_config() {
  if [ ! -f "$CONFIG_FILE" ]; then
    cp "$EXAMPLE_CONFIG" "$CONFIG_FILE"
  fi

  if [ -n "$SERVER_URL" ]; then
    CODECALC_CONFIG_FILE="$CONFIG_FILE" CODECALC_SERVER_URL="$SERVER_URL" node <<'EOF'
const fs = require('fs');
const file = process.env.CODECALC_CONFIG_FILE;
const serverUrl = process.env.CODECALC_SERVER_URL;
const data = JSON.parse(fs.readFileSync(file, 'utf8'));
data.serverUrl = serverUrl;
fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8');
EOF
  fi
}

install_hook() {
  local hook_file="$REPO_PATH/.git/hooks/commit-msg"
  local block
  block="$(cat <<'EOF'
# CODECALC_HOOK_BEGIN
if [ -x "${HOME}/.codecalc/hooks/git-commit-msg.js" ]; then
  node "${HOME}/.codecalc/hooks/git-commit-msg.js" "$@"
fi
# CODECALC_HOOK_END
EOF
)"

  if [ ! -f "$hook_file" ]; then
    printf '#!/usr/bin/env bash\n%s\n' "$block" > "$hook_file"
    chmod +x "$hook_file" 2>/dev/null || true
    return
  fi

  if grep -q "CODECALC_HOOK_BEGIN" "$hook_file"; then
    if [ "$FORCE" -ne 1 ]; then
      echo "CodeCalc hook block already exists in $hook_file"
      return
    fi
    CODECALC_HOOK_FILE="$hook_file" CODECALC_HOOK_BLOCK="$block" node <<'EOF'
const fs = require('fs');
const file = process.env.CODECALC_HOOK_FILE;
const block = process.env.CODECALC_HOOK_BLOCK;
const content = fs.readFileSync(file, 'utf8');
const replaced = content.replace(/# CODECALC_HOOK_BEGIN[\s\S]*?# CODECALC_HOOK_END\n?/m, block + '\n');
fs.writeFileSync(file, replaced, 'utf8');
EOF
    return
  fi

  printf '\n%s\n' "$block" >> "$hook_file"
  chmod +x "$hook_file" 2>/dev/null || true
}

install_claude_hooks() {
  local claude_dir="${HOME}/.claude"
  local settings_file="$claude_dir/settings.json"
  mkdir -p "$claude_dir"
  if [ ! -f "$settings_file" ]; then
    printf '{}\n' > "$settings_file"
  fi
  CODECALC_TARGET_FILE="$settings_file" node <<'EOF'
const fs = require('fs');
const file = process.env.CODECALC_TARGET_FILE;
const data = JSON.parse(fs.readFileSync(file, 'utf8'));
data.hooks = data.hooks || {};
data.hooks.PostToolUse = data.hooks.PostToolUse || [];
const target = {
  matcher: 'Edit|Write|MultiEdit|WriteFile',
  command: 'node ' + process.env.HOME + '/.codecalc/hooks/ai-post-edit.js'
};
const exists = data.hooks.PostToolUse.some((item) => item && item.command === target.command);
if (!exists) data.hooks.PostToolUse.push(target);
fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8');
EOF
}

install_cursor_hooks() {
  local cursor_dir="${HOME}/.cursor"
  local hooks_file="$cursor_dir/hooks.json"
  mkdir -p "$cursor_dir"
  if [ ! -f "$hooks_file" ]; then
    printf '{}\n' > "$hooks_file"
  fi
  CODECALC_TARGET_FILE="$hooks_file" node <<'EOF'
const fs = require('fs');
const file = process.env.CODECALC_TARGET_FILE;
const data = JSON.parse(fs.readFileSync(file, 'utf8'));
data.hooks = data.hooks || {};
data.hooks.postToolUse = data.hooks.postToolUse || [];
const target = {
  tools: ['Edit', 'Write'],
  command: 'node ' + process.env.HOME + '/.codecalc/hooks/ai-post-edit.js'
};
const exists = data.hooks.postToolUse.some((item) => item && item.command === target.command);
if (!exists) data.hooks.postToolUse.push(target);
fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8');
EOF
}

install_codex_hooks() {
  local codex_dir="${HOME}/.codex"
  local config_file="$codex_dir/config.toml"
  mkdir -p "$codex_dir"
  if [ ! -f "$config_file" ]; then
    printf '' > "$config_file"
  fi
  CODECALC_TARGET_FILE="$config_file" node <<'EOF'
const fs = require('fs');
const file = process.env.CODECALC_TARGET_FILE;
const hookCommand = 'node ' + process.env.HOME + '/.codecalc/hooks/ai-post-edit.js';
let content = fs.readFileSync(file, 'utf8');
if (content.indexOf('ai-post-edit.js') >= 0) {
  process.exit(0);
}
const block = [
  '',
  '[hooks]',
  '[hooks.PostToolUse]',
  "matcher = 'Edit|Write|MultiEdit|WriteFile|apply_patch'",
  `command = "${hookCommand.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`,
  ''
].join('\n');
fs.writeFileSync(file, content.replace(/\s*$/, '') + block, 'utf8');
EOF
}

update_manifest() {
  CODECALC_HOME_DIR="$CODECALC_HOME" CODECALC_CONFIG_PATH="$CONFIG_FILE" CODECALC_REPO_PATH="$REPO_PATH" CODECALC_BIN_DIR="$BIN_DIR" CODECALC_HOOKS_DIR="$HOOKS_DIR" CODECALC_LIB_DIR="$LIB_DIR" CODECALC_INSTALL_AI_HOOKS="$INSTALL_AI_HOOKS" CODECALC_MANIFEST_MODULE="$ROOT_DIR/client/lib/manifest.js" node <<'EOF'
const { loadManifest, saveManifest, upsertRepo } = require(process.env.CODECALC_MANIFEST_MODULE);
const homeDir = process.env.CODECALC_HOME_DIR;
const manifest = loadManifest(homeDir);
const now = new Date().toISOString();
if (!manifest.installedAt) manifest.installedAt = now;
manifest.updatedAt = now;
manifest.configPath = process.env.CODECALC_CONFIG_PATH;
manifest.files = [
  process.env.CODECALC_BIN_DIR,
  process.env.CODECALC_HOOKS_DIR,
  process.env.CODECALC_LIB_DIR
];
manifest.aiHookTargets = [];
upsertRepo(manifest, {
  repoPath: process.env.CODECALC_REPO_PATH,
  hookFile: process.env.CODECALC_REPO_PATH + '/.git/hooks/commit-msg',
  installedAt: now
});
if (String(process.env.CODECALC_INSTALL_AI_HOOKS) === '1') {
  manifest.aiHookTargets = [
    process.env.HOME + '/.claude/settings.json',
    process.env.HOME + '/.cursor/hooks.json',
    process.env.HOME + '/.codex/config.toml'
  ];
}
saveManifest(homeDir, manifest);
EOF
}

cleanup_rollback() {
  rm -f "$CODECALC_HOME/.install-rollback"
}

rollback_install() {
  local rollback_file="$CODECALC_HOME/.install-rollback"
  if [ -f "$rollback_file" ]; then
    CODECALC_ROLLBACK_FILE="$rollback_file" node <<'EOF'
const fs = require('fs');
const file = process.env.CODECALC_ROLLBACK_FILE;
const lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).reverse();
for (const item of lines) {
  try {
    fs.rmSync(item, { recursive: true, force: true });
  } catch (error) {}
}
try { fs.rmSync(file, { force: true }); } catch (error) {}
EOF
  fi
}

trap 'rollback_install' ERR

ensure_home
install_files
ensure_config
install_hook
if [ "$INSTALL_AI_HOOKS" -eq 1 ]; then
  install_claude_hooks
  install_cursor_hooks
  install_codex_hooks
fi
update_manifest
cleanup_rollback
trap - ERR

echo "CodeCalc installed"
echo "  Home: $CODECALC_HOME"
echo "  Config: $CONFIG_FILE"
echo "  Repo hook installed: $REPO_PATH/.git/hooks/commit-msg"
if [ -n "$SERVER_URL" ]; then
  echo "  Server URL: $SERVER_URL"
fi
if [ "$INSTALL_AI_HOOKS" -eq 1 ]; then
  echo "  AI hooks installed: ~/.claude/settings.json, ~/.cursor/hooks.json, ~/.codex/config.toml"
fi
echo "  Check status: node $BIN_DIR/codecalc.js status"
