import { ChatTokenUsage } from '../ChatMessage/types'
import { builder } from '../../builder'
import type { ChatDialogueRecord, ChatMessageIndexRecord } from './interfaces'

export const ChatMessageIndex = builder
  .objectRef<ChatMessageIndexRecord>('ChatMessageIndex')
  .implement({
    fields: (t) => ({
      usage: t.field({
        type: ChatTokenUsage,
        nullable: true,
        resolve: (message) => message.usage,
      }),
      id: t.exposeString('id', { nullable: false }),
      messageId: t.exposeString('messageId', { nullable: false }),
      success: t.exposeBoolean('success', { nullable: true }),
      pageUrl: t.exposeString('pageUrl', { nullable: true }),
      status: t.exposeString('status', { nullable: false }),
      chatDialogueId: t.exposeString('chatDialogueId', { nullable: false }),
      userId: t.exposeString('userId', { nullable: true }),
      createdAt: t.exposeString('createdAt', { nullable: false }),
      role: t.exposeString('role', { nullable: false }),
    }),
  })

export const ChatDialogue = builder
  .objectRef<ChatDialogueRecord>('ChatDialogue')
  .implement({
    fields: (t) => ({
      channel: t.exposeString('channel', { nullable: false }),
      id: t.exposeString('id', { nullable: false }),
      userId: t.exposeString('userId', { nullable: true }),
      createdAt: t.expose('createdAt', {
        type: 'DateTime',
        nullable: false,
      }),
    }),
  })

export const DialogueChannel = builder.enumType('DialogueChannel', {
  values: ['chat', 'feedback'] as const,
})
