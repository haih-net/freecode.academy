import { describe, expect, it } from 'vitest'
import { ToolRegistry } from './registry'
import type { AgentUser, ChatTool, ToolCall, ToolScope } from '../types'

function tool(name: string, access: readonly ToolScope[]): ChatTool {
  return {
    access,
    definition: {
      type: 'function',
      function: {
        name,
        description: name,
        parameters: {
          type: 'object',
          properties: {},
          required: [],
          additionalProperties: false,
        },
      },
    },
    prepare: ({ reasoning }) => ({
      reasoning,
      execute: async () => JSON.stringify({ ok: true }),
    }),
  }
}

const entries: readonly ChatTool[] = [
  tool('public', ['guest']),
  tool('personal', ['authenticated']),
  tool('active_only', ['active']),
  tool('admin_only', ['sudo']),
]

function names(user?: AgentUser | null): string[] {
  return new ToolRegistry(entries, user ?? null).definitions.map(
    (entry) => entry.function.name,
  )
}

describe('уровни доступа тулзов', () => {
  it('выдаёт гостю только публичный набор', () => {
    expect(names()).toEqual(['public'])
  })

  it('добавляет наборы по мере роста прав', () => {
    expect(names({ id: 'user' })).toEqual(['public', 'personal'])
    expect(names({ id: 'user', status: 'active' })).toEqual([
      'public',
      'personal',
      'active_only',
    ])
    expect(names({ id: 'admin', status: 'active', sudo: true })).toEqual([
      'public',
      'personal',
      'active_only',
      'admin_only',
    ])
  })

  it('не даёт вызвать недоступный тулз по имени', () => {
    const call: ToolCall = {
      id: 'call',
      type: 'function',
      function: {
        name: 'admin_only',
        arguments: JSON.stringify({ reasoning: 'Проверка' }),
      },
    }

    expect(() => new ToolRegistry(entries, null).prepare(call)).toThrow(
      'Unknown tool',
    )
  })
})
