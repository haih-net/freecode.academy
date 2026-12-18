import './env'
import { setupCallSignaling } from './schema/types/CallRoom/helpers/setupCallSignaling'
import { getDatabase, migrateDatabase } from './database'
import express, { type ErrorRequestHandler, type RequestHandler } from 'express'
import { logDevError } from './errorLogging'
import { resolveChatAgentMode } from './chat/mode'
import { createServer } from 'node:http'
import { listen, getServerUrls } from './listen'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { logEvent, startMetricsServer } from './observability'
import type { ServerBuild } from 'react-router'
import type { ViteDevServer } from 'vite'

import { setupMedia } from './schema/types/media'
import { setupSitemap } from './sitemap'
import { setupClientCertificate } from './middleware/clientCertificate'

import { setupGraphqlMiddleware } from './middleware/graphql'
import { imageResizerMiddleware } from './middleware/imageResizer'
import { mountGraphiQL } from './middleware/graphiql'

const db = getDatabase()

const dev = process.env.NODE_ENV === 'development'

let stopGraphql: (() => Promise<void>) | null = null
let vite: ViteDevServer | null = null
let stopCalls: (() => Promise<void>) | null = null
let stopping = false
let metricsServer: ReturnType<typeof startMetricsServer> = null

function setupShutdown(server: ReturnType<typeof createServer>) {
  const shutdown = async (signal: string) => {
    if (stopping) {
      return
    }
    stopping = true
    logEvent('info', 'shutdown', { signal })
    setTimeout(() => {
      logEvent('error', 'shutdown_timeout', { signal })
      process.exit(1)
    }, 5000).unref()

    try {
      metricsServer?.close()
      await stopCalls?.()

      if (stopGraphql) {
        await stopGraphql()
      }

      if (vite) {
        await vite.close()
      }

      await db.destroy()
      server.close(() => process.exit(0))
    } catch (error) {
      logEvent('error', 'shutdown_error', { signal })
      logDevError('shutdown.error', error)
      process.exit(1)
    }
  }

  process.on('SIGINT', () => shutdown('SIGINT'))
  process.on('SIGTERM', () => shutdown('SIGTERM'))
}

async function startServer() {
  await migrateDatabase(db)
  await db.raw('SELECT 1')
  const app = express()
  app.set('trust proxy', true)
  app.disable('x-powered-by')

  setupClientCertificate(app, db)
  setupSitemap(app)
  const chatMode = resolveChatAgentMode()
  if (chatMode === 'legacy') {
    const { setupChat } = await import('./chat')
    setupChat({ app, storage: undefined })
  } else if (chatMode === 'codex') {
    const { setupCodexChat } = await import('./codex')
    setupCodexChat(app)
  } else if (chatMode === 'codex-run') {
    const { setupCodexRunChat } = await import('./codex/run')
    setupCodexRunChat(app)
  }
  logEvent('info', 'chat_mode', { mode: chatMode })

  app.use('/images/resized/', imageResizerMiddleware)
  app.use('/assets/images/', imageResizerMiddleware)
  setupMedia(app)

  const httpServer = createServer(app)
  stopCalls = setupCallSignaling(httpServer, db)

  // GraphQL middleware
  stopGraphql = await setupGraphqlMiddleware(app, httpServer)

  await mountGraphiQL(app)

  let startSsr: (() => void) | null = null

  if (dev) {
    // Development: Vite dev server with HMR
    const { createRequestHandler } = await import('@react-router/express')
    const { createServer: createVite } = await import('vite')
    vite = await createVite({
      server: { middlewareMode: true, ws: { server: httpServer } },
      appType: 'custom',
    })

    app.use(vite.middlewares)

    app.all(
      '/{*splat}',
      createRequestHandler({
        build: () => {
          if (!vite) {
            throw new Error('Can not create vite')
          }
          return vite.ssrLoadModule(
            'virtual:react-router/server-build',
          ) as unknown as Promise<ServerBuild>
        },
      }),
    )
  } else {
    // Production: static files immediately, SSR bundle in background
    app.use(
      express.static(resolve('shared'), { dotfiles: 'deny', index: false }),
    )
    const sirv = (await import('sirv')).default
    app.use(sirv('build/client', { extensions: [] }))

    let render: RequestHandler | null = null
    let resolveSsr: () => void = () => undefined
    let rejectSsr: (error: unknown) => void = () => undefined
    const ssrReady = new Promise<void>((resolvePromise, rejectPromise) => {
      resolveSsr = resolvePromise
      rejectSsr = rejectPromise
    })

    void ssrReady.catch(() => undefined)

    // Requests that arrive while the bundle loads wait for it instead of 404.
    app.all('/{*splat}', (req, res, next) => {
      void ssrReady
        .then(() => {
          if (!render) {
            next()
            return
          }
          render(req, res, next)
        })
        .catch(next)
    })

    // Started after listen: import() blocks the event loop while it evaluates
    // the module, so the port would not open in time if started earlier.
    startSsr = () => {
      const ssrStartedAt = Date.now()
      void import(pathToFileURL(resolve('build/server/index.js')).href)
        .then(async (build) => {
          const { createRequestHandler } = await import('@react-router/express')
          render = createRequestHandler({ build: build as ServerBuild })
          resolveSsr()
          logEvent('info', 'ssr_ready', {
            durationMs: Date.now() - ssrStartedAt,
          })
        })
        .catch((error: unknown) => {
          logEvent('error', 'ssr_error', {})
          logDevError('ssr.load', error)
          rejectSsr(error)
        })
    }
  }

  const logRequestError: ErrorRequestHandler = (error, req, _res, next) => {
    logDevError('http.error', error, { method: req.method, path: req.path })
    next(error)
  }

  app.use(logRequestError)

  metricsServer = startMetricsServer()
  setupShutdown(httpServer)

  const port = await listen(httpServer, Number(process.env.PORT || 3000))
  logEvent('info', 'server_ready', { port })
  startSsr?.()
  process.stdout.write(`Сайт доступен: ${getServerUrls(port).join('\n')}\n`)
}

startServer().catch((err) => {
  console.error('Failed to start server:', err)
  process.exit(1)
})
