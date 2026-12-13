import db from '@adonisjs/lucid/services/db'
import encryption from '@adonisjs/core/services/encryption'
import { DateTime } from 'luxon'
import Report from '#models/report'
import ReportFieldValue from '#models/report_field_value'
import Project from '#models/project'
import ReportTemplate from '#models/report_template'
import { buildDynamicSchema } from '#services/template_service'
import {
  createReportValidator,
  ingestReportValidator,
  updateReportValidator,
} from '#validators/report'
import drive from '@adonisjs/drive/services/main'
import ReportVerificationException from '#exceptions/report_verification_exception'
import ReportNotFoundException from '#exceptions/report_not_found_exception'
import { sendVerificationMail } from '#mails/verification_mail'
import { sendNewReportMail } from '#mails/new_report_mail'
import User from '#models/user'
import WebhookService from '#services/webhook_service'
import { randomUUID } from 'node:crypto'

const VERIFICATION_TOKEN_TTL_HOURS = 24

/**
 * How long to wait for the S3 screenshot upload before giving up and falling
 * back to keeping the inline data-URL. Without this, an unreachable S3 (e.g.
 * MinIO not running in dev) makes the AWS SDK retry and hang the request.
 */
const SCREENSHOT_UPLOAD_TIMEOUT_MS = 5000

/**
 * Resolve `promise` within `ms`, otherwise resolve `null`.
 */
function withTimeout<T>(promise: Promise<T | null>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    let settled = false
    const finish = (value: T | null) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(value)
    }
    const timer = setTimeout(() => finish(null), ms)
    promise.then(
      (value) => finish(value),
      () => finish(null)
    )
  })
}

export type VerificationTokenPayload = {
  reportId: string
  exp: number
}

export type IngestPayload = {
  title: string
  reporterEmail: string
  reporter_email?: string
  pageUrl?: string
  browserInfo?: any
  consoleErrors?: any
  networkErrors?: any
  screenshotUrl?: string | null
  templateId?: number
  fieldValues?: Record<string, unknown>
  priority?: string
  status?: string
}

