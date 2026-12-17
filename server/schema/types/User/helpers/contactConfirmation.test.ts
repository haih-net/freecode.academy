import type { Request } from 'express'
import type { Knex } from 'knex'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createDatabase, migrateDatabase } from '../../../../database'
import { insertUser } from './insertUser'
import {
  confirmContactByCode,
  confirmContactByToken,
  createConfirmationToken,
  resendContactConfirmation,
} from './contactConfirmation'
import { getPrimaryEmailContact, replacePrimaryEmailContact } from './contacts'
import { signup } from '../resolvers/signup'

const { sendEmail } = vi.hoisted(() => ({
  sendEmail: vi.fn(
    async (_input: { to?: string; subject: string; text: string }) => undefined,
  ),
}))

vi.mock('server/mail/sendEmail', () => ({ sendEmail }))

const req = {
  protocol: 'https',
  get: (name: string) => (name === 'host' ? 'example.test' : undefined),
} as unknown as Request

const account = {
  username: 'contact_user',
  email: 'User@Example.test',
  password: 'Example123',
}

let db: Knex

beforeEach(async () => {
  db = createDatabase()
  await migrateDatabase(db)
  vi.stubEnv('JWT_SECRET', 'contact-test-secret')
  vi.stubEnv('VITE_CONTACT_CONFIRMATION_ENABLED', 'true')
  vi.stubEnv('NEXT_PUBLIC_SITE_SIGNUP_STRATEGY', 'ANY')
  vi.stubEnv('USER_DEFAULT_STATUS', 'active')
  sendEmail.mockClear()
})

afterEach(async () => {
  await db.destroy()
  vi.unstubAllEnvs()
})

it('creates an unconfirmed email contact when confirmation is enabled', async () => {
  const user = await insertUser(db, account)
  const contact = await getPrimaryEmailContact(db, user.id)
  expect(contact).toMatchObject({
    type: 'email',
    value: 'user@example.test',
    confirmed: false,
    isPrimary: true,
  })
})

it('always creates a contact and treats it as confirmed while confirmation is disabled', async () => {
  vi.stubEnv('VITE_CONTACT_CONFIRMATION_ENABLED', '')
  const user = await insertUser(db, account)
  expect(await getPrimaryEmailContact(db, user.id)).toMatchObject({
    value: 'user@example.test',
    confirmed: true,
  })
})

it('confirms the contact by token and rejects a reused token', async () => {
  const user = await insertUser(db, account)
  const contact = await getPrimaryEmailContact(db, user.id)
  if (!contact) {
    throw new Error('contact missing')
  }
  const token = await createConfirmationToken(contact)

  await confirmContactByToken(db, token)
  expect((await getPrimaryEmailContact(db, user.id))?.confirmed).toBe(true)

  await expect(confirmContactByToken(db, token)).rejects.toThrow(
    'уже подтверждён',
  )
})

it('resets confirmation when the email contact is replaced', async () => {
  const user = await insertUser(db, account)
  const contact = await getPrimaryEmailContact(db, user.id)
  if (!contact) {
    throw new Error('contact missing')
  }
  const token = await createConfirmationToken(contact)
  await confirmContactByToken(db, token)
  expect((await getPrimaryEmailContact(db, user.id))?.confirmed).toBe(true)

  await replacePrimaryEmailContact(db, user.id, 'New@Example.test')
  expect(await getPrimaryEmailContact(db, user.id)).toMatchObject({
    value: 'new@example.test',
    confirmed: false,
  })
})

it('sends a confirmation email on signup and enforces the resend cooldown', async () => {
  const ctx = { db, currentUser: null, req }
  await signup(account, ctx)

  expect(sendEmail).toHaveBeenCalledTimes(1)
  expect(sendEmail.mock.calls[0][0]).toMatchObject({
    to: 'user@example.test',
    subject: 'Подтвердите адрес электронной почты',
  })

  const user = (await db('User')
    .where('username', account.username)
    .first()) as {
    id: string
  }

  await expect(
    resendContactConfirmation(db, user as never, req),
  ).rejects.toThrow('уже отправлено')
})

it('rejects resend when the email contact is missing instead of returning success', async () => {
  const user = await insertUser(db, account)
  await db('Contact').where({ userId: user.id }).del()

  await expect(
    resendContactConfirmation(db, user as never, req),
  ).rejects.toThrow('Не найден адрес электронной почты')
})

it('throws a GraphQL delivery error, logs it and keeps the cooldown untouched', async () => {
  const user = await insertUser(db, account)
  sendEmail.mockRejectedValueOnce(
    new Error('connect ECONNREFUSED 127.0.0.1:1025'),
  )
  const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined)

  try {
    await expect(
      resendContactConfirmation(db, user as never, req),
    ).rejects.toThrow('Не удалось отправить письмо: connect ECONNREFUSED')

    expect(logged).toHaveBeenCalled()
    expect(
      (await getPrimaryEmailContact(db, user.id))?.lastConfirmationSentAt,
    ).toBeNull()
  } finally {
    logged.mockRestore()
  }
})

it('propagates the delivery error from signup instead of pretending success', async () => {
  sendEmail.mockRejectedValueOnce(new Error('SMTP down'))
  const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const ctx = { db, currentUser: null, req }

  try {
    await expect(signup(account, ctx)).rejects.toThrow(
      'Аккаунт создан, но письмо с подтверждением не отправлено:',
    )
  } finally {
    logged.mockRestore()
  }
  expect(
    await db('User').where({ username: account.username }).first('id'),
  ).toBeTruthy()
})

it('confirms by the 6-digit code from the email and rejects a wrong code', async () => {
  const ctx = { db, currentUser: null, req }
  await signup(account, ctx)

  const html = String(sendEmail.mock.calls[0][0].text)
  const code = html.match(/font-size:20px[^>]*>(\d{6})</)?.[1]
  expect(code).toMatch(/^\d{6}$/)
  if (!code) {
    throw new Error('code missing')
  }
  const wrong = String((Number(code) + 1) % 1_000_000).padStart(6, '0')

  await expect(
    confirmContactByCode(db, 'user@example.test', wrong),
  ).rejects.toThrow('Неверный код подтверждения')

  const user = (await db('User')
    .where('username', account.username)
    .first()) as {
    id: string
  }

  const locked = await getPrimaryEmailContact(db, user.id)
  expect(
    new Date(locked?.confirmationLockedUntil ?? 0).getTime(),
  ).toBeGreaterThan(Date.now())
  await expect(
    confirmContactByCode(db, 'user@example.test', code),
  ).rejects.toThrow('Слишком часто')

  // Кулдаун прошёл — верный код подтверждает контакт.
  await db('Contact')
    .where({ userId: user.id })
    .update({ confirmationLockedUntil: null })
  await confirmContactByCode(db, 'User@Example.test', code)
  const contact = await getPrimaryEmailContact(db, user.id)
  expect(contact).toMatchObject({
    confirmed: true,
    confirmationCodeHash: null,
    confirmationLockedUntil: null,
  })
})
