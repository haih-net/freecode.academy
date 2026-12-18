import type { Express, NextFunction, Request, Response } from 'express'
import * as esbuild from 'esbuild'

// GraphiQL and Monaco are bundled by esbuild on the first request instead of at
// startup: in production the build costs hundreds of milliseconds (seconds on a
// slow server) and tens of megabytes of memory on every boot, only for a
// developer tool.

const workerEntries: Record<string, string> = {
  '/_graphiql-editor.worker.js':
    'node_modules/monaco-editor/esm/vs/editor/editor.worker.js',
  '/_graphiql-json.worker.js':
    'node_modules/monaco-editor/esm/vs/language/json/json.worker.js',
  '/_graphiql-graphql.worker.js':
    'node_modules/monaco-graphql/esm/graphql.worker.js',
}

interface GeneratedFile {
  type: string
  body: string
}

async function buildBundles(
  graphqlEndpoint: string,
): Promise<Map<string, GeneratedFile>> {
  const files = new Map<string, GeneratedFile>()

  for (const [route, entry] of Object.entries(workerEntries)) {
    const workerBuild = await esbuild.build({
      entryPoints: [entry],
      bundle: true,
      write: false,
      format: 'iife',
      minify: true,
    })

    files.set(route, {
      type: 'application/javascript',
      body: workerBuild.outputFiles[0]?.text ?? '',
    })
  }

  const result = await esbuild.build({
    stdin: {
      contents: `
        window.MonacoEnvironment = {
          getWorker(_workerId, label) {
            if (label === 'graphql') return new Worker('/_graphiql-graphql.worker.js');
            if (label === 'json') return new Worker('/_graphiql-json.worker.js');
            return new Worker('/_graphiql-editor.worker.js');
          },
        };

        import React from 'react';
        import { createRoot } from 'react-dom/client';
        import { GraphiQL } from 'graphiql';
        import { createGraphiQLFetcher } from '@graphiql/toolkit';
        import 'graphiql/style.css';

        const fetcher = createGraphiQLFetcher({ url: '${graphqlEndpoint}' });
        createRoot(document.getElementById('graphiql')).render(
          React.createElement(GraphiQL, { fetcher })
        );
      `,
      resolveDir: process.cwd(),
      loader: 'js',
    },
    bundle: true,
    write: false,
    format: 'iife',
    minify: true,
    outdir: 'out',
    loader: {
      '.ttf': 'dataurl',
    },
    define: {
      'process.env.NODE_ENV': '"production"',
    },
  })

  files.set('/_graphiql-bundle.js', {
    type: 'application/javascript',
    body: result.outputFiles.find((f) => f.path.endsWith('.js'))?.text ?? '',
  })
  files.set('/_graphiql-bundle.css', {
    type: 'text/css',
    body: result.outputFiles.find((f) => f.path.endsWith('.css'))?.text ?? '',
  })

  return files
}

export async function mountGraphiQL(
  app: Express,
  uiPath = '/graphiql',
  graphqlEndpoint = '/api',
): Promise<void> {
  const bundlePath = '/_graphiql-bundle.js'
  const cssPath = '/_graphiql-bundle.css'
  const routes = [...Object.keys(workerEntries), bundlePath, cssPath] as const

  let pending: Promise<Map<string, GeneratedFile>> | null = null
  const ensureBundles = (): Promise<Map<string, GeneratedFile>> =>
    (pending ??= buildBundles(graphqlEndpoint))

  for (const route of routes) {
    app.get(route, async (_req: Request, res: Response, next: NextFunction) => {
      try {
        const files = await ensureBundles()
        const file = files.get(route)
        if (!file) {
          next()
          return
        }
        res.type(file.type).send(file.body)
      } catch (error) {
        next(error)
      }
    })
  }

  app.get(uiPath, (_req: Request, res: Response) => {
    res.type('html').send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>GraphiQL</title>
  <link rel="stylesheet" href="${cssPath}" />
  <style>body { margin: 0; height: 100vh; overflow: hidden; } #graphiql { height: 100%; }</style>
</head>
<body>
  <div id="graphiql"></div>
  <script src="${bundlePath}"></script>
</body>
</html>`)
  })
}
