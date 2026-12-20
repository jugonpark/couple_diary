import { reply } from './operations.ts'
import { createServer, type IncomingMessage } from 'node:http'
import { randomBytes, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { extname, join } from 'node:path'
import { auditWriter, recent } from '../server/operationLog.ts'
import { base, redeem, type Role } from './access.ts'
import { editor, publish } from '../server/contentStore.ts'
import { monitor } from './monitor.ts'
import { health, fileCache, source, snapshot, pageSize, type Page, type Target } from './status.ts'

const host = '127.0.0.3'
const types: Record<string, string> = {
  '.js': 'text/javascript',
  '.html': 'text/html',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
}
const ttl = 15 * 60 * 1000
const cookie = (v: string) =>
  'trip_admin=' + v + '; Path=/; HttpOnly; SameSite=Strict' + (v ? '' : '; Max-Age=0')
async function body(req: IncomingMessage) {
  const limit = req.url === '/api/publish' ? 65536 : req.url === '/api/reply' ? 4096 : 512
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > limit) throw new RangeError()
    chunks.push(chunk)
  }
  const raw = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))
  const data = JSON.parse(raw)
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error()
  return data
}

export function adminServer(dir = base, dataSource = source, clock = Date.now) {
  const { record, flush } = auditWriter(dir)
  const files = fileCache()
  const checks = monitor((target) => health(dataSource(target), files), record)
  const sessions = new Map<string, { role: Role; id: string; until: number }>()
  let attempts: number[] = []
  const server = createServer(async (req, res) => {
    const address = server.address()
    const authority = host + ':' + (typeof address === 'object' ? address?.port : 0)
    const path = req.url ?? ''
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
    )
    const send = (status: number, data: unknown = {}) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify(data))
    }
    if (req.headers.host !== authority) return send(403)
    if (req.method === 'GET' && (path === '/' || /^\/assets\/[A-Za-z0-9_-]+\.(js|css|woff2)$/.test(path))) {
      const file = path === '/' ? 'index.html' : path
      try {
        const bytes = readFileSync(join('.artifacts/admin-web', file))
        res.writeHead(200, { 'Content-Type': types[extname(file)] })
        res.end(bytes)
      } catch {
        send(404)
      }
      return
    }
    if (
      req.method !== 'POST' ||
      !['/api/login', '/api/view', '/api/logout', '/api/publish', '/api/reply', '/api/health'].includes(path)
    )
      return send(404)
    if (req.headers.origin !== 'http://' + authority || req.headers['content-type'] !== 'application/json')
      return send(403)
    const now = clock()
    for (const [key, value] of sessions) if (value.until <= now) sessions.delete(key)
    const key = req.headers.cookie?.match(/(?:^|; *)trip_admin=([\w-]{43})(?:;|$)/)?.[1] ?? ''
    const session = sessions.get(key)
    let input
    try {
      input = await body(req)
    } catch (error) {
      return send(error instanceof RangeError ? 413 : 400)
    }
    try {
      if (path === '/api/login') {
        attempts = attempts.filter((n) => now - n < 60000)
        if (attempts.length >= 8) return send(429)
        const entry = typeof input.code === 'string' ? redeem(dir, input.code, clock()) : null
        if (!entry) {
          attempts.push(now)
          record('login', 'unknown', 'local', 401)
          return send(401)
        }
        const token = randomBytes(32).toString('base64url')
        record('login', entry.role + '-' + entry.id, 'local', 200)
        sessions.delete(key)
        sessions.set(token, { ...entry, until: now + ttl })
        res.setHeader('Set-Cookie', cookie(token))
        return send(200, { role: entry.role })
      }
      if (!session || sessions.get(key) !== session || session.until <= clock()) return send(401)
      const actor = session.role + '-' + session.id
      if (path === '/api/logout') {
        sessions.delete(key)
        res.setHeader('Set-Cookie', cookie(''))
        record('logout', actor, 'local', 200)
        return send(200)
      }
      if (path === '/api/reply' || path === '/api/health') {
        const { target, id, message } = input
        if (target !== 'local' && target !== 'dev') return send(400)
        if (path === '/api/health') {
          return send(200, { warnings: await checks.check(target) })
        }
        if (session.role !== 'admin') {
          record('reply', actor, target, 403)
          return send(403)
        }
        if (
          typeof id !== 'string' ||
          !/^[a-f0-9-]{36}$/.test(id) ||
          typeof message !== 'string' ||
          !message.trim() ||
          message.length > 300 ||
          /[\x00-\x08\x0b-\x1f]/.test(message)
        )
          return send(400)
        const operation = randomUUID()
        let status: number
        try {
          status = (await reply(dataSource(target).config(), id, message.trim())) ? 200 : 409
        } catch {
          record('reply', actor, target, 500, { operation, ticket: id, reason: '문의 처리 결과 확인 필요' })
          return send(500)
        }
        const auditPending = !record('reply', actor, target, status, {
          operation,
          ticket: id,
          reason: status === 409 ? '이미 처리되었거나 없는 문의' : undefined,
        })
        if (status === 200) session.until = clock() + ttl
        return send(status, { target, auditPending })
      }
      if (path === '/api/publish') {
        const { target, confirm, version, values, restore } = input
        if (target !== 'dev' && target !== 'local') return send(400)
        if (session.role !== 'admin' || confirm !== (target === 'local' ? '기존 앱 적용' : '개발 앱 적용')) {
          record('publish', actor, target, 403)
          return send(403)
        }
        const root = dataSource(target).root
        const operation = randomUUID()
        const event = restore === undefined ? 'publish' : 'restore'
        try {
          const next = publish(root, { version, values, restore }, actor)
          session.until = clock() + ttl
          const auditPending = !record(event, actor, target, 200, {
            operation,
            version: next.version,
            restored: next.restored,
            keys: next.keys,
            prices: next.prices,
          })
          return send(200, { target, version: next.version, auditPending })
        } catch (e) {
          const message =
            e instanceof Error && /^[가-힣]/.test(e.message)
              ? e.message
              : '콘텐츠 저장 실패. 설정과 파일을 확인하세요.'
          const status = message.startsWith('다른 변경') ? 409 : 400
          record(event, actor, target, status, { operation, reason: message })
          return send(status, { message })
        }
      }
      const { target, page, index = 0 } = input as { target: Target; page: Page; index?: number }
      if (
        !['dev', 'local'].includes(target) ||
        !['summary', 'people', 'couples', 'storage', 'events', 'content', 'metrics', 'support'].includes(
          page,
        ) ||
        !Number.isInteger(index) ||
        index < 0 ||
        index > 100000
      )
        return send(400)
      if (session.role !== 'admin' && page !== 'summary' && page !== 'storage') {
        record(page, actor, target, 403)
        return send(403)
      }
      session.until = clock() + ttl
      const result = await snapshot(dataSource(target), page, index * pageSize, files)
      if (sessions.get(key) !== session) return send(401)
      record(page, actor, target, 200)
      for (const section of ['app', 'db', 'photos', 'backups'] as const)
        if (result[section] === null) record(section, actor, target, 503)
      send(200, {
        ...result,
        catalog: page === 'content' ? editor(dataSource(target).root) : undefined,
        role: session.role,
        target,
        page,
        index,
        pageSize,
        until: session.until,
        audit: page === 'events' ? recent(dir) : [],
      })
    } catch {
      send(500)
    }
  })
  function tick() {
    void checks.check('dev', true)
    void checks.check('local', true)
  }
  server.once('listening', tick)
  const timer = setInterval(tick, 60000).unref()
  server.once('close', () => clearInterval(timer))
  const retry = setInterval(flush, 30000).unref()
  server.once('close', () => {
    clearInterval(retry)
    flush()
  })
  return server
}
if (import.meta.main) {
  adminServer().listen(5176, host, () => console.log('http://127.0.0.3:5176/'))
}
