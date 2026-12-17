import { createHmac, randomInt, timingSafeEqual } from 'node:crypto'
import type { Request } from 'express'
import { GraphQLError } from 'graphql'
import jwt from 'jsonwebtoken'
import type { Knex } from 'knex'
import { errorReporter } from 'server/errorLogging'
import { getSiteOrigin } from 'server/helpers/getSiteOrigin'
import { sendEmail } from 'server/mail/sendEmail'
import { buildContactConfirmationEmail } from '../../Notification/helpers/contactConfirmationEmail'
import type { ContactRecord, UserRecord } from '../interfaces'
import { jwtSecret } from './auth'
import {
  EMAIL_CONTACT_TYPE,
  getPrimaryEmailContact,
  normalizeEmail,
  nowValue,
} from './contacts'

const DEFAULT_TTL_HOURS = 24
const DEFAULT_COOLDOWN_SECONDS = 60
const CONFIRMATION_TYPE = 'ContactConfirmation'
const DEFAULT_ATTEMPT_COOLDOWN_SECONDS = 60
const CODE_LENGTH = 6

interface ConfirmationPayload extends jwt.JwtPayload {
  type: typeof CONFIRMATION_TYPE
  contactId: string
  value: string
}

export function confirmationTtlHours(): number {
  const hours = Number(process.env.CONTACT_CONFIRMATION_TOKEN_TTL_HOURS)
  return Number.isFinite(hours) && hours > 0 ? hours : DEFAULT_TTL_HOURS
}

export function confirmationCooldownMs(): number {
  const seconds = Number(
    process.env.CONTACT_CONFIRMATION_RESEND_COOLDOWN_SECONDS,
  )

  return (
    (Number.isFinite(seconds) && seconds > 0
      ? seconds
      : DEFAULT_COOLDOWN_SECONDS) * 1000
  )
}

export function confirmationAttemptCooldownMs(): number {
  const seconds = Number(
    process.env.CONTACT_CONFIRMATION_ATTEMPT_COOLDOWN_SECONDS,
  )

  return (
    (Number.isFinite(seconds) && seconds >= 0
      ? seconds
      : DEFAULT_ATTEMPT_COOLDOWN_SECONDS) * 1000
  )
}

/** Шестизначный код подтверждения (0…999999 с ведущими нулями). */
export function generateConfirmationCode(): string {
  return String(randomInt(0, 10 ** CODE_LENGTH)).padStart(CODE_LENGTH, '0')
}

/** HMAC-хеш кода: без секрета перебор по дампу БД не поможет. */
function hashConfirmationCode(code: string): string {
  return createHmac('sha256', jwtSecret()).update(code.trim()).digest('hex')
}

