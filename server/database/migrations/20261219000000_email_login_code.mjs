/** @param {import('knex').Knex} db */
export async function up(db) {
  const sqlite = db.client.config.client === 'better-sqlite3'
  const date = (table, field, nullable = false) => {
    const column = sqlite
      ? table.bigInteger(field)
      : table.timestamp(field, { useTz: true })
    if (!nullable) column.notNullable()
    return column
  }

  // Одноразовые коды входа по электронной почте: хранится только HMAC-хеш.
  await db.schema.createTable('EmailLoginCode', (table) => {
    table.text('id').primary().notNullable()
    if (sqlite) {
      table
        .bigInteger('createdAt')
        .notNullable()
        .defaultTo(db.raw('(unixepoch() * 1000)'))
    } else {
      table
        .timestamp('createdAt', { useTz: true })
        .notNullable()
        .defaultTo(db.fn.now())
    }
    table
      .text('userId')
      .notNullable()
      .references('id')
      .inTable('User')
      .onDelete('CASCADE')
    table.text('email').notNullable()
    table.text('codeHash').notNullable()
    date(table, 'expiresAt')
    date(table, 'lockedUntil', true)
    date(table, 'usedAt', true)
    table.index('email')
    table.index('userId')
  })
}

/** @param {import('knex').Knex} db */
export async function down(db) {
  await db.schema.dropTableIfExists('EmailLoginCode')
}
