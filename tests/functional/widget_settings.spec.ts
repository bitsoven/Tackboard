import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import User from '#models/user'
import Project from '#models/project'

test.group('Settings | widget page', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('shows the project requested in the query string', async ({ client, assert }) => {
    const user = await User.create({
      email: 'widget-projects@example.com',
      password: 'password123',
      fullName: 'Widget Projects',
      role: 'member',
    })
    const first = await Project.create({ name: 'First Project', slug: 'first', ownerId: user.id })
    const second = await Project.create({
      name: 'Second Project',
      slug: 'second',
      ownerId: user.id,
    })

    const defaultPage = await client.get('/settings/widget').loginAs(user)
    defaultPage.assertStatus(200)
    assert.include(defaultPage.text(), first.name)

    const explicit = await client.get(`/settings/widget?project=${second.id}`).loginAs(user)
    explicit.assertStatus(200)
    const html = explicit.text()
    // Selected project in props (and therefore its snippet), plus the picker list.
    assert.include(html, second.name)
    assert.isTrue(html.includes(`"id":${second.id}`))
  })

  test('ignores a project the user cannot access', async ({ client, assert }) => {
    const owner = await User.create({
      email: 'widget-owner@example.com',
      password: 'password123',
      fullName: 'Owner',
      role: 'member',
    })
    const outsider = await User.create({
      email: 'widget-outsider@example.com',
      password: 'password123',
      fullName: 'Outsider',
      role: 'member',
    })
    const mine = await Project.create({ name: 'Mine', slug: 'mine', ownerId: outsider.id })
    const foreign = await Project.create({ name: 'Foreign', slug: 'foreign', ownerId: owner.id })

    const res = await client.get(`/settings/widget?project=${foreign.id}`).loginAs(outsider)
    res.assertStatus(200)
    assert.include(res.text(), mine.name)
    assert.notInclude(res.text(), 'Foreign')
  })
})