export default class ReportService {
  async ingest(
    project: Project,
    payload: Record<string, unknown>,
    opts?: { screenshotBase64?: string; baseUrl?: string }
  ): Promise<Report> {
    // Normalize reporterEmail snake_case
    if ((payload as any).reporter_email && !(payload as any).reporterEmail) {
      ;(payload as any).reporterEmail = (payload as any).reporter_email
    }

    // Validate top-level via ingestReportValidator. The validator enforces a
    // required reporterEmail and runs the MX-record rule server-side, so no
    // duplicate DNS logic is needed here.
    const topLevel = (await ingestReportValidator.validate(payload)) as any

    const reporterEmail = (topLevel as any).reporterEmail as string
    const title = (topLevel as any).title as string
    const pageUrl = (topLevel as any).pageUrl as string | undefined
    const browserInfo = (topLevel as any).browserInfo
    const consoleErrors = (topLevel as any).consoleErrors
    const networkErrors = (topLevel as any).networkErrors
    let screenshotUrl = (topLevel as any).screenshotUrl as string | null | undefined
    // Only inline images or real http(s) URLs are usable. Anything else (a
    // file:/// path, a blob:, a bare filesystem path) would be rendered as a
    // broken or blocked resource on the report page.
    if (
      typeof screenshotUrl === 'string' &&
      !/^data:image\//i.test(screenshotUrl) &&
      !/^https?:\/\//i.test(screenshotUrl)
    ) {
      screenshotUrl = null
    }
    const templateId = (topLevel as any).templateId as number | undefined
    const fieldValues = (topLevel as any).fieldValues as Record<string, unknown> | undefined

    // Resolve template: explicit or default
    let template: ReportTemplate | null = null
    if (templateId) {
      template = await ReportTemplate.query()
        .where('id', templateId)
        .where('projectId', project.id)
        .preload('fields')
        .first()
      if (!template) throw new Error('Template not found for this project')
    } else {
      template = await ReportTemplate.query()
        .where('projectId', project.id)
        .where('isDefault', true)
        .preload('fields')
        .first()
      if (!template) {
        template = await ReportTemplate.query()
          .where('projectId', project.id)
          .orderBy('createdAt', 'asc')
          .preload('fields')
          .first()
      }
    }

    // Validate dynamic fields if template exists
    if (template && fieldValues) {
      const validator = buildDynamicSchema(template)
      await validator.validate(fieldValues)
    } else if (template && !fieldValues) {
      // If template has required fields and no fieldValues provided, validate empty
      const validator = buildDynamicSchema(template)
      const hasRequired = (template.fields as any[]).some((f) => !!f.isRequired)
      if (hasRequired) {
        await validator.validate({})
      }
    }

    // Handle screenshot base64 upload if provided via opts
    const isTest = process.env.NODE_ENV === 'test'
    if (opts?.screenshotBase64) {
      const base64 = opts.screenshotBase64.replace(/^data:image\/\w+;base64,/, '')
      if (isTest) {
        screenshotUrl = `data:image/png;base64,${base64}`
      } else {
        const buffer = Buffer.from(base64, 'base64')
        const key = `screenshots/${project.id}/${randomUUID()}.png`
        const url = await this.uploadScreenshot(buffer, key)
        screenshotUrl = url ?? `data:image/png;base64,${base64}`
      }
    } else if (screenshotUrl && screenshotUrl.startsWith('data:image')) {
      const base64 = screenshotUrl.replace(/^data:image\/\w+;base64,/, '')
      if (isTest) {
        // keep as data URL in test
      } else {
        const buffer = Buffer.from(base64, 'base64')
        const key = `screenshots/${project.id}/${randomUUID()}.png`
        const url = await this.uploadScreenshot(buffer, key)
        if (url) screenshotUrl = url
      }
    }

    // When the project requires email verification and a reporter email is
    // present, the report starts in a pending state and is hidden from the
    // active queue until the reporter clicks the magic link.
    const requiresVerification = !!project.requireEmailVerification && !!reporterEmail
    const initialStatus = requiresVerification ? 'pending_verification' : 'open'

    const report = await db.transaction(async (trx) => {
      const reportId = randomUUID()
      const created = await Report.create(
        {
          id: reportId,
          projectId: project.id,
          templateId: template?.id ?? null,
          title,
          status: initialStatus,
          priority: (payload as any).priority ?? 'medium',
          reporterEmail,
          pageUrl: pageUrl ?? null,
          browserInfo: browserInfo ?? null,
          consoleErrors: consoleErrors ?? null,
          networkErrors: networkErrors ?? null,
          screenshotUrl: screenshotUrl ?? null,
        },
        { client: trx }
      )
      // Lucid populates the primary key with the SQLite rowid even for string
      // PKs, so restore the intended UUID before using `created.id`.
      created.id = reportId

      if (fieldValues) {
        for (const [fieldKey, value] of Object.entries(fieldValues)) {
          const storedValue = Array.isArray(value) ? JSON.stringify(value) : String(value ?? '')
          await ReportFieldValue.create(
            {
              reportId,
              fieldKey,
              value: storedValue,
            },
            { client: trx }
          )
        }
      }

      await created.load('fieldValues')
      return created
    })

    if (requiresVerification && report.reporterEmail) {
      const token = this.generateVerificationToken(report)
      report.verificationToken = token
      report.verificationSentAt = DateTime.now()
      await report.save()
      await this.sendVerificationEmail(report, token, opts?.baseUrl)
    }

    // Fire outbound webhooks + optional GitHub issue sync (best-effort).
    await this.notifyIntegrations(report, 'report.created')
    await this.notifyProjectOwner(report)

    return report
  }

  /**
   * Email the project owner about a new report when they opted in. Best-effort:
   * a mail failure must never reject the ingest.
   */
  protected async notifyProjectOwner(report: Report): Promise<void> {
    try {
      const project = await Project.find(report.projectId)
      if (!project) return
      const owner = await User.find(project.ownerId)
      if (!owner?.notifyNewReport || !owner.email) return

      const appUrl = (process.env.APP_URL ?? 'http://localhost:3333').replace(/\/$/, '')
      await sendNewReportMail(report, project.name, `${appUrl}/reports/${report.id}`, owner.email)
    } catch (error) {
      console.warn('Failed to send new report email', (error as Error)?.message)
    }
  }

  /**
   * Fire integrations for a report lifecycle event. Webhooks are dispatched
   * (best-effort) and never break the primary request.
   */
  protected async notifyIntegrations(report: Report, event: 'report.created' | 'report.updated') {
    await WebhookService.dispatch(event, report)
  }

