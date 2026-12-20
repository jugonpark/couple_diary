import { mkdirSync } from 'node:fs'
import type { ClientConfig } from 'pg'
import type { Connect, Plugin } from 'vite'
import { createPairService } from './pair.ts'
import { databaseConfig } from './database/postgres.ts'
import { collect } from './activity.ts'
import { trackErrors } from './operationLog.ts'

export function pairPlugin(development?: ClientConfig): Plugin {
  function setup(server: { middlewares: Connect.Server; httpServer: unknown }) {
    const test = !development && process.env.DIARY_TEST === '1'
    const dir = development ? '.diary/development' : '.diary'
    if (!test) mkdirSync(dir, { recursive: true })
    const service = createPairService(test ? ':memory:' : dir + '/pair.sqlite', {
      postgres: test ? undefined : (development ?? databaseConfig(dir)),
    })
    const activity = collect(dir)
    if (!test)
      server.middlewares.use((req, res, next) => {
        activity.listen(req.url, res)
        trackErrors(dir, req.url, res)
        next()
      })
    server.middlewares.use(service.handle)
    const http = server.httpServer as import('node:http').Server | null
    if (http) {
      http.once('close', activity.close)
      service.attach(http)
      http.once('close', service.close)
    }
  }
  return { name: 'local-pair', configureServer: setup, configurePreviewServer: setup }
}
