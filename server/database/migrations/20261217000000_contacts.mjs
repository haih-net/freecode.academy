import { randomUUID } from 'node:crypto'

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
  const dates = (table, updated = false) => {
    for (const field of updated ? ['createdAt', 'updatedAt'] : ['createdAt']) {
      if (sqlite) {
        table
          .bigInteger(field)
          .notNullable()
          .defaultTo(db.raw('(unixepoch() * 1000)'))
      } else {
        table
          .timestamp(field, { useTz: true })
          .notNullable()
          .defaultTo(db.fn.now())
      }
    }
  }

  await db.schema.createTable('Contact', (table) => {
    table.text('id').primary().notNullable()
    dates(table, true)
    table
      .text('userId')
      .notNullable()
      .references('id')
      .inTable('User')
      .onDelete('CASCADE')
    table.text('type').notNullable()
    table.text('value').notNullable()
    table.boolean('confirmed').notNullable().defaultTo(false)
    date(table, 'confirmedAt', true)
    table.boolean('isPrimary').notNullable().defaultTo(false)
    date(table, 'lastConfirmationSentAt', true)
    // Код подтверждения как альтернатива ссылке (ввод с другого устройства).
    // Срок жизни кода считается от lastConfirmationSentAt, хранится только хеш.
    table.text('confirmationCodeHash')
    // Блокировка после неудачной попытки ввода кода (защита от брутфорса).
    date(table, 'confirmationLockedUntil', true)
    table.unique(['type', 'value'])
    table.index('userId')
  })

  // Backfill contacts from the deprecated User.email column, including addresses
  // saved while contact confirmation was disabled. Existing addresses are treated
  // as confirmed so active users are not locked out.
  const now = sqlite ? Date.now() : new Date()
  const users = await db('User')
    .whereNotNull('email')
    .select('id', 'email', 'createdAt')
  for (const user of users) {
    const value = String(user.email ?? '')
      .trim()
      .toLowerCase()
    if (!value) continue
    const exists = await db('Contact')
      .where({ type: 'email', value })
      .first('id')
    if (exists) continue
    const createdAt = user.createdAt ?? now
    await db('Contact').insert({
      id: randomUUID(),
      userId: user.id,
      type: 'email',
      value,
      confirmed: true,
      confirmedAt: createdAt,
      isPrimary: true,
      createdAt,
      updatedAt: createdAt,
    })
  }

  if (!sqlite) {
    await db.raw(
      `COMMENT ON COLUMN "User"."email" IS 'DEPRECATED: use Contact table'`,
    )
  }
}

/** @param {import('knex').Knex} db */
export async function down(db) {
  await db.schema.dropTableIfExists('Contact')
}
