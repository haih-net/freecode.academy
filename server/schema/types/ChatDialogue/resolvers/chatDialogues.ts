import { builder } from 'server/schema/builder'
import { ChatDialogue } from '../types'
import { ChatDialogueOrderByInput, ChatDialogueWhereInput } from '../inputs'
import {
  chatDialoguesQuery,
  orderChatDialogues,
  paginateChatDialogues,
} from '../helpers/chatDialogues'

builder.queryField('chatDialogues', (t) =>
  t.field({
    authScopes: { sudo: true },
    type: [ChatDialogue],
    nullable: false,
    args: {
      where: t.arg({ type: ChatDialogueWhereInput }),
      orderBy: t.arg({ type: ChatDialogueOrderByInput }),
      skip: t.arg.int(),
      take: t.arg.int(),
    },
    resolve: (_root, { where, orderBy, skip, take }, ctx) => {
      const query = chatDialoguesQuery(ctx.db, where)
      orderChatDialogues(query, orderBy)
      return paginateChatDialogues(query, skip, take)
    },
  }),
)

builder.queryField('chatDialoguesCount', (t) =>
  t.int({
    authScopes: { sudo: true },
    args: { where: t.arg({ type: ChatDialogueWhereInput }) },
    resolve: async (_root, { where }, ctx) => {
      const rows = await chatDialoguesQuery(ctx.db, where).count<
        {
          count: string
        }[]
      >({ count: '*' })

      return Number(rows[0]?.count ?? 0)
    },
  }),
)
