import type { Knex } from 'knex'
import { GraphQLError } from 'graphql'
import type { ChatDialogueRecord } from '../interfaces'
import type { ChatDialogueOrderBy, ChatDialogueWhere } from '../inputs'

type ChatDialogueQuery = Knex.QueryBuilder<
  ChatDialogueRecord,
  ChatDialogueRecord[]
>

export function chatDialoguesQuery(
  db: Knex,
  where?: ChatDialogueWhere | null,
): ChatDialogueQuery {
  const query = db<ChatDialogueRecord>('ChatDialogue')
  if (where?.id !== null && where?.id !== undefined) {
    query.where('id', where.id)
  }
  if (where?.userId !== null && where?.userId !== undefined) {
    query.where('userId', where.userId)
  }
  if (where?.channel !== null && where?.channel !== undefined) {
    query.where('channel', where.channel)
  }
  return query
}

export function orderChatDialogues(
  query: ChatDialogueQuery,
  orderBy?: ChatDialogueOrderBy | null,
): ChatDialogueQuery {
  for (const field of ['createdAt', 'id'] as const) {
    const direction = orderBy?.[field]
    if (direction !== null && direction !== undefined) {
      query.orderBy(field, direction)
    }
  }
  return query
}

export function paginateChatDialogues(
  query: ChatDialogueQuery,
  skip?: number | null,
  take?: number | null,
): ChatDialogueQuery {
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