  /**
   * Upload a screenshot to the configured storage disk, bounded by a timeout so
   * an unreachable S3/MinIO endpoint falls back instead of hanging the request.
   * Returns the public URL or null when the upload fails or times out.
   */
  private async uploadScreenshot(buffer: Buffer, key: string): Promise<string | null> {
    const upload = (async () => {
      const disk = drive.use()
      await disk.put(key, buffer, { contentType: 'image/png' })
      // Disks are private by default, so the file is only reachable through a
      // signed URL (the plain one is rejected with a 401).
      return disk.getSignedUrl(key)
    })()
    return withTimeout(upload, SCREENSHOT_UPLOAD_TIMEOUT_MS)
  }

  /**
   * Build a signed, expiring magic-link token for report verification.
   */
  generateVerificationToken(report: Report): string {
    const payload: VerificationTokenPayload = {
      reportId: report.id,
      exp: DateTime.now().plus({ hours: VERIFICATION_TOKEN_TTL_HOURS }).toMillis(),
    }
    return encryption.encrypt(payload)
  }

  /**
   * Decrypt and validate a verification token. Throws a domain exception when
   * the token is malformed, expired, or mismatched.
   */
  protected decryptVerificationToken(token: string): VerificationTokenPayload {
    let payload: VerificationTokenPayload | null
    try {
      payload = encryption.decrypt(token) as VerificationTokenPayload | null
    } catch {
      payload = null
    }
    if (!payload || typeof payload.reportId !== 'string' || typeof payload.exp !== 'number') {
      throw ReportVerificationException.invalidToken()
    }
    if (payload.exp < DateTime.now().toMillis()) {
      throw ReportVerificationException.invalidToken()
    }
    return payload
  }

  /**
   * Verify a report from its magic-link token: marks it verified and flips the
   * status out of pending into the active queue.
   */
  async verify(token: string): Promise<Report> {
    const payload = this.decryptVerificationToken(token)
    const report = await Report.find(payload.reportId)
    if (!report) {
      throw ReportVerificationException.invalidToken()
    }
    if (report.reporterVerifiedAt) {
      throw ReportVerificationException.alreadyVerified()
    }
    if (report.verificationToken !== token) {
      throw ReportVerificationException.invalidToken()
    }
    report.reporterVerifiedAt = DateTime.now()
    report.status = 'open'
    report.verificationToken = null
    await report.save()
    await report.load('fieldValues')
    await report.load('project')
    return report
  }

  protected async sendVerificationEmail(
    report: Report,
    token: string,
    baseUrl?: string
  ): Promise<void> {
    const appUrl = (baseUrl ?? process.env.APP_URL ?? 'http://localhost:3333').replace(/\/$/, '')
    const verifyUrl = `${appUrl}/verify/${encodeURIComponent(token)}`
    try {
      await sendVerificationMail(report, verifyUrl)
    } catch (error) {
      // Mail delivery is best-effort: verification still works via the stored
      // token, so we must not fail the ingest because of a mail error.
      console.warn('Failed to send verification email', (error as Error)?.message)
    }
  }

  async list(
    filters: {
      projectId?: number
      status?: string
      priority?: string
      page?: number
      perPage?: number
      includePending?: boolean
      needsAction?: boolean
    },
    userId?: number
  ) {
    const query = Report.query()
      .orderBy('createdAt', 'desc')
      .preload('fieldValues')
      .preload('project')

    if (filters.projectId) query.where('projectId', filters.projectId)
    if (filters.needsAction) {
      query.whereIn('status', ['open', 'in_progress']).whereNull('assigneeId')
    } else if (filters.status) {
      query.where('status', filters.status)
    }
    if (filters.priority) query.where('priority', filters.priority)

    // Unverified reports are hidden from the active queue unless explicitly
    // requested (e.g. filtering by status or opting in via includePending).
    const wantsPending = filters.status === 'pending_verification'
    if (!filters.status && !filters.includePending && !wantsPending) {
      query.whereNot('status', 'pending_verification')
    }

    // If userId provided and not admin, filter to projects owned by user
    if (userId) {
      const userProjects = await Project.query().where('ownerId', userId).select('id')
      const ids = userProjects.map((p) => p.id)
      if (ids.length === 0) {
        query.where('projectId', -1)
      } else {
        query.whereIn('projectId', ids)
      }
    }

    if (filters.page && filters.perPage) {
      return query.paginate(filters.page, filters.perPage)
    }
    return query.exec()
  }

