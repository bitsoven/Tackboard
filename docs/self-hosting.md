# Self-hosting Trackboard

Trackboard runs as a single app container plus PostgreSQL. Compose files are
provided for a self-contained stack (`docker-compose.yml`) and for Coolify
(`docker-compose.coolify.yml`); by default uploads go to a volume on the app
container (`DRIVE_DISK=fs`). Point it at an existing MinIO/S3 bucket by setting
`DRIVE_DISK=s3` and the `S3_*` variables.

## Prerequisites

- A reachable PostgreSQL database (e.g. `postgres:16`) — included in both
  compose files.
- Optional: a MinIO instance or any S3-compatible bucket for screenshots.
- A host to run the container (Coolify, Fly.io, a VPS, …) and a reverse proxy
  with TLS for production.

## Environment variables

| Variable                                    | Purpose                                               |
| ------------------------------------------- | ----------------------------------------------------- |
| `PORT` / `HOST`                             | Listen port / host (default `3333` / `0.0.0.0`)       |
| `APP_KEY`                                   | App encryption key — generate with `node ace gen:key` |
| `APP_URL`                                   | Public base URL (used in verification/magic links)    |
| `DB_CONNECTION`                             | `sqlite` (dev) or `pg` (prod)                         |
| `DB_HOST` / `DB_PORT`                       | Postgres host / port                                  |
| `DB_USER` / `DB_PASSWORD` / `DB_DATABASE`   | Postgres credentials                                  |
| `DRIVE_DISK`                                | `s3` for MinIO/S3 (or `fs` for local dev)             |
| `S3_ENDPOINT`                               | MinIO/S3 endpoint                                     |
| `S3_REGION` / `S3_BUCKET`                   | Bucket region / name                                  |
| `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` | S3 credentials                                        |
| `S3_FORCE_PATH_STYLE`                       | `true` for MinIO                                      |
| `SMTP_*` / `RESEND_API_KEY`                 | Outbound email for verification + replies             |

See `.env.example` for the full list.

## Build & run (Docker)

Every push to `main` cuts a patch release (`vX.Y.Z`), publishes the GitHub
release, and pushes the image as `:vX.Y.Z` plus `:latest` — pin deployments with
the version tag.

Full stack — app, Postgres and Mailpit (SMTP catcher):

```bash
APP_KEY="$(openssl rand -base64 32)" docker compose up -d
```

App-only container, pointed at your own Postgres/S3:

```bash
docker run -p 3333:3333 --env-file .env ghcr.io/bitsoven/tackboard:latest
```

The image runs migrations on boot (`migration:run --force`). To migrate
manually instead:

```bash
docker exec -it <container> node build/ace.js migration:run --force
```

## Deploy with Coolify

1. Create a **Docker Compose** resource pointing at this repo, Base Directory
   `/`, Compose file `docker-compose.coolify.yml`. It pulls the published
   image (`pull_policy: always`).
2. Set the required variables in Environment Variables (Coolify blocks the
   deploy while they are empty):
   - `APP_KEY` — `openssl rand -base64 32`
   - `DB_PASSWORD` — any strong string (used by both `app` and `db`)
3. `APP_URL` needs no input: declaring `SERVICE_URL_APP_3333` makes Coolify
   generate a domain for `app` on port `3333`, and that URL is used
   automatically. Add a custom domain in Coolify → Domains if you prefer one.
   The DB name/user (`trackboard`), timezone and log level are fixed in the
   compose file; any other empty variable (`SMTP_*`, `REPLY_TO_DOMAIN`,
   `WEBHOOK_SECRET`) simply means "not configured".
4. Set the `SMTP_*` variables in the UI for real email delivery, and
   `MAIL_FROM_ADDRESS` for the sender.
5. Deploy. Migrations run on container start.
6. To migrate by hand:
   `docker exec -it <container> node build/ace.js migration:run --force`.

> Coolify keeps the environment variables it created earlier, even after the
> compose file stops referencing them. If a variable lingers as empty in the UI
> after updating this file, delete it there — it is not coming from the compose
> file. Variables still referenced there (e.g. `SMTP_*`) reappear by design.

## Reverse proxy / TLS

Terminate TLS at your proxy and forward `X-Forwarded-*` headers. Set `APP_URL`
to the public HTTPS URL so magic links and the widget `src` resolve correctly.

## Embedding & CSP

Once deployed, embed the widget on your sites (see [embedding.md](./embedding.md))
and configure each site's CSP (see [csp.md](./csp.md)).
