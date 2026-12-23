import { createServer, type RequestListener } from 'node:http'
import { createServer as createHttpsServer } from 'node:https'
import { createReadStream, mkdirSync, readFileSync, statSync } from 'node:fs'
import { resolve, sep, extname } from 'node:path'
import { createPairService } from './pair.ts'
import { databaseConfig } from './database/postgres.ts'
import { collect } from './activity.ts'
import { trackErrors } from './operationLog.ts'

const host = process.env.HOST || '127.0.0.1'
const site = process.env.PUBLIC_ORIGIN
const tls = process.env.DIARY_LOCAL_TLS_DIR
if (tls && (host !== '127.0.0.1' || site !== 'https://127.0.0.1:' + process.env.PORT))
  throw Error('로컬 HTTPS 주소와 포트를 확인하세요.')
if (
  (site && (!site.startsWith('https://') || new URL(site).origin !== site)) ||
  (!site && host !== '127.0.0.1')
)
  throw Error('외부 접속에는 PUBLIC_ORIGIN에 HTTPS 주소를 설정하세요.')
const dir = resolve(process.env.DATA_DIR || '.diary')
const web = resolve('dist')
statSync(resolve(web, 'index.html'))
if (dir === web || dir.startsWith(web + sep)) throw Error('데이터 폴더는 dist 밖에 두세요.')
mkdirSync(dir, { recursive: true })
const service = createPairService(resolve(dir, 'pair.sqlite'), { postgres: databaseConfig(dir) })
const mime: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.glb': 'model/gltf-binary',
  '.json': 'application/json',
  '.mp3': 'audio/mpeg',
}
const activity = collect(dir)
const handle: RequestListener = (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; connect-src 'self' " +
      (site ? site.replace('https:', 'wss:') : 'ws://127.0.0.1:*') +
      "; frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
  )
  if (req.url === '/healthz') {
    res.end('ok')
    return
  }
  if (req.url?.startsWith('/api/')) {
    activity.listen(req.url, res)
    trackErrors(dir, req.url, res)
    service.handle(req as import('vite').Connect.IncomingMessage, res, () => {
      res.writeHead(404).end()
    })
    return
  }
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') throw Error()
    const path = decodeURIComponent(new URL(req.url || '/', 'http://localhost').pathname)
    const file = resolve(web, path === '/' ? 'index.html' : '.' + path)
    const type = mime[extname(file)]
    if (!file.startsWith(web + sep) || !type || !statSync(file).isFile()) throw Error()
    res.setHeader('Content-Type', type)
    res.setHeader(
      'Cache-Control',
      path.startsWith('/assets/') ? 'public,max-age=31536000,immutable' : 'no-cache',
    )
    createReadStream(file)
      .on('error', () => res.destroy())
      .pipe(res)
  } catch {
    res.writeHead(404).end()
  }
}
const app = tls
  ? createHttpsServer({
      cert: readFileSync(resolve(tls, 'cert.pem')),
      key: readFileSync(resolve(tls, 'key.pem')),
    }, handle)
  : createServer(handle)
app.once('close', activity.close)
service.attach(app)
app.listen(Number(process.env.PORT || 8080), host, () => console.log('Diary online', app.address()))
function shutdown() {
  app.close()
  service.close()
}
process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)
