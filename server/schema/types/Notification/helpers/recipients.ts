import type { Knex } from 'knex'
import type { UserRecord } from '../../User/interfaces'

export interface NotificationRecipient {
  id: string
  email: string
  name: string
}

type RecipientRow = Pick<UserRecord, 'id' | 'email' | 'fullname' | 'username'>

const toRecipient = (
  row: RecipientRow & { email: string },
): NotificationRecipient => ({
  id: row.id,
  email: row.email.trim(),
  name: row.fullname?.trim() || row.username?.trim() || row.email.trim(),
})

/**
 * Получатели с адресом почты: подтверждённые email-контакты.
 * Пользователи без контакта попадают в выборку по legacy-колонке User.email,
 * чтобы письма не терялись, пока контакт не создан.
 */
export async function getEmailRecipients(
  db: Knex,
  userId?: string | null,
): Promise<NotificationRecipient[]> {
  const confirmed = db('Contact as c')
    .innerJoin('User as u', 'u.id', 'c.userId')
    .where({ 'c.type': 'email', 'c.confirmed': true })
    .whereNot('u.status', 'blocked')
    .select('u.id', 'c.value as email', 'u.fullname', 'u.username')

  if (userId) {
    confirmed.where('u.id', userId)
  }
  const legacy = db('User as u')
    .whereNotNull('u.email')
    .whereNot('u.status', 'blocked')
    .whereNotIn('u.id', db('Contact').select('userId').where({ type: 'email' }))
    .select('u.id', 'u.email', 'u.fullname', 'u.username')

  if (userId) {
    legacy.where('u.id', userId)
  }
  const rows = [...(await confirmed), ...(await legacy)]

  return rows
    .filter((row) => Boolean(String(row.email ?? '').trim()))
    .map((row) => toRecipient(row as RecipientRow & { email: string }))
}
