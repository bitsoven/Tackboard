import type { HttpContext } from '@adonisjs/core/http'
import { inject } from '@adonisjs/core'
import Project from '#models/project'
import TeamService from '#services/team_service'
import ApiKeyService from '#services/api_key_service'
import WebhookService, { buildSampleWebhookPayload } from '#services/webhook_service'
import ReportTemplateService from '#services/report_template_service'
import ProjectService from '#services/project_service'
import ApiKeyTransformer from '#transformers/api_key_transformer'
import WebhookTransformer from '#transformers/webhook_transformer'

async function findProjectOrFail(param: string | number): Promise<Project> {
  const str = String(param)
  if (/^\d+$/.test(str)) {
    const byId = await Project.find(Number(str))
    if (byId) return byId
  }
  const bySlug = await Project.findBy('slug', str)
  if (bySlug) return bySlug
  return Project.findOrFail(param as any)
}

@inject()
export default class IntegrationPagesController {
  constructor(protected templateService: ReportTemplateService) {}

  async index({ inertia, params, auth, session }: HttpContext) {
    const user = auth.user!
    const project = await findProjectOrFail(params.projectId)
    if (!(await TeamService.canAccess(project.id, user.id, user.role))) {
      return inertia.render('errors/not_found' as any, {} as any)
    }

    const apiKeys = await ApiKeyService.listForProject(project.id)
    const webhooks = await WebhookService.listForProject(project.id)
    const templates = await this.templateService.listSummaries(project.id)
    const appUrl = process.env.APP_URL ?? 'http://localhost:3333'
    const apiKeyRaw = (session.flashMessages.get('apiKeyRaw') as string | undefined) ?? null

    return inertia.render(
      'integrations/index' as any,
      {
        project: { id: project.id, name: project.name, slug: project.slug },
        apiKeys: apiKeys.map((k) => new ApiKeyTransformer(k).toObject()),
        webhooks: webhooks.map((w) => new WebhookTransformer(w).toObject()),
        templates,
        webhookSample: buildSampleWebhookPayload(),
        appUrl,
        apiKeyRaw,
        breadcrumb: [{ label: 'Settings', href: '/settings' }, { label: 'Integrations' }],
      } as any
    )
  }

  /**
   * Widget install page (Figma: Widget Install). Presents the embed snippet for
   * the user's first accessible project with setup steps and a live preview.
   */
  async widget({ inertia, request, auth }: HttpContext) {
    const user = auth.user!
    const projects = await ProjectService.listForUser(user.id, user.role)

    // ?project=<id> lets the page be used for any project, not just the first.
    const requestedId = Number(request.input('project'))
    const project =
      projects.find((candidate) => candidate.id === requestedId) ?? projects[0] ?? null

    if (!project) return inertia.render('errors/not_found' as any, {} as any)
    if (!(await TeamService.canAccess(project.id, user.id, user.role))) {
      return inertia.render('errors/not_found' as any, {} as any)
    }

    const apiKeys = await ApiKeyService.listForProject(project.id)
    const appUrl = process.env.APP_URL ?? 'http://localhost:3333'

    return inertia.render(
      'settings/widget' as any,
      {
        project: { id: project.id, name: project.name, slug: project.slug },
        projects: projects.map((p) => ({ id: p.id, name: p.name })),
        apiKeys: apiKeys.map((k) => new ApiKeyTransformer(k).toObject()),
        appUrl,
        breadcrumb: [{ label: 'Settings' }, { label: 'Widget' }],
      } as any
    )
  }
}
