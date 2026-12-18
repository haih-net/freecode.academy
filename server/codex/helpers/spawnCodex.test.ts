import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { spawnCodex } from './spawnCodex'

const fakeServer = `#!/usr/bin/env node
const readline = require('node:readline')
const send = (value) => process.stdout.write(JSON.stringify(value) + '\\n')
const rl = readline.createInterface({ input: process.stdin })
rl.on('line', (line) => {
  const request = JSON.parse(line)
  if (request.method === 'initialize') {
    send({ id: request.id, result: {} })
    return
  }
  if (request.method === 'thread/start') {
    send({ id: request.id, result: { thread: { id: 'thread-1' } } })
    return
  }
  if (request.method === 'turn/start') {
    send({ id: request.id, result: { turn: { id: 'turn-1' } } })
    send({
      id: 9000,
      method: 'item/tool/call',
      params: {
        threadId: 'thread-1',
        turnId: 'turn-1',
        callId: 'call-1',
        tool: 'get_system_info',
        arguments: { reasoning: 'Проверка' }
      }
    })
    return
  }
  if (request.id === 9000) {
    send({
      method: 'item/agentMessage/delta',
      params: { threadId: 'thread-1', delta: 'Ответ' }
    })
    send({
      method: 'turn/completed',
      params: {
        threadId: 'thread-1',
        turn: { id: 'turn-1', status: 'completed' }
      }
    })
  }
})
`

const directories: string[] = []

afterEach(async () => {
  vi.unstubAllEnvs()
  await Promise.all(
    directories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true })),
  )
})

it('запускает app-server через stdio и обрабатывает запрос инструмента', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'codex-run-'))
  directories.push(directory)
  const binary = join(directory, 'fake-codex.cjs')
  await writeFile(binary, fakeServer)
  await chmod(binary, 0o755)
  vi.stubEnv('CODEX_RUN_BIN', binary)
  vi.stubEnv('CODEX_HOME', directory)

  const client = await spawnCodex()
  const requests: string[] = []
  client.onRequest = async (request) => {
    requests.push(request.method)
    return {
      contentItems: [{ type: 'inputText', text: '{"ok":true}' }],
      success: true,
    }
  }
  const events: string[] = []
  client.onEvent = (event) => events.push(event.method)

  try {
    await client.request('thread/start', { ephemeral: false })
    await client.request('turn/start', { threadId: 'thread-1', input: [] })
    await expect.poll(() => events).toContain('turn/completed')
    expect(requests).toEqual(['item/tool/call'])
    expect(events).toContain('item/agentMessage/delta')
  } finally {
    client.close()
  }
})
