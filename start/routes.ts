/*
|--------------------------------------------------------------------------
| Routes file
|--------------------------------------------------------------------------
|
| The routes file is used for defining the HTTP routes.
|
*/

import { middleware } from '#start/kernel'
import { controllers } from '#generated/controllers'
import router from '@adonisjs/core/services/router'

router.get('/', [() => import('#controllers/overview_controller'), 'index']).as('home')

// Public widget template endpoint (no auth, key via query)
router
  .get('/api/public/widget/templates', [
    () => import('#controllers/widget_templates_controller'),
    'show',
  ])
  .as('api.public.widget.templates')

// Public widget runtime config (template schema + project config)
router
  .get('/api/public/widget/config', [() => import('#controllers/widget_config_controller'), 'show'])
  .as('api.public.widget.config')

router
  .group(() => {
    router.get('signup', [controllers.NewAccount, 'create'])
    router.post('signup', [controllers.NewAccount, 'store'])

    router.get('login', [controllers.Session, 'create'])
    router.post('login', [controllers.Session, 'store'])

    router.get('forgot-password', [controllers.PasswordReset, 'showForgot']).as('password.forgot')
    router
      .post('forgot-password', [controllers.PasswordReset, 'sendReset'])
      .as('password.email')
      .use(middleware.rateLimit())
    router.post('reset-password', [controllers.PasswordReset, 'reset']).as('password.reset')
  })
  .use(middleware.guest())

router
  .group(() => {
    router.post('logout', [controllers.Session, 'destroy'])
  })
  .use(middleware.auth())

// Projects — dashboard list + creation (Inertia)
router
  .group(() => {
    router
      .get('/projects', [() => import('#controllers/projects_controller'), 'index'])
      .as('projects.index')
    router
      .get('/projects/:id', [() => import('#controllers/projects_controller'), 'show'])
      .as('projects.show')
    router
      .post('/projects', [() => import('#controllers/projects_controller'), 'store'])
      .as('projects.store')
  })
  .use(middleware.auth())

// Admin template management (requires session auth) — JSON API
router
  .group(() => {
    router
      .get('/api/projects/:id/templates', [
        () => import('#controllers/report_templates_controller'),
        'index',
      ])
      .as('api.projects.templates.index')
    router
      .post('/api/projects/:id/templates', [
        () => import('#controllers/report_templates_controller'),
        'store',
      ])
      .as('api.projects.templates.store')
    router
      .put('/api/templates/:id', [
        () => import('#controllers/report_templates_controller'),
        'update',
      ])
      .as('api.templates.update')
    router
      .delete('/api/templates/:id', [
        () => import('#controllers/report_templates_controller'),
        'destroy',
      ])
      .as('api.templates.destroy')
  })
  .use(middleware.auth())

// Admin template UI (Inertia pages)
router
  .group(() => {
    router
      .get('/projects/:projectId/templates', [
        () => import('#controllers/template_pages_controller'),
        'index',
      ])
      .as('templates.index')
    router
      .get('/projects/:projectId/templates/create', [
        () => import('#controllers/template_pages_controller'),
        'create',
      ])
      .as('templates.create')
    router
      .get('/projects/:projectId/create', [
        () => import('#controllers/template_pages_controller'),
        'create',
      ])
      .as('templates.create.alias')
    router
      .post('/projects/:projectId/templates', [
        () => import('#controllers/template_pages_controller'),
        'store',
      ])
      .as('templates.store')
    router
      .get('/templates/:id/edit', [() => import('#controllers/template_pages_controller'), 'edit'])
      .as('templates.edit')
    router
      .put('/templates/:id', [() => import('#controllers/template_pages_controller'), 'update'])
      .as('templates.update')
    router
      .delete('/templates/:id', [() => import('#controllers/template_pages_controller'), 'destroy'])
      .as('templates.destroy')
  })
  .use(middleware.auth())

// Reports — public ingest + proxy + presign
router
  .post('/api/public/reports', [() => import('#controllers/public_reports_controller'), 'store'])
  .use([middleware.rateLimit(), middleware.originCheck()])
router.get('/api/public/reports/presign', [
  () => import('#controllers/public_reports_controller'),
  'presign',
])
router.get('/api/public/proxy-image', [
  () => import('#controllers/public_reports_controller'),
  'proxyImage',
])
router.get('/api/public/reports/verify/:token', [
  () => import('#controllers/public_reports_controller'),
  'verify',
])

// Human-friendly verification page (shown after clicking the magic link in email)
router.get('/verify/:token', [() => import('#controllers/public_reports_controller'), 'verifyPage'])

// Reports — admin (requires session auth)
router
  .group(() => {
    router
      .get('/api/reports', [() => import('#controllers/admin_reports_controller'), 'index'])
      .as('api.reports.index')
    router
      .get('/api/reports/:id', [() => import('#controllers/admin_reports_controller'), 'show'])
      .as('api.reports.show')
    router
      .patch('/api/reports/:id', [() => import('#controllers/admin_reports_controller'), 'update'])
      .as('api.reports.update')
    router
      .post('/api/reports/:id/messages', [
        () => import('#controllers/messages_controller'),
        'store',
      ])
      .as('api.reports.messages.store')
  })
  .use(middleware.auth())