function equalsHash(expectedHex: string, actualHex: string): boolean {
  const expected = Buffer.from(expectedHex, 'hex')
  const actual = Buffer.from(actualHex, 'hex')
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

/** Подписанный JWT-токен подтверждения; отдельной таблицы токенов нет. */
export function createConfirmationToken(contact: ContactRecord): string {
  return jwt.sign(
    {
      type: CONFIRMATION_TYPE,
      contactId: contact.id,
      value: contact.value,
    },
    jwtSecret(),
    { algorithm: 'HS256', expiresIn: `${confirmationTtlHours()}h` },
  )
}

/**
 * Отметка об отправке и сохранение хеша кода ставятся только после успешной
 * отправки письма. Счётчик неудачных попыток сбрасывается.
 */
export async function markConfirmationSent(
  db: Knex,
  contactId: string,
  code: string,
): Promise<void> {
  const now = nowValue()
  await db('Contact')
    .where('id', contactId)
    .update({
      lastConfirmationSentAt: now,
      confirmationCodeHash: hashConfirmationCode(code),
      confirmationLockedUntil: null,
      updatedAt: now,
    })
}

export async function confirmContactByToken(
  db: Knex,
  token: string,
): Promise<void> {
  let payload: jwt.JwtPayload | string
  try {
    payload = jwt.verify(token.trim(), jwtSecret(), {
      algorithms: ['HS256'],
    })
  } catch {
    throw new GraphQLError('Ссылка подтверждения недействительна или истекла', {
      extensions: { code: 'BAD_USER_INPUT' },
    })
  }
  if (
    typeof payload === 'string' ||
    payload.type !== CONFIRMATION_TYPE ||
    typeof payload.contactId !== 'string' ||
    typeof payload.value !== 'string'
  ) {
    throw new GraphQLError('Ссылка подтверждения недействительна', {
      extensions: { code: 'BAD_USER_INPUT' },
    })
  }
  const { contactId, value } = payload as ConfirmationPayload
  const contact = await db<ContactRecord>('Contact')
    .where('id', contactId)
    .first()

  if (!contact || contact.value !== value) {
    throw new GraphQLError('Ссылка подтверждения недействительна', {
      extensions: { code: 'BAD_USER_INPUT' },
    })
  }
  if (contact.confirmed) {
    throw new GraphQLError('Адрес уже подтверждён', {
      extensions: { code: 'BAD_USER_INPUT' },
    })
  }
  const now = nowValue()
  await db('Contact').where('id', contact.id).update({
    confirmed: true,
    confirmedAt: now,
    confirmationCodeHash: null,
    confirmationLockedUntil: null,
    updatedAt: now,
  })
}

/**
 * Подтверждение по коду из письма: email + 6-значный код.
 * Контакт идентифицируется по адресу, поэтому работает с любого устройства
 * без авторизации. После неудачной попытки действует кулдаун.
 */
export async function confirmContactByCode(
  db: Knex,
  rawEmail: string,
  rawCode: string,
): Promise<void> {
  const email = normalizeEmail(rawEmail)
  const code = rawCode.replace(/\s+/g, '')
  const invalid = new GraphQLError(
    'Код подтверждения недействителен или истёк',
    {
      extensions: { code: 'BAD_USER_INPUT' },
    },
  )

  if (!email || !/^\d+$/.test(code) || code.length !== CODE_LENGTH) {
    throw invalid
  }
  const contact = await db<ContactRecord>('Contact')
    .where({ type: EMAIL_CONTACT_TYPE, value: email })
    .orderBy('isPrimary', 'desc')
    .first()

  if (!contact) {
    throw invalid
  }
  if (contact.confirmed) {
    throw new GraphQLError('Адрес уже подтверждён', {
      extensions: { code: 'BAD_USER_INPUT' },
    })
  }
  if (!contact.confirmationCodeHash || !contact.lastConfirmationSentAt) {
    throw invalid
  }
  if (
    contact.confirmationLockedUntil &&
    new Date(contact.confirmationLockedUntil).getTime() > Date.now()
  ) {
    throw new GraphQLError('Слишком часто. Попробуйте позже.', {
      extensions: { code: 'RATE_LIMITED' },
    })
  }
  const codeExpiresAt =
    new Date(contact.lastConfirmationSentAt).getTime() +
    confirmationTtlHours() * 60 * 60 * 1000

  if (codeExpiresAt <= Date.now()) {
    throw invalid
  }
  if (!equalsHash(contact.confirmationCodeHash, hashConfirmationCode(code))) {
    await db('Contact')
      .where('id', contact.id)
      .update({
        confirmationLockedUntil: new Date(
          Date.now() + confirmationAttemptCooldownMs(),
        ),
        updatedAt: nowValue(),
      })
    throw new GraphQLError('Неверный код подтверждения', {
      extensions: { code: 'BAD_USER_INPUT' },
    })
  }
  const now = nowValue()
  await db('Contact').where('id', contact.id).update({
    confirmed: true,
    confirmedAt: now,
    confirmationCodeHash: null,
    confirmationLockedUntil: null,
    updatedAt: now,
  })
}

export function resendAvailableAt(contact: ContactRecord): Date | null {
  if (contact.confirmed || !contact.lastConfirmationSentAt) {
    return null
  }
  const available = new Date(
    contact.lastConfirmationSentAt.getTime() + confirmationCooldownMs(),
  )

  return available.getTime() > Date.now() ? available : null
}

function failureReason(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  const reason = message.replace(/\s+/g, ' ').trim()
  return reason.length > 200 ? `${reason.slice(0, 200)}…` : reason
}

/**
 * Логирует сбой доставки (всегда, в том числе в production) и превращает его
 * в GraphQL-ошибку, чтобы клиент показал её пользователю.
 */
export function toEmailDeliveryError(
  error: unknown,
  prefix: string,
): GraphQLError {
  return new GraphQLError(`${prefix} ${failureReason(error)}`, {
    extensions: { code: 'EMAIL_DELIVERY_FAILED' },
  })
}

export async function sendContactConfirmation(
  db: Knex,
  user: UserRecord,
  req: Request,
  options: { force?: boolean } = {},
): Promise<void> {
  const contact = await getPrimaryEmailContact(db, user.id)
  if (!contact) {
    throw new GraphQLError(
      'Не найден адрес электронной почты для подтверждения',
      { extensions: { code: 'BAD_USER_INPUT' } },
    )
  }
  if (contact.confirmed) {
    throw new GraphQLError('Адрес электронной почты уже подтверждён', {
      extensions: { code: 'BAD_USER_INPUT' },
    })
  }
  if (!options.force) {
    const available = resendAvailableAt(contact)
    if (available) {
      throw new GraphQLError('Письмо уже отправлено. Попробуйте позже.', {
        extensions: { code: 'RATE_LIMITED' },
      })
    }
  }
  const token = createConfirmationToken(contact)
  const code = generateConfirmationCode()
  const { subject, html } = buildContactConfirmationEmail(req, {
    email: contact.value,
    token,
    code,
  })

  try {
    await sendEmail({
      to: contact.value,
      subject,
      text: html,
      siteUrl: getSiteOrigin(req),
    })
  } catch (error) {
    errorReporter.error('[contact-confirmation] письмо не отправлено', {
      userId: user.id,
      to: contact.value,
      error,
    })
    throw toEmailDeliveryError(error, 'Не удалось отправить письмо:')
  }

  await markConfirmationSent(db, contact.id, code)
}

export async function resendContactConfirmation(
  db: Knex,
  user: UserRecord,
  req: Request,
): Promise<void> {
  await sendContactConfirmation(db, user, req)
}
