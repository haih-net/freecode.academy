import { builder } from '../../../builder'
import type {
  CallSessionJournalRecord,
  CallSessionLogRecord,
} from '../interfaces'
import { getCallRoom } from '../helpers/getCallRoom'
import { CallSessionJournal } from '../types'

interface CallCountRow {
  count: number | string
}

builder.queryField('callRoomSessions', (t) =>
  t.field({
    authScopes: { $all: { active: true, sudo: true } },
    type: CallSessionJournal,
    nullable: false,
    args: {
      roomId: t.arg.id({ required: true }),
      limit: t.arg.int({ required: true }),
      offset: t.arg.int({ required: true }),
    },
    resolve: async (
      _,
      { roomId, limit, offset },
      ctx,
    ): Promise<CallSessionJournalRecord> => {
      if (limit < 1 || limit > 100) {
        throw new Error('Размер страницы журнала должен быть от 1 до 100')
      }
      if (offset < 0) {
        throw new Error('Начало страницы журнала не может быть отрицательным')
      }

      await getCallRoom(ctx.db, roomId)
      const sessions = ctx.db<CallSessionLogRecord>('CallSession').where({
        roomId,
      })

      const count = async (
        change: (query: typeof sessions) => typeof sessions,
      ): Promise<number> => {
        const row = (await change(sessions.clone())
          .count<CallCountRow[]>({ count: '*' })
          .first()) as CallCountRow | undefined

        return Number(row?.count ?? 0)
      }

      const [items, totalCount, anonymousCount, activeCount] =
        await Promise.all([
          sessions
            .clone()
            .orderBy('connectedAt', 'desc')
            .orderBy('id', 'desc')
            .limit(limit)
            .offset(offset),
          count((query) => query),
          count((query) => query.whereNull('userId')),
          count((query) => query.whereNull('disconnectedAt')),
        ])

      return { items, totalCount, anonymousCount, activeCount }
    },
  }),
)
