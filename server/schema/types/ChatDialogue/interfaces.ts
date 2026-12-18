export type DialogueChannel = 'chat' | 'feedback'

export type ChatMessageRole = 'user' | 'assistant' | 'tool_call' | 'tool'

export type ChatMessageStatus = 'success' | 'error' | 'unknown'

export interface TokenUsage {
  inputTokens?: number
  cachedTokens?: number
  outputTokens?: number
}

export interface ChatDialogueRecord {
  id: string
  userId: string | null
  createdAt: Date
  channel: DialogueChannel
}

export interface ChatMessageIndexRecord {
  id: string
  messageId: string
  chatDialogueId: string
  userId: string | null
  role: ChatMessageRole
  createdAt: string
  pageUrl: string | null
  success: boolean | null
  status: ChatMessageStatus
  usage: TokenUsage | null
}
