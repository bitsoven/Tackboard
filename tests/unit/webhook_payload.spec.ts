import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { buildReportPayload, buildSampleWebhookPayload } from '#services/webhook_service'

test.group('Webhook payload', () => {
  test('sample payload matches the delivered shape', ({ assert }) => {
    const sample = buildSampleWebhookPayload('report.updated')

    assert.deepEqual(Object.keys(sample), ['event', 'report', 'timestamp'])
    assert.equal(sample.event, 'report.updated')
    assert.isString(sample.timestamp)

    // Guard against drift: the sample must expose exactly the fields a real
    // delivery carries, so the admin UI never documents a stale shape.
    const real = buildReportPayload({
      id: 'x',
      projectId: 1,
      templateId: 2,
      title: 't',
      status: 'open',
      priority: 'medium',
      reporterEmail: 'a@b.co',
      pageUrl: 'https://example.com',
      createdAt: DateTime.fromISO('2026-01-01T00:00:00.000Z'),
      updatedAt: null,
    } as any)

    assert.deepEqual(Object.keys(sample.report).sort(), Object.keys(real).sort())
  })

  test('sample payload defaults to report.created', ({ assert }) => {
    assert.equal(buildSampleWebhookPayload().event, 'report.created')
  })
})

test.group('Webhook payload | date handling', () => {
  test('accepts ISO strings as well as Luxon DateTimes', ({ assert }) => {
    const fromStrings = buildReportPayload({
      id: 'x',
      createdAt: '2026-12-13T10:00:00.000Z',
      updatedAt: null,
    } as any)
    assert.equal(fromStrings.createdAt, '2026-12-13T10:00:00.000Z')
    assert.isNull(fromStrings.updatedAt)

    const fromDateTimes = buildReportPayload({
      id: 'x',
      createdAt: DateTime.fromISO('2026-12-13T10:00:00.000Z'),
      updatedAt: DateTime.fromISO('2026-12-13T11:00:00.000Z'),
    } as any)
    assert.equal(fromDateTimes.createdAt, '2026-12-13T10:00:00.000+00:00')
    assert.equal(fromDateTimes.updatedAt, '2026-12-13T11:00:00.000+00:00')
  })
})
