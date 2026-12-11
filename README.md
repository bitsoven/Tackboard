# Trackboard — Self-Hosted Bug Reporting Tool

Stack: AdonisJS v7 (Lucid, VineJS) · Inertia + Vue 3 (admin console) · Preact (embeddable widget) · PostgreSQL · MinIO/S3 · Docker / Docker Compose

## Prerequisites

- Node >= 24 (or Bun 1.4+)
- Database and File Storage :
  - PostgreSQL (e.g. `postgres:16` on your home lab)
  - MinIO / S3-compatible storage (bucket for screenshots)

Prefer containers? `docker compose up -d --build` brings up the app, Postgres and Mailpit in one go — see [Docker / Coolify](#docker--coolify). Otherwise point the app at your existing Postgres + MinIO via env vars.

## Local Setup

```bash
cp .env.example .env
# edit .env: set DB_* and S3_* to your home-lab hosts, generate APP_KEY if empty
node ace generate:key

# install
pnpm install

# migrate (sqlite default for quick local dev)
pnpm exec ace migration:run
# or: node ace migration:run

# optional seed
# pnpm exec ace db:seed

# dev server (HMR)
pnpm dev
# app on http://localhost:3333
```

### Using Postgres

```bash
# .env
DB_CONNECTION=pg
DB_HOST=your-postgres-host
DB_PORT=5432
DB_USER=trackboard
DB_PASSWORD=***
DB_DATABASE=trackboard
```

Then `node ace migration:run` against Postgres.

### Using MinIO or replace it with your own S3-compatible storage

```bash
# .env
DRIVE_DISK=s3
S3_ENDPOINT=http://minio.example.lan:9000
S3_REGION=us-east-1
S3_BUCKET=trackboard
S3_ACCESS_KEY_ID=xxx
S3_SECRET_ACCESS_KEY=yyy
S3_FORCE_PATH_STYLE=true
```

If `DRIVE_DISK=fs` (default), uploads go to `storage/uploads` locally.

## Scripts

| Script           | Description                                          |
| ---------------- | ---------------------------------------------------- |
| `pnpm dev`       | Start dev server with HMR (Vite + Adonis)            |
| `pnpm build`     | Build for production (`build/` folder)               |
| `pnpm start`     | Start production server (`node build/bin/server.js`) |
| `pnpm test`      | Run Japa tests (`node ace test`)                     |
| `pnpm lint`      | ESLint (Vue-aware)                                   |
| `pnpm format`    | Prettier                                             |
| `pnpm typecheck` | `tsc --noEmit` + `vue-tsc`                           |

## Environment Variables

See `.env.example` for full list: `PORT`, `HOST`, `APP_KEY`, `APP_URL`, `SESSION_DRIVER`, `DB_*`, `S3_*`, `SMTP_*`/`RESEND_API_KEY`.

## Docker / Coolify

Every push to `main` cuts a patch release (`vX.Y.Z`), publishes the GitHub
release, and pushes the image as `:vX.Y.Z` plus `:latest` — pin deployments with
the version tag.

### Full stack (app + Postgres + Mailpit)

```bash
APP_KEY="$(openssl rand -base64 32)" docker compose up -d
docker compose exec app node build/ace.js db:seed   # optional demo data
```

App on `http://localhost:3333`, captured email on `http://localhost:8025`.
Data (Postgres, uploads, tmp) lives in named volumes; `docker compose down -v` wipes it.
To build from local source instead of pulling, uncomment `build` in `docker-compose.yml`.

### App only

```bash
docker run -p 3333:3333 --env-file .env ghcr.io/bitsoven/tackboard:latest
```

The image runs migrations on boot. To skip that and run them yourself:

```bash
docker exec -it <container> node build/ace.js migration:run --force
```

### Coolify

Use **Docker Compose** as the build strategy with `docker-compose.coolify.yml`
(Base Directory `/`). Set two variables in Environment Variables — Coolify
blocks the deploy until they exist:

| Variable | Value |
| --- | --- |
| `APP_KEY` | `openssl rand -base64 32` |
| `DB_PASSWORD` | any strong string (shared by app and db) |

`APP_URL` needs no input: the compose declares `SERVICE_URL_APP_3333`, so Coolify
generates a domain for the `app` service on port 3333 and that URL is used
automatically (a custom domain added in Coolify → Domains is picked up too).
Database name/user (`trackboard`), timezone and log level are fixed in the
compose file; the only other empty rows are optional settings (`SMTP_*`,
`REPLY_TO_DOMAIN`, `WEBHOOK_SECRET`) that mean "not configured".

## Project Structure

- `app/` — controllers, models, middleware, validators
- `config/` — `database.ts` (sqlite + pg), `drive.ts` (fs + s3/MinIO)
- `database/migrations` — Lucid migrations
- `inertia/` — Vue 3 admin console (Inertia)
- `resources/views` — Edge root layout
- `tests/` — Japa suites (unit / functional / browser)
- `load-test/` — standalone ingest load generator
- `docs/` — self-hosting, embedding, CSP, and license-review guides

## Documentation

- [Self-hosting](./docs/self-hosting.md) — Docker / Coolify deploy + env vars
- [Embedding the widget](./docs/embedding.md) — `<script>` snippet + options
- [CSP for self-hosters](./docs/csp.md) — script-src allowlist for the widget
- [License review](./docs/license-review.md) — confirmation all features are core
- [Contributing](./CONTRIBUTING.md) — conventions and PR expectations

## License

UNLICENSED — private self-hosted project.
