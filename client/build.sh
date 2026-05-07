#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
OUT_DIR="$ROOT_DIR/dist/client"

rm -rf "$OUT_DIR"
mkdir -p "$OUT_DIR/bin" "$OUT_DIR/hooks" "$OUT_DIR/lib" "$OUT_DIR/config"

cp -R "$ROOT_DIR/client/bin/." "$OUT_DIR/bin/"
cp -R "$ROOT_DIR/client/hooks/." "$OUT_DIR/hooks/"
cp -R "$ROOT_DIR/client/lib/." "$OUT_DIR/lib/"
cp "$ROOT_DIR/client/install.sh" "$OUT_DIR/"
cp "$ROOT_DIR/client/uninstall.sh" "$OUT_DIR/"
cp "$ROOT_DIR/client/install.ps1" "$OUT_DIR/"
cp "$ROOT_DIR/client/uninstall.ps1" "$OUT_DIR/"
cp "$ROOT_DIR/config/codecalc.example.json" "$OUT_DIR/config/"
cat > "$OUT_DIR/install-client.sh" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
bash "$DIR/install.sh" "$@"
EOF
cat > "$OUT_DIR/uninstall-client.sh" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
bash "$DIR/uninstall.sh" "$@"
EOF

chmod +x "$OUT_DIR/install.sh" "$OUT_DIR/uninstall.sh"
chmod +x "$OUT_DIR/install-client.sh" "$OUT_DIR/uninstall-client.sh"
find "$OUT_DIR/bin" -type f -name "*.js" -exec chmod +x {} \;
find "$OUT_DIR/hooks" -type f -name "*.js" -exec chmod +x {} \;

echo "Client build ready: $OUT_DIR"