  async findById(id: string): Promise<Report> {
    const report = await Report.query()
      .where('id', id)
      .preload('fieldValues')
      .preload('project')
      .first()
    if (!report) throw ReportNotFoundException.reportNotFound()
    return report
  }

  /**
   * Load the report's template name plus a `key -> { label, type }` map for its
   * fields. Used to render the reporter's submission with friendly labels and
   * to tell long-form fields from short ones.
   */
  async getTemplateInfo(report: Report): Promise<{
    template: { id: number; name: string } | null
    fields: Record<string, { label: string; type: string; sortOrder: number }>
  }> {
    if (!report.templateId) return { template: null, fields: {} }
    const template = await ReportTemplate.query()
      .where('id', report.templateId)
      .preload('fields')
      .first()
    if (!template) return { template: null, fields: {} }
    const fields = Object.fromEntries(
      ((template.fields as any[]) ?? []).map((f) => [
        f.key,
        { label: f.label, type: f.type, sortOrder: f.sortOrder ?? 0 },
      ])
    )
    return { template: { id: template.id, name: template.name }, fields }
  }

  async createManual(
    projectId: number,
    payload: Record<string, unknown>,
    reporterEmail: string
  ): Promise<Report> {
    const data = (await createReportValidator.validate({
      projectId,
      ...(payload as any),
    })) as any

    const project = await Project.findOrFail(projectId)

    let template: ReportTemplate | null = null
    if (data.templateId) {
      template = await ReportTemplate.query()
        .where('id', data.templateId)
        .where('projectId', projectId)
        .preload('fields')
        .first()
      if (!template) throw new Error('Template not found for this project')
    } else {
      template = await ReportTemplate.query()
        .where('projectId', projectId)
        .where('isDefault', true)
        .preload('fields')
        .first()
      if (!template) {
        template = await ReportTemplate.query()
          .where('projectId', projectId)
          .orderBy('createdAt', 'asc')
          .preload('fields')
          .first()
      }
    }

    const fieldValues = (data.fieldValues as Record<string, unknown>) ?? {}
    if (template) {
      const validator = buildDynamicSchema(template)
      await validator.validate(fieldValues)
    }

    const title = data.title as string
    const priority = (data.priority as string) ?? 'medium'

    const report = await db.transaction(async (trx) => {
      const reportId = randomUUID()
      const created = await Report.create(
        {
          id: reportId,
          projectId: project.id,
          templateId: template?.id ?? null,
          title,
          status: 'open',
          priority,
          reporterEmail,
          pageUrl: null,
          browserInfo: null,
          consoleErrors: null,
          networkErrors: null,
          screenshotUrl: null,
        },
        { client: trx }
      )
      created.id = reportId

      for (const [fieldKey, value] of Object.entries(fieldValues)) {
        const storedValue = Array.isArray(value) ? JSON.stringify(value) : String(value ?? '')
        if (storedValue === '') continue
        await ReportFieldValue.create(
          {
            reportId,
            fieldKey,
            value: storedValue,
          },
          { client: trx }
        )
      }

      await created.load('fieldValues')
      return created
    })

    await this.notifyIntegrations(report, 'report.created')
    return report
  }

  async update(
    id: string,
    payload: { status?: string; priority?: string; assigneeId?: number | null; title?: string }
  ): Promise<Report> {
    const data = (await updateReportValidator.validate(payload)) as any
    const report = await Report.findOrFail(id)
    if (data.status) report.status = data.status as string
    if (data.priority) report.priority = data.priority as string
    if (data.assigneeId !== undefined) report.assigneeId = data.assigneeId as number | null
    if (data.title) report.title = data.title as string
    await report.save()
    await report.load('fieldValues')
    await this.notifyIntegrations(report, 'report.updated')
    return report
  }

  async generateUploadUrl(
    projectId: number,
    filename: string
  ): Promise<{ url: string; key: string }> {
    const key = `screenshots/${projectId}/${randomUUID()}-${filename}`
    const disk = drive.use()
    // For MinIO, getSignedUrl may not be available via drive, fallback to putUrl
    try {
      // @ts-ignore - drive may have getSignedUrl
      const url = await (disk as any).getSignedUrl(key, { expiresIn: 3600 })
      return { url, key }
    } catch {
      // Fallback: return key for direct PUT via server
      return { url: `/api/public/upload/${key}`, key }
    }
  }
}
