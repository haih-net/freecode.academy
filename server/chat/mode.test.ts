import { expect, it } from 'vitest'
import { resolveChatAgentMode } from './mode'

it('выбирает режим агента по переменной окружения', () => {
  expect(resolveChatAgentMode('legacy')).toBe('legacy')
  expect(resolveChatAgentMode('codex')).toBe('codex')
  expect(resolveChatAgentMode('codex-run')).toBe('codex-run')
  expect(() => resolveChatAgentMode('unknown')).toThrow('Неизвестный режим')
})
