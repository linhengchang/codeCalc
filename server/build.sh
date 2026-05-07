#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
OUT_DIR="$ROOT_DIR/dist/server"

rm -rf "$OUT_DIR"
mkdir -p "$OUT_DIR/bin" "$OUT_DIR/lib" "$OUT_DIR/tmpl" "$OUT_DIR/config"

cp -R "$ROOT_DIR/server/bin/." "$OUT_DIR/bin/"
cp -R "$ROOT_DIR/server/lib/." "$OUT_DIR/lib/"
cp -R "$ROOT_DIR/server/tmpl/." "$OUT_DIR/tmpl/"
cp "$ROOT_DIR/config/server.example.json" "$OUT_DIR/config/"

find "$OUT_DIR/bin" -type f -name "*.js" -exec chmod +x {} \;

echo "Server build ready: $OUT_DIR"
