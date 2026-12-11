import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Screenshots fall back to an inline `data:image/...` URL when the storage disk
 * is unreachable, and page URLs can be long. Both overflow varchar(255) on
 * Postgres, which rejected the whole insert with a 500. SQLite ignores the
 * length limit, so only Postgres needs the change.
 */
export default class extends BaseSchema {
  protected tableName = 'reports'

  async up() {
    if (this.db.dialect.name !== 'postgres') return

    this.schema.alterTable(this.tableName, (table) => {
      table.text('screenshot_url').nullable().alter()
      table.text('page_url').nullable().alter()
    })
  }

  async down() {
    if (this.db.dialect.name !== 'postgres') return

    this.schema.alterTable(this.tableName, (table) => {
      table.string('screenshot_url').nullable().alter()
      table.string('page_url').nullable().alter()
    })
  }
}
