import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto'
import type { Request } from 'express'
import { GraphQLError } from 'graphql'
import jwt from 'jsonwebtoken'
import type { Knex } from 'knex'
import { errorReporter } from 'server/errorLogging'
import { getSiteOrigin } from 'server/helpers/getSiteOrigin'
import { sendEmail } from 'server/mail/sendEmail'
import { buildEmailLoginEmail } from '../../Notification/helpers/emailLoginEmail'
import type { EmailLoginCodeRecord, UserRecord } from '../interfaces'
import { createToken, jwtSecret } from './auth'
import { getPrimaryEmailContact, normalizeEmail, nowValue } from './contacts'
import { findUser } from './queries'

const LOGIN_TYPE = 'EmailLogin'
const CODE_LENGTH = 6
const DEFAULT_TTL_MINUTES = 15
const DEFAULT_ATTEMPT_COOLDOWN_SECONDS = 60
/** Пауза между письмами, чтобы кнопку нельзя было превратить в спам-рассылку. */
const RESEND_COOLDOWN_MS = 60_000

export function emailLoginTtlMinutes(): number {
  const minutes = Number(process.env.EMAIL_LOGIN_CODE_TTL_MINUTES)
  return Number.isFinite(minutes) && minutes > 0 ? minutes : DEFAULT_TTL_MINUTES
}

/** Пауза после неудачной попытки ввода кода — защита от перебора. */
export function emailLoginAttemptCooldownMs(): number {
  const seconds = Number(process.env.EMAIL_LOGIN_ATTEMPT_COOLDOWN_SECONDS)
  const value =
    Number.isFinite(seconds) && seconds >= 0
      ? seconds
      : DEFAULT_ATTEMPT_COOLDOWN_SECONDS

  return value * 1000
}

export function generateEmailLoginCode(): string {
  return String(randomInt(0, 10 ** CODE_LENGTH)).padStart(CODE_LENGTH, '0')
}

function hashCode(code: string): string {
  return createHmac('sha256', jwtSecret()).update(code.trim()).digest('hex')
}

