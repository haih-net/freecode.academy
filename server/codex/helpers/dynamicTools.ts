import type { ToolCall, ToolDefinition } from '../../chat/types'

export interface DynamicToolSpec {
  type: 'function'
  name: string
  description: string
  inputSchema: ToolDefinition['function']['parameters']
}

export interface DynamicToolCallParams {
  threadId: string
  turnId: string
  callId: string
  namespace?: string | null
  tool: string
  arguments: unknown
}

export interface DynamicToolResult {
  contentItems: { type: 'inputText'; text: string }[]
  success: boolean
}

export function toDynamicToolSpecs(
  definitions: readonly ToolDefinition[],
): DynamicToolSpec[] {
  return definitions.map(({ function: tool }) => ({
    type: 'function',
    name: tool.name,
    description: tool.description,
    inputSchema: tool.parameters,
  }))
}

export function toToolCall(params: DynamicToolCallParams): ToolCall {
  if (params.namespace) {
    throw new Error(
      `Пространства имён инструментов не поддерживаются: ${params.namespace}`,
    )
  }
  return {
    id: params.callId,
    type: 'function',
    function: {
      name: params.tool,
      arguments: JSON.stringify(params.arguments ?? {}),
    },
  }
}

export function toDynamicToolResult(content: string): DynamicToolResult {
  let success = true
  try {
    const value: unknown = JSON.parse(content)
    if (value && typeof value === 'object') {
      success = !(
        ('error' in value && value.error) ||
        ('errors' in value &&
          Array.isArray(value.errors) &&
          value.errors.length > 0)
      )
    }
  } catch {
    success = true
  }
  return {
    contentItems: [{ type: 'inputText', text: content }],
    success,
  }
}
