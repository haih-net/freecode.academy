import { randomUUID } from 'node:crypto'
import { GraphQLError } from 'graphql'
import type { Knex } from 'knex'
import type { ContactRecord } from '../interfaces'

export const EMAIL_CONTACT_TYPE = 'email'

/** Knex converts Date to milliseconds for SQLite and keeps Date for PostgreSQL. */
export function nowValue(): Date {
  return new Date()
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase()
}

/**
 * Флаг управляет только отправкой писем и показом предупреждения в UI.
 * Запись контактов от него не зависит — Contact всегда источник правды.
 */
export function isContactConfirmationEnabled(): boolean {
  const value =
    process.env.VITE_CONTACT_CONFIRMATION_ENABLED?.trim().toLowerCase()

  return value === 'true' || value === '1'
}

/**
 * Начальное состояние подтверждения контакта.
 * Пока подтверждение не требуется, контакт считается подтверждённым,
 * чтобы включение флага не заставляло старых пользователей подтверждать почту.
 */
export function initialConfirmedState(): boolean {
  return !isContactConfirmationEnabled()
}

export async function getPrimaryEmailContact(
  db: Knex,
  userId: string,
): Promise<ContactRecord | undefined> {
  return db<ContactRecord>('Contact')
    .where({ userId, type: EMAIL_CONTACT_TYPE, isPrimary: true })
    .first()
}

export async function getEmailContact(
  db: Knex,
  userId: string,
): Promise<ContactRecord | undefined> {
  return db<ContactRecord>('Contact')
    .where({ userId, type: EMAIL_CONTACT_TYPE })
    .orderBy('isPrimary', 'desc')
    .first()
}

export async function upsertPrimaryEmailContact(
  db: Knex,
  userId: string,
  rawEmail: string,
  options: { confirmed: boolean },
): Promise<ContactRecord> {
  const value = normalizeEmail(rawEmail)
  const now = nowValue()
  const existing = await getPrimaryEmailContact(db, userId)
  if (existing) {
    const [updated] = await db<ContactRecord>('Contact')
      .where('id', existing.id)
      .update({
        value,
        confirmed: options.confirmed,
        confirmedAt: options.confirmed ? now : null,
        lastConfirmationSentAt: null,
        updatedAt: now,
      })
      .returning('*')

    return updated
  }
  const [created] = await db<ContactRecord>('Contact')
    .insert({
      id: randomUUID(),
      userId,
      type: EMAIL_CONTACT_TYPE,
      value,
      confirmed: options.confirmed,
      confirmedAt: options.confirmed ? now : null,
      isPrimary: true,
      createdAt: now,
      updatedAt: now,
    })
    .returning('*')

  return created
}

/**
 * Replaces the single email contact. Confirmation сбрасывается, если
 * подтверждение вообще требуется — иначе контакт сразу считается подтверждённым.
 */
export async function replacePrimaryEmailContact(
  db: Knex,
  userId: string,
  rawEmail: string,
): Promise<ContactRecord> {
  return upsertPrimaryEmailContact(db, userId, rawEmail, {
    confirmed: initialConfirmedState(),
  })
}

/** Удаляет email-контакт (используется при очистке почты в профиле). */
export async function deletePrimaryEmailContact(
  db: Knex,
  userId: string,
): Promise<void> {
  await db('Contact').where({ userId, type: EMAIL_CONTACT_TYPE }).del()
}

/**
 * Приводит primary email-контакт к новому значению.
 * Пустое значение удаляет контакт. Возвращает, изменилось ли что-то.
 */
export async function applyPrimaryEmailContact(
  db: Knex,
  userId: string,
  rawEmail: string | null | undefined,
): Promise<{ changed: boolean; value: string }> {
  const value = normalizeEmail(rawEmail ?? '')
  const contact = await getPrimaryEmailContact(db, userId)
  if (value === (contact?.value ?? '')) {
    return { changed: false, value }
  }
  if (!value) {
    if (contact) {
      await deletePrimaryEmailContact(db, userId)
    }
    return { changed: true, value }
  }
  const existing = await db('Contact')
    .where({ type: EMAIL_CONTACT_TYPE, value })
    .whereNot('userId', userId)
    .first('id')

  if (existing) {
    throw new GraphQLError('Электронная почта уже зарегистрирована', {
      extensions: { code: 'BAD_USER_INPUT' },
    })
  }
  await replacePrimaryEmailContact(db, userId, value)
  return { changed: true, value }
}
