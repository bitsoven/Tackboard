import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import User from '#models/user'

test.group('Settings | roles and notifications', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('roles page lists the capability matrix', async ({ client, assert }) => {
    const user = await User.create({
      email: 'roles@example.com',
      password: 'password123',
      fullName: 'Roles',
      role: 'member',
    })

    const res = await client.get('/settings/roles').loginAs(user)
    res.assertStatus(200)
    // Capabilities arrive as page props and drive the table.
    assert.include(res.text(), 'Manage team')
    assert.include(res.text(), 'Project settings')
  })

  test('notification preferences render and can be toggled', async ({ client, assert }) => {
    const user = await User.create({
      email: 'notify@example.com',
      password: 'password123',
      fullName: 'Notify',
      role: 'member',
    })

    const page = await client.get('/settings/notifications').loginAs(user)
    page.assertStatus(200)
    assert.include(page.text(), 'notifyNewReport')

    const res = await client
      .patch('/settings/notifications')
      .loginAs(user)
      .withCsrfToken()
      .json({ notifyNewReport: false, notifyNewMessage: true })
    res.assertStatus(200)

    await user.refresh()
    assert.isFalse(user.notifyNewReport)
    assert.isTrue(user.notifyNewMessage)
  })
})
