import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'users'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.boolean('notify_new_report').notNullable().defaultTo(true)
      table.boolean('notify_new_message').notNullable().defaultTo(true)
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('notify_new_report')
      table.dropColumn('notify_new_message')
    })
  }
}
