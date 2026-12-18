import { createToken } from '../../schema/types/User/helpers/auth'
import { createDatabase, migrateDatabase } from '../../database'
import { ChatStorage } from '../../chat/storage'
import { afterEach, beforeEach, expect, it } from 'vitest'
import express from 'express'
import { createServer, type Server } from 'node:http'
import { chmod, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setupCodexRunChat } from './index'

let storage: ChatStorage
let appServer: Server
let directory: string
let base: string
let counter: string
let log: string
const previous = { ...process.env }

beforeEach(async () => {
  const database = createDatabase()
  await migrateDatabase(database)
  storage = new ChatStorage(database)
  directory = await mkdtemp(join(tmpdir(), 'codex-run-chat-test-'))
  counter = join(directory, 'counter')
  log = join(directory, 'log')
  const binary = join(directory, 'fake-codex.cjs')
  await writeFile(
    binary,
    `#!/usr/bin/env node
const fs = require('node:fs')
const readline = require('node:readline')
const counter = ${JSON.stringify(counter)}
const log = ${JSON.stringify(log)}
const append = (value) => fs.appendFileSync(log, value + '\\n')
const send = (value) => process.stdout.write(JSON.stringify(value) + '\\n')
const rl = readline.createInterface({ input: process.stdin })
rl.on('line', (line) => {
  const request = JSON.parse(line)
  if (request.method === 'initialize') {
    send({ id: request.id, result: {} })
    return
  }
  if (request.method === 'thread/start') {
    append('start:' + request.params.dynamicTools.length)
    const next = Number(fs.existsSync(counter) ? fs.readFileSync(counter, 'utf8') : '0') + 1
    fs.writeFileSync(counter, String(next))
    send({ id: request.id, result: { thread: { id: 'thread-' + next } } })
    return
  }
  if (request.method === 'thread/resume') {
    append('resume:' + request.params.threadId)
    send({ id: request.id, result: { thread: { id: request.params.threadId } } })
    return
  }
  if (request.method === 'turn/start') {
    send({ id: request.id, result: { turn: { id: 'turn-1' } } })
    send({
      id: 9001,
      method: 'item/tool/call',
      params: {
        threadId: request.params.threadId,
        turnId: 'turn-1',
        callId: 'call-1',
        tool: 'get_system_info',
        arguments: { reasoning: 'Проверка' }
      }
    })
    return
  }
  if (request.id === 9001) {
    append('tool:' + JSON.stringify(request.result))
    send({ method: 'item/agentMessage/delta', params: { threadId: 'thread-1', delta: 'Ответ' } })
    send({
      method: 'turn/completed',
      params: { threadId: 'thread-1', turn: { id: 'turn-1', status: 'completed' } }
    })
  }
})
`,
  )
  await chmod(binary, 0o755)
  process.env.CODEX_RUN_BIN = binary
  process.env.CODEX_HOME = directory
  process.env.CHAT_MODEL = 'test-model'

  const app = express()
  setupCodexRunChat(app, storage)
  appServer = createServer(app)
  await new Promise<void>((resolve) =>
    appServer.listen(0, '127.0.0.1', resolve),
  )
  const address = appServer.address()
  if (!address || typeof address === 'string') {
    throw new Error('Неожиданный адрес')
  }
  base = `http://127.0.0.1:${address.port}/api/codex`
})

afterEach(async () => {
  appServer.closeAllConnections()
  await new Promise<void>((resolve) => appServer.close(() => resolve()))
  for (const key of ['CODEX_RUN_BIN', 'CODEX_HOME', 'CHAT_MODEL']) {
    if (previous[key] === undefined) {
      delete process.env[key]
    } else {
      process.env[key] = previous[key]
    }
  }
  await rm(directory, { recursive: true, force: true })
  await storage.database.destroy()
})

async function send(token: string): Promise<string> {
  const response = await fetch(base, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'access-token': token,
    },
    body: JSON.stringify({ message: 'Привет' }),
  })

  expect(response.ok).toBe(true)
  return response.text()
}

it('выполняет тулз через сайт и продолжает thread на следующем сообщении', async () => {
  const token = await createToken(null, storage.database)
  const first = await send(token)
  const second = await send(token)
  const lines = (await readFile(log, 'utf8')).trim().split('\n')

  expect(first).toContain('Ответ')
  expect(first).toContain('[DONE]')
  expect(second).toContain('[DONE]')
  expect(lines[0]).toMatch(/^start:\d+$/)
  expect(lines.some((line) => line.startsWith('tool:'))).toBe(true)
  expect(lines.some((line) => line.startsWith('resume:'))).toBe(true)
})
