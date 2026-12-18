/** @param {import('knex').Knex} db */
export async function up(db) {
  const sqlite = db.client.config.client === 'better-sqlite3'
  const date = (table, field, nullable = false) => {
    const column = sqlite
      ? table.bigInteger(field)
      : table.timestamp(field, { useTz: true })
    if (!nullable) column.notNullable()
  }

  await db.schema.createTable('CallSession', (table) => {
    table.text('id').primary().notNullable()
    table
      .text('roomId')
      .notNullable()
      .references('id')
      .inTable('CallRoom')
      .onDelete('CASCADE')
    table.text('userId').references('id').inTable('User').onDelete('SET NULL')
    table.text('participantName').notNullable()
    date(table, 'connectedAt')
    date(table, 'disconnectedAt', true)
    table.index(['roomId', 'connectedAt'])
  })
}

/** @param {import('knex').Knex} db */
export async function down(db) {
  await db.schema.dropTable('CallSession')
}
