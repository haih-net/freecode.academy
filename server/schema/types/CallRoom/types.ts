import { builder } from '../../builder'
import type {
  CallRoomRecord,
  CallIceServer,
  CallSessionDate,
  CallSessionJournalRecord,
  CallSessionLogRecord,
} from './interfaces'
import { getCallIceServers } from './helpers/getCallIceServers'

const asDate = (value: CallSessionDate): Date =>
  value instanceof Date ? value : new Date(value)

const CallIceServerType = builder
  .objectRef<CallIceServer>('CallIceServer')
  .implement({
    fields: (t) => ({
      urls: t.exposeStringList('urls', { nullable: false }),
      username: t.exposeString('username', { nullable: true }),
      credential: t.exposeString('credential', { nullable: true }),
    }),
  })

export const CallSessionLog = builder
  .objectRef<CallSessionLogRecord>('CallSessionLog')
  .implement({
    fields: (t) => ({
      id: t.exposeID('id', { nullable: false }),
      userId: t.exposeID('userId', { nullable: true }),
      participantName: t.exposeString('participantName', { nullable: false }),
      connectedAt: t.field({
        type: 'DateTime',
        nullable: false,
        resolve: (session) => asDate(session.connectedAt),
      }),
      disconnectedAt: t.field({
        type: 'DateTime',
        nullable: true,
        resolve: (session) =>
          session.disconnectedAt === null
            ? null
            : asDate(session.disconnectedAt),
      }),
    }),
  })

export const CallSessionJournal = builder
  .objectRef<CallSessionJournalRecord>('CallSessionJournal')
  .implement({
    fields: (t) => ({
      totalCount: t.exposeInt('totalCount', { nullable: false }),
      anonymousCount: t.exposeInt('anonymousCount', { nullable: false }),
      activeCount: t.exposeInt('activeCount', { nullable: false }),
      items: t.expose('items', {
        type: [CallSessionLog],
        nullable: false,
      }),
    }),
  })

export const CallRoom = builder
  .objectRef<CallRoomRecord>('CallRoom')
  .implement({
    fields: (t) => ({
      id: t.exposeID('id', { nullable: false }),
      title: t.exposeString('title', { nullable: false }),
      authenticatedOnly: t.boolean({
        nullable: false,
        resolve: (room) => Boolean(room.authenticatedOnly),
      }),
      hasAccessCode: t.boolean({
        nullable: false,
        resolve: (room) => Boolean(room.accessCodeHash),
      }),
      closed: t.boolean({
        nullable: false,
        resolve: (room) => Boolean(room.closed),
      }),
      isOwner: t.boolean({
        nullable: false,
        resolve: (room, _, ctx) => ctx.currentUser?.id === room.createdById,
      }),
      sessionToken: t.exposeString('sessionToken', { nullable: true }),
      iceServers: t.field({
        type: [CallIceServerType],
        nullable: false,
        resolve: (room) => (room.sessionToken ? getCallIceServers() : []),
      }),
    }),
  })
