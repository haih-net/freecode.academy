import { builder } from 'server/schema/builder'
import { ChatMessageIndex } from '../types'
import {
  ChatMessageIndexOrderByInput,
  ChatMessageIndexWhereInput,
} from '../inputs'
import {
  chatMessageIndexQuery,
  orderChatMessageIndexes,
  paginateChatMessageIndexes,
  toChatMessageIndex,
} from '../helpers/chatMessages'

builder.queryField('chatMessageIndexes', (t) =>
  t.field({
    authScopes: { sudo: true },
    type: [ChatMessageIndex],
    nullable: false,
    args: {
      where: t.arg({ type: ChatMessageIndexWhereInput }),
      orderBy: t.arg({ type: ChatMessageIndexOrderByInput }),
      skip: t.arg.int(),
      take: t.arg.int(),
    },
    resolve: async (_root, { where, orderBy, skip, take }, ctx) => {
      const query = chatMessageIndexQuery(ctx.db, where)
      orderChatMessageIndexes(query, orderBy)
      const rows = await paginateChatMessageIndexes(query, skip, take)
      return rows.map(toChatMessageIndex)
    },
  }),
)

builder.queryField('chatMessageIndexesCount', (t) =>
  t.int({
    authScopes: { sudo: true },
    args: { where: t.arg({ type: ChatMessageIndexWhereInput }) },
    resolve: async (_root, { where }, ctx) => {
      const rows = await chatMessageIndexQuery(ctx.db, where).count<
        {
          count: string
        }[]
      >({ count: '*' })

      return Number(rows[0]?.count ?? 0)
    },
  }),
)
