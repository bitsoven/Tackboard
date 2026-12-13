import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'webhook_subscriptions'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      // NULL = every widget/template in the project.
      table
        .integer('template_id')
        .unsigned()
        .nullable()
        .references('id')
        .inTable('report_templates')
        .onDelete('SET NULL')
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('template_id')
    })
  }
}
