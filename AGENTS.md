# Postbly

## Local setup

- Use Node.js 24, as in the deployment image. Install the locked dependencies with `npm ci --legacy-peer-deps`. Reinstall after changing the manifest or lockfile.
- For local development, copy `.env.example` to `.env.local` if it does not already exist. Set the values for the flows you need. The generation paths through OpenRouter use `OPENROUTER_API_KEY`. Branches with Google sign-in use `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` and need `/api/auth/google/callback` registered on the local origin. Social account connections use `COMPOSIO_API_KEY`. The validation commands run without provider keys.
- Run `PORT=5100 npm run dev` from the project root, replacing `5100` with the assigned port. Express serves both the API and frontend. With no `PORT`, it uses 3000.
- For local OpenDesign video rendering, initialize the `opendesign` submodule with `git submodule update --init opendesign` in a fresh checkout and follow `opendesign/AGENTS.md` for daemon setup. Postbly defaults to `http://127.0.0.1:7470` and accepts `OPENDESIGN_URL` for a different endpoint.

## Validation

Run `bash .adv/factory/checks.sh` from the project root. It installs dependencies if absent, runs the TypeScript check with `npm run lint`, runs the Node tests under `server/*.test.ts` when present, and builds the Vite frontend and esbuild server with the package build flags in a temporary directory.

Use `node --import tsx --test server/<file>.test.ts` for a focused test. `npm run build` writes the production artifacts to `dist/` when you need them locally.

## Software factory

`/factory run` builds every open GitHub issue labeled `factory` through
intake → spec → plan → build → gate → review → approve, one PR per issue. The
factory is in `.adv/factory/` (not in git): its line is `factory.yaml`, its
state is in `jobs/`, and `bin/job` is the only writer of that state. Checks:
`.adv/factory/checks.sh`. Every change a job makes is recorded as a mini-commit.
