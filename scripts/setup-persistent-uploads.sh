#!/usr/bin/env bash
# setup-persistent-uploads.sh
#
# FOR BARE-METAL / VPS DEPLOYMENTS ONLY (app running directly on the host).
#
# If you are using Docker Compose, DO NOT run this script.
# Docker handles persistence automatically via named volumes:
#   esports_app_public_uploads  -> /app/server/public/uploads
#   esports_app_public_logos    -> /app/server/public/logos
# These are created on first `docker compose up` with no manual setup needed.
#
# For bare-metal: creates persistent upload directories outside the git repo
# so that git pull / git clean never wipe user-uploaded assets.
#
# Usage:
#   sudo bash scripts/setup-persistent-uploads.sh [base_dir] [app_user]
#
# Defaults:
#   base_dir  = /var/esports
#   app_user  = current user ($USER)
#
# After running, add these lines to your server/.env:
#   UPLOADS_DIR=/var/esports/uploads
#   LOGOS_DIR=/var/esports/logos

set -euo pipefail

BASE_DIR="${1:-/var/esports}"
APP_USER="${2:-$USER}"

UPLOADS_DIR="$BASE_DIR/uploads"
LOGOS_DIR="$BASE_DIR/logos"

REPO_UPLOADS="$(dirname "$0")/../server/public/uploads"
REPO_LOGOS="$(dirname "$0")/../server/public/logos"

echo "Creating persistent asset directories under $BASE_DIR ..."

mkdir -p "$UPLOADS_DIR" "$LOGOS_DIR"
chown -R "$APP_USER":"$APP_USER" "$BASE_DIR"
chmod -R 755 "$BASE_DIR"

echo "  $UPLOADS_DIR"
echo "  $LOGOS_DIR"

# Migrate any existing files from the repo's public dirs (idempotent)
migrate() {
  local src="$1"
  local dst="$2"
  local label="$3"

  if [ -d "$src" ]; then
    FILE_COUNT=$(find "$src" -maxdepth 1 -type f | wc -l)
    if [ "$FILE_COUNT" -gt 0 ]; then
      echo ""
      echo "Migrating $FILE_COUNT existing $label file(s) from repo to $dst ..."
      # find + cp to avoid glob expansion errors when directory is empty
      find "$src" -maxdepth 1 -type f -exec cp -n {} "$dst"/ \;
      echo "  Done. Originals left in place (safe to delete manually)."
    else
      echo "  No existing $label files to migrate."
    fi
  fi
}

migrate "$REPO_UPLOADS" "$UPLOADS_DIR" "upload"
migrate "$REPO_LOGOS"   "$LOGOS_DIR"   "logo"

echo ""
echo "-----------------------------------------------------------"
echo "Setup complete. Add the following to server/.env:"
echo ""
echo "  UPLOADS_DIR=$UPLOADS_DIR"
echo "  LOGOS_DIR=$LOGOS_DIR"
echo ""
echo "These cover all uploadable assets:"
echo "  uploads/  - user profile banners, profile backgrounds,"
echo "              team logos, university page section images"
echo "  logos/    - university society logos (uploaded via admin)"
echo ""
echo "Game icons (images/, server/public/gameicons/) are committed"
echo "to git and do not need persistent storage."
echo "-----------------------------------------------------------"
