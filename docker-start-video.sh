#!/bin/bash
# OpenDesign's daemon, the video machine (fly.video.toml). Its data lives on this machine's /data volume:
#   /data/od — OpenDesign's data (projects, design systems, runs)
# Fly stops this machine when no requests come in and starts it on the next one. The daemon listens on all
# interfaces so Postbly's machine can reach it over Fly's private network; OpenDesign refuses to do that
# without OD_API_TOKEN, and then every /api call must carry it (only /api/health, /api/ready stay open).
set -euo pipefail

mkdir -p /data/od

# HyperFrames renders with the Chrome it downloaded at build time
export HYPERFRAMES_BROWSER_PATH="$(cd /app/opendesign && node "$(ls -d node_modules/.pnpm/hyperframes@*/node_modules/hyperframes | head -1)/dist/cli.js" browser path 2>/dev/null | tail -1)"
echo "[start] data: /data/od · HyperFrames Chrome: ${HYPERFRAMES_BROWSER_PATH:-not found}"

cd /app/opendesign
OD_BIND_HOST=0.0.0.0 OD_PORT=7470 exec node apps/daemon/dist/cli.js --no-open
