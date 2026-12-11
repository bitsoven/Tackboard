# Self-hosting Trackboard

Trackboard runs as a single app container plus PostgreSQL. Compose files are
provided for a self-contained stack (`docker-compose.yml`) and for Coolify
(`docker-compose.coolify.yml`); by default uploads go to a volume on the app
container (`DRIVE_DISK=fs`). Point it at an existing MinIO/S3 bucket by setting
`DRIVE_DISK=s3` and the `S3_*` variables.

## Storage: local disk or S3

`DRIVE_DISK` picks where screenshots go:

- `fs` (default) — files live in `storage/uploads` inside the container. Mount a
  volume (both compose files do) or they vanish on redeploy.
- `s3` — files go to a bucket. Screenshots are served through signed URLs, so the
  bucket can stay private.

### Cloudflare R2

R2 speaks the S3 API with three specifics:

```dotenv
DRIVE_DISK=s3
S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
S3_REGION=auto                     # NOT a real region — R2 requires "auto"
S3_BUCKET=trackboard               # must already exist
S3_ACCESS_KEY_ID=<r2 access key>
S3_SECRET_ACCESS_KEY=<r2 secret>
S3_FORCE_PATH_STYLE=true           # R2 needs path-style addressing
```

The endpoint may be given without `https://`; the app adds the scheme
(`S3_USE_SSL`). ACL headers are not sent to custom endpoints because R2/MinIO
reject them — private access is enforced by signed URLs.

### MinIO

```dotenv
DRIVE_DISK=s3
S3_ENDPOINT=http://minio:9000
S3_REGION=us-east-1
S3_BUCKET=trackboard
S3_FORCE_PATH_STYLE=true
```

Screenshots uploaded while `DRIVE_DISK=fs` stay on the disk; switching to `s3`
only affects new uploads, so old reports keep pointing at the old location.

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
2. Nothing needs filling in: Coolify generates the domain
   (`SERVICE_URL_APP_3333`, port 3333), the app key (`SERVICE_BASE64_APPKEY`)
   and the Postgres credentials (`SERVICE_USER_POSTGRES` /
   `SERVICE_PASSWORD_POSTGRES`), like its own templates. `APP_URL` comes from
   the generated domain.
3. Optional: set `SMTP_*` and `MAIL_FROM_ADDRESS` for real email delivery.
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
