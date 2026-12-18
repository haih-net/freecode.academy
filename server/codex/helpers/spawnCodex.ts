import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { join, resolve } from 'node:path'
import { accessSync, constants, mkdirSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { logDevError } from '../../errorLogging'
import type { CodexConnection, CodexEvent } from './connectCodex'

interface JsonRpcMessage {
  id?: number | string
  method?: string
  params?: unknown
  result?: unknown
  error?: { code?: number; message?: string }
}

interface PendingRequest {
  resolve(value: unknown): void
  reject(error: Error): void
  timer: ReturnType<typeof setTimeout>
}

const environmentKeys = [
  'PATH',
  'HOME',
  'CODEX_HOME',
  'CHAT_API_KEY',
  'HTTP_PROXY',
  'HTTPS_PROXY',
  'NO_PROXY',
  'ALL_PROXY',
  'LANG',
  'LC_ALL',
  'TMPDIR',
] as const

const activeChildren = new Set<ChildProcessWithoutNullStreams>()

process.once('exit', () => {
  for (const child of activeChildren) {
    signalProcessGroup(child, 'SIGKILL')
  }
})

export function codexRunWorkspace(): string {
  const home = codexHome()
  const workspace = resolve(
    process.env.CODEX_RUN_CWD?.trim() || join(home, 'workspace'),
  )

  accessSync(home, constants.R_OK | constants.W_OK)
  mkdirSync(workspace, { recursive: true })
  return workspace
}

function codexHome(): string {
  return resolve(process.env.CODEX_HOME?.trim() || '.codex')
}

function codexEnvironment(): NodeJS.ProcessEnv {
  const environment: NodeJS.ProcessEnv = {}
  for (const name of environmentKeys) {
    const value = process.env[name]
    if (value !== undefined) {
      environment[name] = value
    }
  }
  environment.CODEX_HOME = codexHome()
  return environment
}

function signalProcessGroup(
  child: ChildProcessWithoutNullStreams,
  signal: NodeJS.Signals,
): void {
  if (!child.pid) {
    return
  }
  try {
    process.kill(-child.pid, signal)
  } catch {
    try {
      child.kill(signal)
    } catch {
      // Процесс уже завершился.
    }
  }
}

export async function spawnCodex(): Promise<CodexConnection> {
  const command = process.env.CODEX_RUN_BIN?.trim() || 'codex'
  const child = spawn(command, ['app-server', '--listen', 'stdio://'], {
    cwd: codexRunWorkspace(),
    env: codexEnvironment(),
    stdio: ['pipe', 'pipe', 'pipe'],
    detached: true,
  })

  activeChildren.add(child)

  let sequence = 0
  let closed = false
  let intentionalClose = false
  let stderr = ''
  const pending = new Map<number, PendingRequest>()

  const failPending = (error: Error): void => {
    for (const call of pending.values()) {
      clearTimeout(call.timer)
      call.reject(error)
    }
    pending.clear()
  }

  const terminate = (): void => {
    if (closed) {
      return
    }
    closed = true
    failPending(new Error('Соединение с Codex закрыто'))
    child.stdin.end()
    signalProcessGroup(child, 'SIGTERM')
    const timer = setTimeout(() => signalProcessGroup(child, 'SIGKILL'), 2000)
    timer.unref()
  }

  const send = (message: object): void => {
    if (closed) {
      throw new Error('Соединение с Codex закрыто')
    }
    child.stdin.write(`${JSON.stringify(message)}\n`)
  }

  const safeSend = (message: object): void => {
    try {
      send(message)
    } catch {
      // Процесс уже завершился; ответ на серверный запрос отправлять некуда.
    }
  }

  const client: CodexConnection = {
    request: <T>(method: string, params: object): Promise<T> =>
      new Promise<T>((resolve, reject) => {
        const id = ++sequence
        const timeoutMs = Number(
          process.env.CODEX_RUN_REQUEST_TIMEOUT_MS || 60000,
        )

        const timer = setTimeout(() => {
          pending.delete(id)
          reject(new Error(`Истекло время ожидания Codex: ${method}`))
        }, timeoutMs)

        pending.set(id, {
          resolve: (value) => resolve(value as T),
          reject,
          timer,
        })
        try {
          send({ id, method, params })
        } catch (error) {
          clearTimeout(timer)
          pending.delete(id)
          reject(error instanceof Error ? error : new Error(String(error)))
        }
      }),
    close: () => {
      intentionalClose = true
      terminate()
    },
  }

  const handleMessage = (message: JsonRpcMessage): void => {
    if (message.id !== undefined && message.method) {
      const request = {
        id: message.id,
        method: message.method,
        params:
          message.params &&
          typeof message.params === 'object' &&
          !Array.isArray(message.params)
            ? (message.params as Record<string, unknown>)
            : {},
      }

      if (client.onRequest) {
        void client
          .onRequest(request)
          .then((result) => safeSend({ id: request.id, result }))
          .catch((error: unknown) =>
            safeSend({
              id: request.id,
              error: {
                code: -32603,
                message:
                  error instanceof Error ? error.message : 'Ошибка инструмента',
              },
            }),
          )
      } else {
        safeSend({
          id: request.id,
          error: {
            code: -32601,
            message: 'Инструменты отключены в этом чате',
          },
        })
      }
      return
    }
    if (message.id !== undefined) {
      const call = pending.get(Number(message.id))
      if (!call) {
        return
      }
      pending.delete(Number(message.id))
      clearTimeout(call.timer)
      if (message.error) {
        call.reject(new Error(message.error.message || 'Ошибка Codex'))
      } else {
        call.resolve(message.result)
      }
      return
    }
    if (message.method) {
      client.onEvent?.(message as CodexEvent)
    }
  }

  createInterface({ input: child.stdout }).on('line', (line) => {
    try {
      handleMessage(JSON.parse(line) as JsonRpcMessage)
    } catch (error) {
      logDevError('codex.run.protocol', error)
      terminate()
    }
  })

  child.stderr.on('data', (chunk: Buffer) => {
    stderr = `${stderr}${chunk.toString('utf8')}`.slice(-8000)
  })

  child.on('error', (error) => {
    activeChildren.delete(child)
    closed = true
    failPending(error)
    if (!intentionalClose) {
      client.onClose?.(error)
    }
  })

  child.on('exit', (code, signal) => {
    activeChildren.delete(child)
    closed = true
    const error = new Error(
      `Codex завершился${signal ? ` по сигналу ${signal}` : ''}${code !== null ? ` с кодом ${code}` : ''}`,
    )

    failPending(error)
    if (!intentionalClose) {
      if (stderr.trim()) {
        logDevError('codex.run.stderr', new Error(stderr.trim()))
      }
      client.onClose?.(error)
    }
  })

  try {
    await client.request('initialize', {
      clientInfo: {
        name: 'website-chat',
        title: 'Чат сайта',
        version: '1.0.0',
      },
      capabilities: { experimentalApi: true },
    })
    send({ method: 'initialized' })
    return client
  } catch (error) {
    client.close()
    throw error
  }
}