function equalsHash(expectedHex: string, actualHex: string): boolean {
  const expected = Buffer.from(expectedHex, 'hex')
  const actual = Buffer.from(actualHex, 'hex')
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

/** Ссылка из письма подписана тем же секретом, что и сессионные токены. */
function createLoginToken(
  record: Pick<EmailLoginCodeRecord, 'id' | 'userId'>,
): string {
  return jwt.sign(
    { type: LOGIN_TYPE, id: record.id, userId: record.userId },
    jwtSecret(),
    { algorithm: 'HS256', expiresIn: emailLoginTtlMinutes() * 60 },
  )
}

function loginError(message: string, code = 'BAD_USER_INPUT'): GraphQLError {
  return new GraphQLError(message, { extensions: { code } })
}

function invalidCode(): GraphQLError {
  return loginError('Код недействителен или истёк')
}

/**
 * Ищет пользователя по почте или логину: и при запросе кода, и при входе
 * по коду можно указать любой из двух идентификаторов.
 */
async function findLoginUser(
  db: Knex,
  rawIdentifier: string,
): Promise<UserRecord | undefined> {
  const identifier = rawIdentifier.trim()
  if (!identifier) {
    return undefined
  }
  const where = identifier.includes('@')
    ? { email: normalizeEmail(identifier) }
    : { username: identifier }

  return findUser(db, where).first()
}

/** Адрес для письма: primary-контакт либо legacy-колонка User.email. */
async function loginEmail(db: Knex, user: UserRecord): Promise<string> {
  const contact = await getPrimaryEmailContact(db, user.id)
  const value = contact?.value ?? user.email ?? ''

  return normalizeEmail(value)
}

/**
 * Отправляет письмо с кодом и ссылкой для входа.
 * Принимает почту или логин, причину отказа возвращаем явной ошибкой.
 */
export async function requestEmailLogin(
  db: Knex,
  identifier: string,
  req: Request,
): Promise<void> {
  if (!identifier.trim()) {
    throw loginError('Укажите логин или электронную почту')
  }
  const user = await findLoginUser(db, identifier)
  if (!user) {
    throw loginError(
      'Пользователь с таким логином или почтой не найден',
      'NOT_FOUND',
    )
  }
  if (user.status === 'blocked') {
    throw loginError('Учётная запись заблокирована', 'FORBIDDEN')
  }
  const email = await loginEmail(db, user)
  if (!email) {
    throw loginError('У учётной записи не указана электронная почта')
  }
  const now = nowValue()
  const latest = await db<EmailLoginCodeRecord>('EmailLoginCode')
    .where({ userId: user.id })
    .orderBy('createdAt', 'desc')
    .first('createdAt')

  if (
    latest &&
    now.getTime() - new Date(latest.createdAt).getTime() < RESEND_COOLDOWN_MS
  ) {
    throw loginError(
      'Письмо уже отправлено. Повторите попытку через минуту.',
      'RATE_LIMITED',
    )
  }

  const code = generateEmailLoginCode()
  const record: EmailLoginCodeRecord = {
    id: randomUUID(),
    createdAt: now,
    userId: user.id,
    email,
    codeHash: hashCode(code),
    expiresAt: new Date(now.getTime() + emailLoginTtlMinutes() * 60_000),
    lockedUntil: null,
    usedAt: null,
  }

  await db('EmailLoginCode').insert(record)
  try {
    const { subject, html } = buildEmailLoginEmail(req, {
      email,
      token: createLoginToken(record),
      code,
      ttlMinutes: emailLoginTtlMinutes(),
    })

    await sendEmail({
      to: email,
      subject,
      text: html,
      siteUrl: getSiteOrigin(req),
    })
  } catch (error) {
    await db('EmailLoginCode').where({ id: record.id }).del()
    errorReporter.error('[email-login] письмо не отправлено', {
      userId: user.id,
      to: email,
      error,
    })
    throw loginError(
      'Не удалось отправить письмо для входа. Попробуйте позже.',
      'EMAIL_DELIVERY_FAILED',
    )
  }
}

/** Гасит все неиспользованные коды пользователя и выдаёт сессионный токен. */
async function issueSession(
  db: Knex,
  record: EmailLoginCodeRecord,
  now: Date,
): Promise<string> {
  const user = await db<UserRecord>('User').where({ id: record.userId }).first()
  if (!user || user.status === 'blocked') {
    throw loginError('Учётная запись недоступна', 'FORBIDDEN')
  }
  await db('EmailLoginCode')
    .where({ userId: record.userId })
    .whereNull('usedAt')
    .update({ usedAt: now })

  return createToken(user, db)
}

/**
 * Вход по коду из письма: логин или почта + 6-значный код, без пароля.
 * После неудачной попытки действует кулдаун, код одноразовый.
 */
export async function signinByEmailCode(
  db: Knex,
  identifier: string,
  rawCode: string,
): Promise<string> {
  const user = await findLoginUser(db, identifier)
  const code = rawCode.replace(/\s+/g, '')
  if (!user || !new RegExp('^\\d{' + CODE_LENGTH + '}$').test(code)) {
    throw invalidCode()
  }
  const record = await db<EmailLoginCodeRecord>('EmailLoginCode')
    .where({ userId: user.id })
    .whereNull('usedAt')
    .orderBy('createdAt', 'desc')
    .first()

  if (!record) {
    throw invalidCode()
  }
  const now = nowValue()
  if (
    record.lockedUntil &&
    new Date(record.lockedUntil).getTime() > now.getTime()
  ) {
    throw loginError('Слишком часто. Попробуйте позже.', 'RATE_LIMITED')
  }
  if (new Date(record.expiresAt).getTime() <= now.getTime()) {
    throw invalidCode()
  }
  if (!equalsHash(record.codeHash, hashCode(code))) {
    await db('EmailLoginCode')
      .where({ id: record.id })
      .update({
        lockedUntil: new Date(now.getTime() + emailLoginAttemptCooldownMs()),
      })
    throw loginError('Неверный код из письма')
  }
  return issueSession(db, record, now)
}

/** Вход по ссылке из письма: проверяем JWT и одноразовость записи. */
export async function signinByEmailToken(
  db: Knex,
  token: string,
): Promise<string> {
  let payload: jwt.JwtPayload | string
  try {
    payload = jwt.verify(token.trim(), jwtSecret(), {
      algorithms: ['HS256'],
    })
  } catch {
    throw loginError('Ссылка недействительна или истекла')
  }
  if (
    typeof payload === 'string' ||
    payload.type !== LOGIN_TYPE ||
    typeof payload.id !== 'string'
  ) {
    throw loginError('Ссылка недействительна')
  }
  const record = await db<EmailLoginCodeRecord>('EmailLoginCode')
    .where({ id: payload.id })
    .first()

  const now = nowValue()
  if (
    !record ||
    record.usedAt ||
    new Date(record.expiresAt).getTime() <= now.getTime()
  ) {
    throw loginError('Ссылка недействительна или истекла')
  }
  return issueSession(db, record, now)
}
