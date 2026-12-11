# Postbly on Fly: the always-on machine (fly.toml). Chat, posts, images, the database and the landing page.
#
# Videos are not made here: OpenDesign runs on its own machine (Dockerfile.video, fly.video.toml), which is
# stopped until a video is asked for. Postbly talks to it over HTTP only (OPENDESIGN_URL, OPENDESIGN_TOKEN).
#
# Debian, not Alpine: Postbly's Puppeteer Chrome (reading brand sites, drawing slides) is a glibc build.

FROM node:24-bookworm-slim

# build tools for better-sqlite3; ffmpeg for video posters; the libraries and fonts headless Chrome needs.
RUN apt-get update && apt-get install -y --no-install-recommends \
      python3 make g++ ca-certificates curl tini bash ffmpeg \
      fonts-liberation fonts-noto-core fonts-noto-color-emoji fonts-noto-cjk \
      libasound2 libatk-bridge2.0-0 libatk1.0-0 libcairo2 libcups2 libdbus-1-3 libdrm2 libexpat1 \
      libfontconfig1 libgbm1 libglib2.0-0 libgtk-3-0 libnspr4 libnss3 libpango-1.0-0 libpangocairo-1.0-0 \
      libx11-6 libx11-xcb1 libxcb1 libxcomposite1 libxcursor1 libxdamage1 libxext6 libxfixes3 libxi6 \
      libxkbcommon0 libxrandr2 libxrender1 libxshmfence1 libxss1 libxtst6 \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app
ENV PUPPETEER_CACHE_DIR=/app/.cache/puppeteer
COPY package.json package-lock.json ./
# --legacy-peer-deps: the lockfile's vite 8 / esbuild 0.25 peer mismatch stops a plain install
RUN npm ci --legacy-peer-deps
COPY . .
RUN rm -rf opendesign && npx vite build

ENV NODE_ENV=production \
    PORT=8080

EXPOSE 8080
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["/app/docker-start.sh"]
