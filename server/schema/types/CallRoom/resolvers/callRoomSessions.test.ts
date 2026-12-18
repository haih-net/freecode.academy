import { createRequire } from 'node:module'
import type { Request } from 'express'
import type { Knex } from 'knex'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createDatabase, migrateDatabase } from '../../../../database'
import { schema } from '../../../index'
import type { UserRecord } from '../../User/interfaces'

const { graphql } = createRequire(import.meta.url)(
  'graphql',
) as typeof import('graphql')

let db: Knex
beforeEach(async () => {
  db = createDatabase()
  await migrateDatabase(db)
})
afterEach(async () => {
  await db.destroy()
  vi.unstubAllEnvs()
})

async function query(currentUser: UserRecord | null) {
  return graphql({
    schema,
    source: `
      query Journal($roomId: ID!) {
        callRoomSessions(roomId: $roomId, limit: 2, offset: 0) {
          totalCount
          anonymousCount
          activeCount
          items {
            id
            userId
            participantName
            connectedAt
            disconnectedAt
          }
        }
      }
    `,
    variableValues: { roomId: 'room' },
    contextValue: { db, currentUser, req: {} as Request },
  })
}

it('shows room connection statistics and active sessions only to an active sudo user', async () => {
  const [admin] = await db<UserRecord>('User')
    .insert({
      id: 'admin',
      status: 'active',
      sudo: true,
      isAiAgent: false,
    })
    .returning('*')

  const regular = await db<UserRecord>('User')
    .where({ id: 'admin' })
    .update({ sudo: false })
    .returning('*')

  await db('CallRoom').insert({
    id: 'room',
    title: 'Комната',
    createdById: admin.id,
  })
  await db('CallSession').insert([
    {
      id: 'anonymous',
      roomId: 'room',
      userId: null,
      participantName: 'Аноним',
      connectedAt: new Date('2026-12-15T09:00:00.000Z'),
      disconnectedAt: new Date('2026-12-15T09:05:00.000Z'),
    },
    {
      id: 'user',
      roomId: 'room',
      userId: 'admin',
      participantName: 'Администратор',
      connectedAt: new Date('2026-12-15T10:00:00.000Z'),
      disconnectedAt: new Date('2026-12-15T10:10:00.000Z'),
    },
    {
      id: 'active',
      roomId: 'room',
      userId: null,
      participantName: 'Аноним',
      connectedAt: new Date('2026-12-15T11:00:00.000Z'),
      disconnectedAt: null,
    },
  ])

  expect((await query(null)).errors?.[0]?.message).toBe('Доступ запрещён')
  expect((await query(regular[0])).errors?.[0]?.message).toBe('Доступ запрещён')

  const result = await query(admin)
  expect(result.errors).toBeUndefined()
  expect(result.data?.callRoomSessions).toMatchObject({
    totalCount: 3,
    anonymousCount: 2,
    activeCount: 1,
    items: [
      {
        id: 'active',
        userId: null,
        participantName: 'Аноним',
        connectedAt: new Date('2026-12-15T11:00:00.000Z'),
        disconnectedAt: null,
      },
      {
        id: 'user',
        userId: 'admin',
        participantName: 'Администратор',
        connectedAt: new Date('2026-12-15T10:00:00.000Z'),
        disconnectedAt: new Date('2026-12-15T10:10:00.000Z'),
      },
    ],
  })
})
