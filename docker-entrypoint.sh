#!/bin/sh
set -e

# Fix ownership of volume-mounted directories.
# Docker named volumes are mounted as root at runtime (after the build-time
# chown has no effect). This entrypoint runs as root, corrects ownership,
# then drops to the unprivileged 'app' user via su-exec.

UPLOADS_DIR="${UPLOADS_DIR:-/app/server/public/uploads}"
LOGOS_DIR="${LOGOS_DIR:-/app/server/public/logos}"

mkdir -p "$UPLOADS_DIR" "$LOGOS_DIR"
chown -R app:app "$UPLOADS_DIR" "$LOGOS_DIR"

exec su-exec app "$@"
