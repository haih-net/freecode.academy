import type { Knex } from 'knex'
import { GraphQLError } from 'graphql'
import type {
  ChatMessageIndexRecord,
  ChatMessageRole,
  TokenUsage,
} from '../interfaces'
import type { ChatMessageIndexOrderBy, ChatMessageIndexWhere } from '../inputs'

interface ChatMessageRow {
  sequence: number
  chatDialogueId: string
  userId: string | null
  payload: string
}

interface ChatMessagePayload {
  id?: string
  createdAt?: string
  role?: ChatMessageRole
  pageUrl?: string
  usage?: TokenUsage
  success?: boolean
}

type ChatMessageQuery = Knex.QueryBuilder<ChatMessageRow, ChatMessageRow[]>

export function chatMessageIndexQuery(
  db: Knex,
  where?: ChatMessageIndexWhere | null,
): ChatMessageQuery {
  const query = db<ChatMessageRow>('ChatMessage').where('indexed', 1)
  if (where?.id !== null && where?.id !== undefined) {
    query.where('id', where.id)
  }
  if (where?.chatDialogueId !== null && where?.chatDialogueId !== undefined) {
    query.where('chatDialogueId', where.chatDialogueId)
  }
  if (where?.userId !== null && where?.userId !== undefined) {
    query.where('userId', where.userId)
  }
  if (where?.role !== null && where?.role !== undefined) {
    query.where('role', where.role)
  }
  return query
}

export function orderChatMessageIndexes(
  query: ChatMessageQuery,
  orderBy?: ChatMessageIndexOrderBy | null,
): ChatMessageQuery {
  const columns = {
    createdAt: 'sequence',
    sequence: 'sequence',
    id: 'id',
  }

  for (const field of ['createdAt', 'sequence', 'id'] as const) {
    const direction = orderBy?.[field]
    if (direction !== null && direction !== undefined) {
      query.orderBy(columns[field], direction)
    }
  }
  return query
}

export function paginateChatMessageIndexes(
  query: ChatMessageQuery,
  skip?: number | null,
  take?: number | null,
): ChatMessageQuery {
  if (
    (skip !== null && skip !== undefined && skip < 0) ||
    (take !== null && take !== undefined && take < 0)
  ) {
    throw new GraphQLError('skip and take must be non-negative', {
      extensions: { code: 'BAD_USER_INPUT' },
    })
  }
  if (take !== null && take !== undefined) {
    query.limit(take)
  }
  if (skip !== null && skip !== undefined) {
    query.offset(skip)
  }
  return query
}

export function toChatMessageIndex(
  row: ChatMessageRow,
): ChatMessageIndexRecord {
  const message = JSON.parse(row.payload) as ChatMessagePayload
  const messageId = message.id ?? ''
  return {
    id: `${row.chatDialogueId}:${messageId}`,
    messageId,
    chatDialogueId: row.chatDialogueId,
    userId: row.userId,
    role: message.role ?? 'user',
    createdAt: message.createdAt ?? '',
    pageUrl: message.pageUrl ?? null,
    success: message.success ?? null,
    status:
      message.success === true
        ? 'success'
        : message.success === false
          ? 'error'
          : 'unknown',
    usage: message.usage ?? null,
  }
}
