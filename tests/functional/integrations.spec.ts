import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import http from 'node:http'
import User from '#models/user'
import Project from '#models/project'
import ApiKey from '#models/api_key'
import AllowedOrigin from '#models/allowed_origin'
import ReportTemplate from '#models/report_template'
import WebhookSubscription from '#models/webhook_subscription'

test.group('Integrations', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('outbound webhook fires with correct payload shape on report status change', async ({
    client,
    assert,
  }) => {
    const received: any[] = []
    const server = http.createServer((req, res) => {
      let body = ''
      req.on('data', (chunk) => (body += chunk))
      req.on('end', () => {
        try {
          received.push(JSON.parse(body))
        } catch {}
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ ok: true }))
      })
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()))
    const port = (server.address() as any).port
    const url = `http://127.0.0.1:${port}/webhook`

    const user = await User.create({
      email: 'int@example.com',
      password: 'password123',
      fullName: 'Int',
      role: 'admin',
    })
    const project = await Project.create({
      name: 'Int Project',
      slug: 'int-project',
      ownerId: user.id,
    })
    const { rawKey } = await ApiKey.generate(project.id, 'int')
    await AllowedOrigin.create({ projectId: project.id, origin: 'http://localhost:3000' })
    await ReportTemplate.create({ projectId: project.id, name: 'T', isDefault: true })
    await WebhookSubscription.create({
      projectId: project.id,
      url,
      events: ['report.updated'],
      secret: 'supersecretsign',
      active: true,
    })

    // Ingest a report (subscribed only to report.updated, so no delivery yet)
    const res = await client
      .post(`/api/public/reports?key=${rawKey}`)
      .header('Origin', 'http://localhost:3000')
      .json({ title: 'Bug', reporterEmail: 'user@example.com', fieldValues: {} })
    res.assertStatus(201)
    const reportId = res.body().data.id

    // Update status/priority as admin
    const patch = await client
      .patch(`/api/reports/${reportId}`)
      .loginAs(user)
      .json({ status: 'resolved', priority: 'high' })
    patch.assertStatus(200)

    await new Promise((r) => setTimeout(r, 300))

    assert.lengthOf(received, 1)
    const payload = received[0]
    assert.equal(payload.event, 'report.updated')
    assert.equal(payload.report.id, reportId)
    assert.equal(payload.report.projectId, project.id)
    assert.equal(payload.report.status, 'resolved')
    assert.equal(payload.report.priority, 'high')
    assert.isString(payload.timestamp)
    assert.equal(payload.report.title, 'Bug')

    server.closeAllConnections()
    server.close()
  })
})

test.group('Integrations | webhook payload example', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('the Integrations page ships an example webhook payload', async ({ client, assert }) => {
    const user = await User.create({
      email: 'example-payload@example.com',
      password: 'password123',
      fullName: 'Example Payload',
      role: 'admin',
    })
    const project = await Project.create({
      name: 'Payload Project',
      slug: 'payload-project',
      ownerId: user.id,
    })

    const res = await client.get(`/projects/${project.id}/integrations`).loginAs(user)
    res.assertStatus(200)

    // The sample is built from the real delivery shape, so its fields must reach
    // the page (used by the "Example payload" block).
    assert.include(res.text(), 'Checkout button does nothing')
    assert.include(res.text(), 'report.created')
    assert.include(res.text(), 'webhookSample')
  })
})

test.group('Integrations | webhook template filter', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('only the webhook bound to the report widget fires', async ({ client, assert }) => {
    const received: string[] = []
    const server = http.createServer((req, res) => {
      let body = ''
      req.on('data', (chunk) => (body += chunk))
      req.on('end', () => {
        received.push(body)
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end('{"ok":true}')
      })
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()))
    const port = (server.address() as any).port
    const url = `http://127.0.0.1:${port}/hook`

    const user = await User.create({
      email: 'filter@example.com',
      password: 'password123',
      fullName: 'Filter',
      role: 'admin',
    })
    const project = await Project.create({
      name: 'Filter Project',
      slug: 'filter-project',
      ownerId: user.id,
    })
    const { rawKey } = await ApiKey.generate(project.id, 'filter')
    const bugTemplate = await ReportTemplate.create({
      projectId: project.id,
      name: 'Bug Report',
      isDefault: true,
    })
    const featureTemplate = await ReportTemplate.create({
      projectId: project.id,
      name: 'Feature Request',
      isDefault: false,
    })

    // One webhook for every widget, one only for feature requests.
    await WebhookSubscription.create({
      projectId: project.id,
      url,
      events: ['report.created'],
      secret: 'filter-secret-one',
      active: true,
      templateId: null,
    })
    await WebhookSubscription.create({
      projectId: project.id,
      url,
      events: ['report.created'],
      secret: 'filter-secret-two',
      active: true,
      templateId: featureTemplate.id,
    })

    const ingest = (title: string, templateId: number) =>
      client
        .post(`/api/public/reports?key=${rawKey}`)
        .header('Origin', 'http://localhost:3000')
        .json({ title, reporterEmail: 'user@example.com', templateId, fieldValues: {} })

    // A bug report must only reach the catch-all webhook.
    const bug = await ingest('Bug report', bugTemplate.id)
    bug.assertStatus(201)
    await new Promise((r) => setTimeout(r, 300))
    assert.lengthOf(received, 1)

    // A feature request reaches both.
    const feature = await ingest('Feature request', featureTemplate.id)
    feature.assertStatus(201)
    await new Promise((r) => setTimeout(r, 300))
    assert.lengthOf(received, 3)

    server.closeAllConnections()
    server.close()
  })
})
