import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'report_templates'

  async up() {
    this.schema.alterTable('report_templates', (table) => {
      table.json('translations').nullable()
    })
    this.schema.alterTable('template_fields', (table) => {
      table.json('translations').nullable()
    })
  }

  async down() {
    this.schema.alterTable('template_fields', (table) => {
      table.dropColumn('translations')
    })
    this.schema.alterTable('report_templates', (table) => {
      table.dropColumn('translations')
    })
  }
}
