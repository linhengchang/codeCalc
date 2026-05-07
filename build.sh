#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
DIST_DIR="$ROOT_DIR/dist"

rm -rf "$DIST_DIR"
mkdir -p "$DIST_DIR"

"$ROOT_DIR/client/build.sh"
"$ROOT_DIR/server/build.sh"

cp "$ROOT_DIR/README.md" "$DIST_DIR/"
cp "$ROOT_DIR/README_DESIGN.md" "$DIST_DIR/"
cp -R "$ROOT_DIR/config" "$DIST_DIR/"
cp -R "$ROOT_DIR/docs" "$DIST_DIR/"

(
  cd "$DIST_DIR"
  tar -czf codecalc-client.tar.gz client
  tar -czf codecalc-server.tar.gz server
)

echo "Build completed:"
echo "  $DIST_DIR/client"
echo "  $DIST_DIR/server"
echo "  $DIST_DIR/codecalc-client.tar.gz"
echo "  $DIST_DIR/codecalc-server.tar.gz"
