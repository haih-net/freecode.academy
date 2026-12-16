import { describe, expect, it } from 'vitest'
import {
  toDynamicToolResult,
  toDynamicToolSpecs,
  toToolCall,
} from './dynamicTools'
import type { ToolDefinition } from '../../chat/types'

const definition: ToolDefinition = {
  type: 'function',
  function: {
    name: 'graphql_request',
    description: 'Читает данные сайта',
    parameters: {
      type: 'object',
      properties: { reasoning: { type: 'string' } },
      required: ['reasoning'],
      additionalProperties: false,
    },
  },
}

describe('динамические тулзы Codex', () => {
  it('преобразует описание тулза в формат app-server', () => {
    expect(toDynamicToolSpecs([definition])).toEqual([
      {
        type: 'function',
        name: 'graphql_request',
        description: 'Читает данные сайта',
        inputSchema: definition.function.parameters,
      },
    ])
  })

  it('преобразует серверный вызов в ToolCall', () => {
    expect(
      toToolCall({
        threadId: 'thread',
        turnId: 'turn',
        callId: 'call',
        tool: 'graphql_request',
        arguments: { reasoning: 'Проверка', query: '{ __typename }' },
      }),
    ).toEqual({
      id: 'call',
      type: 'function',
      function: {
        name: 'graphql_request',
        arguments: JSON.stringify({
          reasoning: 'Проверка',
          query: '{ __typename }',
        }),
      },
    })
  })

  it('помечает ошибку инструмента в результате', () => {
    expect(toDynamicToolResult('{"error":"Недоступно"}')).toMatchObject({
      success: false,
    })
    expect(toDynamicToolResult('{"result":1}')).toMatchObject({ success: true })
  })
})
