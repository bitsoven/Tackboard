import axios from 'axios'
import crypto from 'node:crypto'
import { DateTime } from 'luxon'
import type Report from '#models/report'
import WebhookSubscription from '#models/webhook_subscription'
import ReportTemplate from '#models/report_template'
import WebhookException from '#exceptions/webhook_exception'

export const WEBHOOK_EVENTS = ['report.created', 'report.updated'] as const

export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number]

/**
 * Serialized report shape sent to subscribers. Exported so the example payload
 * shown in the admin UI is generated from the same field list.
 */
export function buildReportPayload(report: Report) {
  const r = report as any
  // Models give Luxon DateTimes, but this helper is also used to render the
  // admin example. Accept plain ISO strings too instead of throwing on .toISO.
  const asIso = (value: unknown): string | null => {
    if (!value) return null
    if (typeof value === 'string') return value
    const maybe = value as { toISO?: () => string | null }
    return typeof maybe.toISO === 'function' ? maybe.toISO() : null
  }

  return {
    id: r.id,
    projectId: r.projectId,
    templateId: r.templateId,
    title: r.title,
    status: r.status,
    priority: r.priority,
    reporterEmail: r.reporterEmail,
    pageUrl: r.pageUrl,
    createdAt: asIso(r.createdAt),
    updatedAt: asIso(r.updatedAt),
  }
}

/**
 * Example body for the admin UI. Built from the same fields as the real
 * delivery so the preview never drifts from what is actually sent.
 */
export function buildSampleWebhookPayload(event: WebhookEvent = 'report.created') {
  const createdAt = DateTime.fromISO('2026-12-13T10:00:00.000Z')
  const sample = {
    id: '9f6b1c2e-4a5d-4c66-9a0b-3f1d2c7e8b41',
    projectId: 1,
    templateId: 1,
    title: 'Checkout button does nothing',
    status: 'open',
    priority: 'medium',
    reporterEmail: 'reporter@example.com',
    pageUrl: 'https://app.example.com/checkout',
    createdAt,
    updatedAt: createdAt,
  }

  return {
    event,
    report: buildReportPayload(sample as unknown as Report),
    timestamp: '2026-12-13T10:00:01.000Z',
  }
}

function parseJsonArray(value: unknown): string[] {
  if (Array.isArray(value)) return value as string[]
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value)
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }
  return []
}

export default class WebhookService {
  /**
   * Dispatch an event to all matching, active subscriptions for the report's
   * project. Delivery failures are swallowed so they never break the primary
   * request (report ingest / update).
   */
  static async dispatch(event: string, report: Report): Promise<void> {
    const subscriptions = await WebhookSubscription.query()
      .where('projectId', report.projectId)
      .where('active', true)

    for (const sub of subscriptions) {
      const events = parseJsonArray(sub.events)
      if (!events.includes(event)) continue
      // A subscription may target one widget/template; NULL means every widget.
      if (sub.templateId && sub.templateId !== report.templateId) continue
      await this.send(sub, event, report)
    }
  }

  static async send(
    subscription: WebhookSubscription,
    event: string,
    report: Report
  ): Promise<void> {
    const payload = {
      event,
      report: buildReportPayload(report),
      timestamp: new Date().toISOString(),
    }
    const body = JSON.stringify(payload)
    const signature = crypto.createHmac('sha256', subscription.secret).update(body).digest('hex')

    try {
      await axios.post(subscription.url, payload, {
        headers: {
          'Content-Type': 'application/json',
          'X-Trackboard-Event': event,
          'X-Trackboard-Signature': `sha256=${signature}`,
        },
        timeout: 5000,
      })
    } catch (error) {
      console.warn(
        `Webhook delivery failed for ${subscription.url} (${event}):`,
        (error as Error)?.message
      )
    }
  }

  static async listForProject(projectId: number): Promise<WebhookSubscription[]> {
    return WebhookSubscription.query().where('projectId', projectId).orderBy('createdAt', 'desc')
  }

  static async create(
    projectId: number,
    data: {
      url: string
      events: string[]
      secret?: string
      active?: boolean
      templateId?: number | null
    }
  ): Promise<WebhookSubscription> {
    const templateId = await this.assertTemplateInProject(projectId, data.templateId)
    const secret = data.secret ?? crypto.randomBytes(24).toString('hex')
    return WebhookSubscription.create({
      projectId,
      url: data.url,
      events: data.events,
      secret,
      active: data.active ?? true,
      templateId,
    })
  }

  /**
   * A subscription may only target a widget that belongs to the same project.
   */
  private static async assertTemplateInProject(
    projectId: number,
    templateId?: number | null
  ): Promise<number | null> {
    if (!templateId) return null
    const template = await ReportTemplate.find(templateId)
    if (!template || template.projectId !== projectId) throw WebhookException.unknownTemplate()
    return template.id
  }

  static async update(
    id: number,
    data: {
      url?: string
      events?: string[]
      secret?: string
      active?: boolean
      templateId?: number | null
    }
  ): Promise<WebhookSubscription> {
    const sub = await WebhookSubscription.findOrFail(id)
    if (data.url !== undefined) sub.url = data.url
    if (data.events !== undefined) sub.events = data.events
    if (data.secret !== undefined) sub.secret = data.secret
    if (data.active !== undefined) sub.active = data.active
    if (data.templateId !== undefined) {
      sub.templateId = await this.assertTemplateInProject(sub.projectId, data.templateId)
    }
    sub.updatedAt = DateTime.now()
    await sub.save()
    return sub
  }

  static async delete(id: number): Promise<void> {
    await WebhookSubscription.query().where('id', id).delete()
  }
}
