import type { HttpContext } from '@adonisjs/core/http'
import { inject } from '@adonisjs/core'
import ApiKey from '#models/api_key'
import ReportTemplateService from '#services/report_template_service'
import { localizeTemplateForWidget, normalizeLocale } from '#services/template_localization_service'

@inject()
export default class WidgetConfigController {
  constructor(protected templateService: ReportTemplateService) {}

  async show({ request, response }: HttpContext) {
    const rawKey = (request.qs().key as string) || (request.input('key') as string)

    if (!rawKey) {
      return response.badRequest({ message: 'Missing API key (query param ?key=...)' })
    }

    const project = await ApiKey.findProjectByKey(rawKey)
    if (!project) {
      return response.unauthorized({ message: 'Invalid API key' })
    }

    const templates = await this.templateService.listForProject(project.id)
    const defaultTemplate =
      templates.find((t) => t.isDefault) ??
      templates[0] ??
      (await this.templateService.getForWidget(project.id))

    const locale = normalizeLocale(request.qs().locale ?? request.header('accept-language'))
    const localized = templates.map((t) => localizeTemplateForWidget(t, locale))
    const defaultLocalized = defaultTemplate
      ? localizeTemplateForWidget(defaultTemplate, locale)
      : null

    return response.json({
      data: {
        locale,
        project: {
          name: project.name,
          requireEmailVerification: !!project.requireEmailVerification,
        },
        template: defaultLocalized ?? localized[0] ?? null,
        templates: localized,
      },
    })
  }
}
