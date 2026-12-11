#!/bin/bash
# Postbly, the always-on machine. Its data lives on the /data volume:
#   /data/postbly — Postbly's .data (the SQLite database, brands, posts, videos, plans)
# OpenDesign is on the video machine (docker-start-video.sh), reached at OPENDESIGN_URL.
set -euo pipefail

mkdir -p /data/postbly
ln -sfn /data/postbly /app/.data
echo "[start] data: /data/postbly · OpenDesign: ${OPENDESIGN_URL:-not set}"

cd /app
exec npx tsx server.ts
