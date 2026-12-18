export type ChatAgentMode = 'legacy' | 'codex' | 'codex-run'

export function resolveChatAgentMode(
  value: string | undefined = process.env.CHAT_AGENT ??
    process.env.VITE_CHAT_AGENT,
): ChatAgentMode {
  const mode = value?.trim() || 'legacy'
  if (mode === 'legacy' || mode === 'codex' || mode === 'codex-run') {
    return mode
  }
  throw new Error(`Неизвестный режим агента: ${mode}`)
}
