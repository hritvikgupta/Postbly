# Postbly

## Local setup

Use Node.js 22.12 or later in the 22.x line and npm. Run
`npm ci --legacy-peer-deps --prefer-offline` from the repository root. The
lockfile pins the server bundler separately from Vite's optional esbuild peer.
For local API work, copy `.env.example` to `.env.local` and fill in the settings
for the integrations you use. The static checks need no local credentials.

Start the development server with `npm run dev`. It defaults to port 3000.
Set `PORT` to use the port assigned to your task, for example `PORT=5100 npm run dev`.

## Validation

Run `bash .adv/factory/checks.sh` in the checkout. It runs the following commands.

```sh
PUPPETEER_SKIP_DOWNLOAD=true npm ci --legacy-peer-deps --prefer-offline --no-audit --no-fund
npm run lint
npm run build
```

`npm run lint` runs TypeScript's `tsc --noEmit`. The build compiles the Vite
frontend and bundles the server. For a browser-only check of the built frontend,
run `npm run preview -- --host 127.0.0.1 --port 5100` with your assigned port.

## Software factory

`/factory run` builds every open GitHub issue labeled `factory` through
intake → spec → plan → build → gate → review → approve, one PR per issue.
The local factory lives in `.adv/factory/`. Its stages and settings are in
`factory.yaml`, and `bin/job` writes the state under `jobs/`. The gate runs
`.adv/factory/checks.sh`. Mini Commits records each build round.
