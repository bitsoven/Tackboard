import { ReportTemplateSchema } from '#database/schema'
import type { BelongsTo, HasMany } from '@adonisjs/lucid/types/relations'
import { belongsTo, hasMany } from '@adonisjs/lucid/orm'
import Project from '#models/project'
import TemplateField, { jsonConsume, jsonPrepare } from '#models/template_field'
import { column } from '@adonisjs/lucid/orm'
import Report from '#models/report'

export default class ReportTemplate extends ReportTemplateSchema {
  @belongsTo(() => Project, {
    foreignKey: 'projectId',
  })
  declare project: BelongsTo<typeof Project>

  @hasMany(() => TemplateField, {
    foreignKey: 'reportTemplateId',
  })
  declare fields: HasMany<typeof TemplateField>

  @hasMany(() => Report, {
    foreignKey: 'templateId',
  })
  declare reports: HasMany<typeof Report>

  @column({ prepare: jsonPrepare, consume: jsonConsume })
  declare translations: Record<string, unknown> | null
}
