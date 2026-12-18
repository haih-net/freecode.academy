import { builder } from 'server/schema/builder'
import { DialogueChannel } from './types'

export const ChatSortOrder = builder.enumType('ChatSortOrder', {
  values: ['asc', 'desc'] as const,
})

export const ChatDialogueWhereInput = builder.inputType(
  'ChatDialogueWhereInput',
  {
    fields: (t) => ({
      id: t.string(),
      userId: t.string(),
      channel: t.field({ type: DialogueChannel }),
    }),
  },
)

export const ChatDialogueOrderByInput = builder.inputType(
  'ChatDialogueOrderByInput',
  {
    fields: (t) => ({
      createdAt: t.field({ type: ChatSortOrder }),
      id: t.field({ type: ChatSortOrder }),
    }),
  },
)

export const ChatMessageRoleEnum = builder.enumType('ChatMessageRole', {
  values: ['user', 'assistant', 'tool_call', 'tool'] as const,
})

export const ChatMessageIndexWhereInput = builder.inputType(
  'ChatMessageIndexWhereInput',
  {
    fields: (t) => ({
      id: t.string(),
      chatDialogueId: t.string(),
      userId: t.string(),
      role: t.field({ type: ChatMessageRoleEnum }),
    }),
  },
)

export const ChatMessageIndexOrderByInput = builder.inputType(
  'ChatMessageIndexOrderByInput',
  {
    fields: (t) => ({
      createdAt: t.field({ type: ChatSortOrder }),
      sequence: t.field({ type: ChatSortOrder }),
      id: t.field({ type: ChatSortOrder }),
    }),
  },
)

export const chatDialogueArgs = builder.args((t) => ({
  chatDialogueId: t.string({ required: true }),
  token: t.string(),
}))

export type ChatDialogueWhere = typeof ChatDialogueWhereInput.$inferInput
export type ChatDialogueOrderBy = typeof ChatDialogueOrderByInput.$inferInput
export type ChatMessageIndexWhere =
  typeof ChatMessageIndexWhereInput.$inferInput
export type ChatMessageIndexOrderBy =
  typeof ChatMessageIndexOrderByInput.$inferInput
