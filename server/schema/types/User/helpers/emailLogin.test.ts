import type { Request } from 'express'
import type { Knex } from 'knex'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createDatabase, migrateDatabase } from '../../../../database'
import { authenticate } from './auth'
import {
  requestEmailLogin,
  signinByEmailCode,
  signinByEmailToken,
} from './emailLogin'
import { insertUser } from './insertUser'

const { sendEmail } = vi.hoisted(() => ({
  sendEmail: vi.fn(
    async (_input: { to?: string; subject: string; html: string }) => undefined,
  ),
}))

vi.mock('server/mail/sendEmail', () => ({ sendEmail }))

const req = {
  protocol: 'https',
  get: (name: string) => (name === 'host' ? 'example.test' : undefined),
} as unknown as Request

const account = {
  username: 'login_user',
  email: 'Login@Example.test',
  password: 'Example123',
}

let db: Knex

beforeEach(async () => {
  db = createDatabase()
  await migrateDatabase(db)
  vi.stubEnv('JWT_SECRET', 'email-login-test-secret')
  vi.stubEnv('NEXT_PUBLIC_SITE_SIGNUP_STRATEGY', 'ANY')
  vi.stubEnv('USER_DEFAULT_STATUS', 'active')
  sendEmail.mockClear()
})

afterEach(async () => {
  await db.destroy()
  vi.unstubAllEnvs()
})

function sentHtml(): string {
  const call = sendEmail.mock.calls[0]
  if (!call) {
    throw new Error('email was not sent')
  }
  return String(call[0].html)
}

function sentCode(): string {
  const code = sentHtml().match(/email-code[^>]*>(\d{6})</)?.[1]
  if (!code) {
    throw new Error('code missing')
  }
  return code
}

function sentToken(): string {
  const token = sentHtml().match(/emailToken=([^"&<]+)/)?.[1]
  if (!token) {
    throw new Error('token missing')
  }
  return decodeURIComponent(token)
}

function wrongCode(code: string): string {
  return String((Number(code) + 1) % 1_000_000).padStart(6, '0')
}

it('emails a one-time code and signs the user in with it', async () => {
  const user = await insertUser(db, account)

  await requestEmailLogin(db, 'Login@Example.test', req)

  expect(sendEmail).toHaveBeenCalledTimes(1)
  expect(sendEmail.mock.calls[0][0]).toMatchObject({
    to: 'login@example.test',
    subject: 'Код для входа на сайт',
  })

  const code = sentCode()
  const token = await signinByEmailCode(db, 'login@example.test', code)
  expect(await authenticate(token, db)).toMatchObject({ id: user.id })

  // Код одноразовый: повторный вход тем же кодом невозможен.
  await expect(
    signinByEmailCode(db, 'login@example.test', code),
  ).rejects.toThrow('недействителен')
  expect(
    await db('EmailLoginCode').where({ userId: user.id }).first(),
  ).toMatchObject({ usedAt: expect.anything() })
})

it('accepts the login instead of the email for both the letter and the code', async () => {
  const user = await insertUser(db, account)

  await requestEmailLogin(db, 'login_user', req)
  expect(sendEmail.mock.calls[0][0]).toMatchObject({
    to: 'login@example.test',
  })

  const code = sentCode()
  const token = await signinByEmailCode(db, 'login_user', code)
  expect(await authenticate(token, db)).toMatchObject({ id: user.id })
})

it('finds the account regardless of the login case', async () => {
  const user = await insertUser(db, { ...account, username: 'Fi1osof' })

  await requestEmailLogin(db, 'fi1osof', req)
  expect(sendEmail.mock.calls[0][0]).toMatchObject({ to: 'login@example.test' })

  const token = await signinByEmailCode(db, 'FI1OSOF', sentCode())
  expect(await authenticate(token, db)).toMatchObject({ id: user.id })
})

it('signs the user in by the link token from the email exactly once', async () => {
  const user = await insertUser(db, account)
  await requestEmailLogin(db, account.email, req)

  const token = await signinByEmailToken(db, sentToken())
  expect(await authenticate(token, db)).toMatchObject({ id: user.id })

  await expect(signinByEmailToken(db, sentToken())).rejects.toThrow(
    'недействительна',
  )
})

it('rejects a wrong code and blocks further attempts with a cooldown', async () => {
  const user = await insertUser(db, account)
  await requestEmailLogin(db, account.email, req)
  const code = sentCode()

  await expect(
    signinByEmailCode(db, account.email, wrongCode(code)),
  ).rejects.toThrow('Неверный код из письма')

  const record = await db('EmailLoginCode').where({ userId: user.id }).first()
  expect(new Date(record.lockedUntil).getTime()).toBeGreaterThan(Date.now())
  await expect(signinByEmailCode(db, account.email, code)).rejects.toThrow(
    'Слишком часто',
  )

  // Кулдаун прошёл — верный код снова работает.
  await db('EmailLoginCode')
    .where({ userId: user.id })
    .update({ lockedUntil: null })
  const token = await signinByEmailCode(db, account.email, code)
  expect(await authenticate(token, db)).toMatchObject({ id: user.id })
})

it('reports an unknown address instead of pretending the letter was sent', async () => {
  const user = await insertUser(db, account)
  await requestEmailLogin(db, account.email, req)
  const code = sentCode()

  await db('EmailLoginCode')
    .where({ userId: user.id })
    .update({ expiresAt: new Date(Date.now() - 1000) })

  await expect(signinByEmailCode(db, account.email, code)).rejects.toThrow(
    'недействителен',
  )

  sendEmail.mockClear()
  await expect(
    requestEmailLogin(db, 'nobody@example.test', req),
  ).rejects.toThrow('не найден')
  expect(sendEmail).not.toHaveBeenCalled()
})

it('rejects blocked users and rate-limits repeated emails', async () => {
  await insertUser(db, { ...account, status: 'blocked' })
  await expect(requestEmailLogin(db, account.email, req)).rejects.toThrow(
    'заблокирована',
  )
  expect(sendEmail).not.toHaveBeenCalled()

  await db('User').update({ status: 'active' })
  await requestEmailLogin(db, account.email, req)
  await expect(requestEmailLogin(db, account.email, req)).rejects.toThrow(
    'Письмо уже отправлено',
  )
  expect(sendEmail).toHaveBeenCalledTimes(1)
})

it('rejects an account without an email address', async () => {
  await insertUser(db, { username: 'no_mail_user', password: 'Example123' })
  await expect(requestEmailLogin(db, 'no_mail_user', req)).rejects.toThrow(
    'не указана электронная почта',
  )
  expect(sendEmail).not.toHaveBeenCalled()
})
