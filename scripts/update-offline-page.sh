#!/usr/bin/env bash
#
# Sync the offline fallback page assets into the directory nginx serves.
#
# Usage:
#   sudo bash scripts/update-offline-page.sh
#   sudo bash scripts/update-offline-page.sh /var/www/offline

set -euo pipefail

TARGET_DIR="${1:-/var/www/offline}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

SOURCE_HTML="$REPO_ROOT/deployment/offline.html"
SOURCE_FAVICON="$REPO_ROOT/client/public/favicon.jpg"

if [ ! -f "$SOURCE_HTML" ]; then
  echo "Missing source file: $SOURCE_HTML" >&2
  exit 1
fi

if [ ! -f "$SOURCE_FAVICON" ]; then
  echo "Missing source file: $SOURCE_FAVICON" >&2
  exit 1
fi

echo "Updating offline page in $TARGET_DIR"

install -d "$TARGET_DIR"
install -m 0644 "$SOURCE_HTML" "$TARGET_DIR/index.html"
install -m 0644 "$SOURCE_FAVICON" "$TARGET_DIR/favicon.jpg"

echo "Offline page updated:"
echo "  $TARGET_DIR/index.html"
echo "  $TARGET_DIR/favicon.jpg"
