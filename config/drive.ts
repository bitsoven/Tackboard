import env from '#start/env'
import { defineConfig, services } from '@adonisjs/drive'

/**
 * Storage / S3-compatible driver configuration.
 * Points at existing home-lab MinIO via env vars.
 * In test/development without MinIO, falls back to local filesystem.
 *
 * Required env vars for S3:
 *   S3_ENDPOINT, S3_REGION, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY
 */
const driveConfig = defineConfig({
  default: ((env.get('DRIVE_DISK') as string) || 'fs') as 'fs' | 's3',

  services: {
    fs: services.fs({
      location: 'storage/uploads',
      visibility: 'private',
      // Storage URLs are built from this prefix. A non-http APP_URL (empty, "/",
      // a filesystem path) would produce file:// links the browser blocks.
      appUrl: /^https?:\/\//i.test(env.get('APP_URL') ?? '')
        ? (env.get('APP_URL') as string)
        : 'http://localhost:3333',
      // Serve stored screenshots back to the browser. Private disks require a
      // signed URL, which `disk.getSignedUrl()` generates.
      serveFiles: true,
      routeBasePath: '/uploads',
    }),

    // S3-compatible storage: Cloudflare R2, MinIO or AWS.
    // R2 needs region "auto" + path-style addressing (see .env.example).
    s3: services.s3({
      credentials: {
        accessKeyId: env.get('S3_ACCESS_KEY_ID') || '',
        secretAccessKey: env.get('S3_SECRET_ACCESS_KEY') || '',
      },
      region: env.get('S3_REGION') || 'auto',
      bucket: env.get('S3_BUCKET') || 'trackboard',
      endpoint: normalizeS3Endpoint(env.get('S3_ENDPOINT'), env.get('S3_USE_SSL') ?? true),
      visibility: 'private',
      forcePathStyle: env.get('S3_FORCE_PATH_STYLE') ?? true,
      // R2/MinIO reject ACL headers; private access is enforced by signed URLs.
      supportsACL: !env.get('S3_ENDPOINT'),
    }),
  },
})

/**
 * S3 endpoints are sometimes given without a scheme (R2 shows
 * "<account>.r2.cloudflarestorage.com"). The SDK requires a full URL.
 */
function normalizeS3Endpoint(endpoint: string | undefined, useSSL: boolean): string | undefined {
  if (!endpoint) return undefined
  const trimmed = endpoint.replace(/\/+$/, '')
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  return `${useSSL ? 'https' : 'http'}://${trimmed}`
}

export default driveConfig