// Inbound email webhook (public, protected by shared secret when configured)
router
  .post('/api/webhooks/inbound-email', [
    () => import('#controllers/webhook_controller'),
    'inboundEmail',
  ])
  .as('api.webhooks.inbound-email')

// Public reporter portal (token-based, no login)
router
  .get('/portal/:reply_to_token', [() => import('#controllers/portal_controller'), 'show'])
  .as('portal.show')
router
  .post('/portal/:reply_to_token/messages', [
    () => import('#controllers/portal_controller'),
    'store',
  ])
  .as('portal.messages.store')

// Reports — UI (Inertia)
router
  .group(() => {
    router
      .get('/reports', [() => import('#controllers/report_pages_controller'), 'index'])
      .as('reports.index')
    router
      .post('/reports', [() => import('#controllers/report_pages_controller'), 'store'])
      .as('reports.store')
    router
      .get('/reports/:id', [() => import('#controllers/report_pages_controller'), 'show'])
      .as('reports.show')
    router
      .patch('/reports/:id', [() => import('#controllers/report_pages_controller'), 'update'])
      .as('reports.update')
    router
      .get('/reports/:id/screenshot', [
        () => import('#controllers/report_pages_controller'),
        'screenshot',
      ])
      .as('reports.screenshot')
  })
  .use(middleware.auth())

// Integrations — settings page + management actions (Inertia)
router
  .group(() => {
    router
      .get('/projects/:projectId/integrations', [
        () => import('#controllers/integration_pages_controller'),
        'index',
      ])
      .as('integrations.index')
    router.post('/projects/:projectId/integrations/api-keys', [
      () => import('#controllers/integrations_controller'),
      'storeApiKey',
    ])
    router.post('/projects/:projectId/integrations/api-keys/:id/revoke', [
      () => import('#controllers/integrations_controller'),
      'revokeApiKey',
    ])
    router.post('/projects/:projectId/integrations/webhooks', [
      () => import('#controllers/integrations_controller'),
      'storeWebhook',
    ])
    router.post('/projects/:projectId/integrations/webhooks/:id/delete', [
      () => import('#controllers/integrations_controller'),
      'destroyWebhook',
    ])
  })
  .use(middleware.auth())

// Team management (Inertia)
router
  .group(() => {
    router
      .get('/projects/:projectId/team', [() => import('#controllers/team_controller'), 'index'])
      .as('team.index')
    router
      .post('/projects/:projectId/team/invite', [
        () => import('#controllers/team_controller'),
        'invite',
      ])
      .as('team.invite')
    router
      .post('/projects/:projectId/team/:memberId/remove', [
        () => import('#controllers/team_controller'),
        'remove',
      ])
      .as('team.remove')
    router
      .patch('/projects/:projectId/team/:memberId/role', [
        () => import('#controllers/team_controller'),
        'changeRole',
      ])
      .as('team.role')
  })
  .use(middleware.auth())

// Public invite acceptance
router
  .get('/accept-invite', [() => import('#controllers/team_controller'), 'showAccept'])
  .as('team.accept')

// Settings — account settings + per-project settings (Inertia)
router
  .group(() => {
    router
      .get('/settings/widget', [
        () => import('#controllers/integration_pages_controller'),
        'widget',
      ])
      .as('settings.widget')
    router
      .get('/settings/team', [() => import('#controllers/team_controller'), 'settingsIndex'])
      .as('team.settings')
      .use(middleware.auth())
    router
      .get('/settings/roles', [() => import('#controllers/settings_controller'), 'roles'])
      .as('settings.roles')
    router
      .get('/settings/notifications', [
        () => import('#controllers/settings_controller'),
        'notifications',
      ])
      .as('settings.notifications')
    router
      .patch('/settings/notifications', [
        () => import('#controllers/settings_controller'),
        'updateNotifications',
      ])
      .as('settings.notifications.update')
    router
      .get('/settings', [() => import('#controllers/settings_controller'), 'index'])
      .as('settings.index')
    router
      .patch('/settings', [() => import('#controllers/settings_controller'), 'update'])
      .as('settings.update')
    router
      .get('/projects/:id/settings', [
        () => import('#controllers/settings_controller'),
        'projectIndex',
      ])
      .as('projects.settings.index')
    router
      .patch('/projects/:id/settings', [
        () => import('#controllers/settings_controller'),
        'projectUpdate',
      ])
      .as('projects.settings.update')
    router
      .delete('/projects/:id/settings', [
        () => import('#controllers/settings_controller'),
        'projectDestroy',
      ])
      .as('projects.settings.destroy')
  })
  .use(middleware.auth())
