import {AlmostReady} from './starActivities.ts'
import { featureOf, mark } from './activity.ts'
import type { Connect } from 'vite'
import type { GameDB } from './database/postgres.ts'
import type { IncomingMessage, Server } from 'node:http'
import { personalSpace } from './personalSpace.ts'
import {starStore} from './stars.ts'
import { retryRemovals } from './database/privateCleanup.ts'
import { WebSocketServer, type WebSocket } from 'ws'
import { accounts, clientIp, digest, HttpError, type Account } from './accounts.ts'
import type { PhotoStorage } from './database/photoStorage.ts'
import { type RequestData } from '../src/pair.ts'

type PairCall = (
  input: RequestData & { token?: string; revision?: number },
  member?: string,
  accountId?: string,
) => any

export function online(
  db: GameDB,
  execute: PairCall,
  photos: PhotoStorage,
  content: () => import('../src/content.ts').Edition,
) {
  const auth = accounts(db)
  const stars=starStore(db)
  retryRemovals(db, photos)
  const cleanupTimer = setInterval(() => retryRemovals(db, photos), 300000)
  cleanupTimer.unref()
  const site = process.env.PUBLIC_ORIGIN
  const originOk = (req: IncomingMessage) => {
    const origin = req.headers.origin
    return (
      !!origin && (site ? origin === site : URL.canParse(origin) && new URL(origin).host === req.headers.host)
    )
  }
  const roomFor = db.prepare('SELECT id, first, second FROM rooms WHERE first=? OR second=?')
  const handleSpace = personalSpace(db, photos, roomFor, stars)
  const sockets = new Map<WebSocket, { room: string; req: IncomingMessage; user: string; alive: boolean }>()
  const ws = new WebSocketServer({ noServer: true, maxPayload: 1024, perMessageDeflate: false })
  const check = (socket: WebSocket) => {
    const peer = sockets.get(socket)
    try {
      if (peer && auth.current(peer.req)?.id === peer.user) return true
      socket.close(4001)
    } catch {
      socket.close(1013)
    }
    return false
  }
  const timer = setInterval(() => {
    for (const [socket, peer] of sockets) {
      if (!peer.alive) {
        socket.terminate()
        continue
      }
      if (check(socket)) {
        peer.alive = false
        socket.ping()
      }
    }
  }, 20000)
  timer.unref()
  function attach(server: Server) {
    server.on('upgrade', (req, stream, head) => {
      if (req.url !== '/api/live') return
      let u: Account | undefined
      let room
      try {
        u = auth.current(req)
        room = u?.member && roomFor.get(u.member, u.member)
      } catch {
        stream.destroy()
        return
      }
      if (!originOk(req) || !u || !room) {
        stream.destroy()
        return
      }
      ws.handleUpgrade(req, stream, head, (socket) => {
        const peer = { room: String(room.id), req, user: u.id, alive: true }
        sockets.set(socket, peer)
        socket.on('pong', () => {
          peer.alive = true
        })
        socket.on('error', () => socket.terminate())
        socket.on('close', () => sockets.delete(socket))
        socket.on('message', () => socket.close(1008))
        socket.send(JSON.stringify({ type: 'ready', user: u.id }))
      })
    })
  }
  function broadcast(member: string, data: unknown) {
    if (!sockets.size) return
    const id = roomFor.get(member, member)?.id
    const msg = JSON.stringify(data)
    for (const [s, p] of sockets)
      if (p.room === id && s.readyState === 1 && check(s)) {
        if (s.bufferedAmount > 65536) s.terminate()
        else s.send(msg)
      }
  }
  const handle: Connect.NextHandleFunction = async (req, res, next) => {
    try {
      if (req.method === 'GET' && req.url === '/api/content') {
        res.setHeader('Cache-Control', 'no-store')
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.end(JSON.stringify(content()))
        return
      }
      if (req.url?.startsWith('/api/photo/')) {
        const u = auth.current(req)
        const room = u?.member ? (roomFor.get(u.member, u.member) as { id: string } | undefined) : undefined
        const photoId = req.url.slice(11)
        const entry =
          req.method === 'GET'
            ? (db
                .prepare("SELECT image, room, owner_id, visibility FROM entries WHERE id=? AND kind='사진'")
                .get(photoId) as
                | { image: string | null; room: string | null; owner_id: string | null; visibility: string }
                | undefined)
            : undefined
        res.setHeader('Cache-Control', 'private, no-store')
        res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
        if (!entry || !entry.image) {
          res.statusCode = 404
          res.end()
          return
        }
        if (entry.visibility === 'private') {
          if (!u || entry.owner_id !== u.id) {
            res.statusCode = 403
            res.end()
            return
          }
        } else if (!room || entry.room !== room.id) {
          res.statusCode = 404
          res.end()
          return
        }
        const data = photos.read(entry.image)
        if (!data) {
          res.statusCode = 404
          res.end()
          return
        }
        res.setHeader('Content-Type', 'image/webp')
        res.end(data)
        return
      }
      if (req.url !== '/api/pair' && req.url !== '/api/account' && req.url !== '/api/space') return next()
      res.setHeader('Cache-Control', 'no-store')
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json' || !originOk(req)) {
        res.statusCode = 403
        res.end('{}')
        return
      }
      let raw = ''
      req.setEncoding('utf8')
      for await (const part of req) {
        raw += part
        if (raw.length > (req.url === '/api/account' ? 4096 : 260000)) throw Error('기록이 너무 커요.')
      }
      const input = JSON.parse(raw)
      if (req.url === '/api/account') {
        const result = await auth.handle(req, res, input)
        if ('user' in result && result.user)
          mark(res, result.user.id, input.action === 'register' ? 'signup' : 'visit')
        else if (input.action === 'support') mark(res, input.userId)
        if (input.action === 'leave') {
          for (const [socket, peer] of sockets) if (peer.user === input.userId) socket.close(4001)
        }
        res.end(JSON.stringify(result))
        return
      }
      const user = auth.current(req)
      if (req.url === '/api/space') {
        if (!user) {
          res.statusCode = 401
          res.end(JSON.stringify({ error: '로그인이 필요해요.' }))
          return
        }
        mark(res, user.id, featureOf(input))
        if(['readStars','starActivity','starEvents','importLegacyStars','buy','wear','buyDecor','buyFurniture'].includes(input.action)){
          if(input.userId!==user.id)throw new HttpError('계정을 다시 확인해 주세요.',401)
          if(input.sharedHouse || input.sharedGarden)throw Error('공동 상점을 다시 열어 주세요.')
          res.end(JSON.stringify(stars.handle(user,input,content)))
          return
        }
        res.end(JSON.stringify(handleSpace(user, input)))
        return
      }
      const currentRoom = user?.member ? roomFor.get(user.member, user.member)?.id : null
      if ((input.userId ?? null) !== (user?.id ?? null) || (input.room ?? null) !== currentRoom) {
        res.statusCode = 401
        res.end(JSON.stringify({ error: '로그인 상태가 바뀌었어요. 다시 로그인해 주세요.' }))
        return
      }
      if (site && !user) throw Error('로그인 후 방을 연결해 주세요.')
      const linking = input.action === 'create' || input.action === 'join'
      if (linking) {
        if (user?.member) throw Error('이미 연결한 방이 있어요.')
        auth.limit('link:' + (user?.id ?? clientIp(req)), 60)
        db.exec('BEGIN IMMEDIATE')
        try {
          const result = execute(input)
          const member = digest(result.token)
          if (user) auth.attach(user.id, member)
          db.exec('COMMIT')
          mark(res, user?.id)
          res.end(JSON.stringify(user ? { linked: true, room: roomFor.get(member, member)?.id } : result))
          broadcast(member, { type: 'change' })
        } catch (e) {
          if (db.isTransaction) db.exec('ROLLBACK')
          throw e
        }
        return
      }
      if (user && !user.member) throw Error('먼저 둘만의 방을 연결해 주세요.')
      if (!user && (typeof input.token !== 'string' || auth.claimed(digest(input.token))))
        throw Error('연결된 계정으로 로그인해 주세요.')
      if (input.action === 'write' && input.id && !Number.isSafeInteger(input.entry?.version))
        throw new HttpError('최신 글을 다시 열어 수정해 주세요.', 409)
      // The internal legacy loader accepts trusted snapshots. A guest token can
      // later be claimed by an account, so HTTP sync may only open an empty seat.
      if(input.wallet) input.wallet={earned:0,owned:false,wearing:[false,false]}
      const result = execute(input, user?.member ?? undefined, user?.id)
      mark(res, user?.id, featureOf(input))
      res.end(JSON.stringify(result))
      if (input.action !== 'sync') {
        const member = user?.member ?? digest(input.token)
        broadcast(
          member,
          input.action === 'move' || input.action === 'gardenMove'
            ? {
                type: 'position',
                version: result.version,
                stage: result.stage,
                positions: result.positions,
                gardenPositions: result.gardenPositions,
              }
            : { type: 'change' },
        )
      }
    } catch (e) {
      if (res.writableEnded) return
      if(e instanceof AlmostReady){
        res.statusCode=409
        res.end(JSON.stringify({retryAfter:e.delay}))
        return
      }
      res.statusCode =
        e instanceof HttpError
          ? e.status
          : e instanceof Error && e.message.startsWith('PostgreSQL')
            ? 503
            : 400
      res.end(
        JSON.stringify({
          error: e instanceof Error && /[가-힣]/.test(e.message) ? e.message : '기록을 처리하지 못했어요.',
        }),
      )
    }
  }
  return {
    handle,
    attach,
    close() {
      clearInterval(cleanupTimer)
      clearInterval(timer)
      for (const socket of sockets.keys()) socket.terminate()
      ws.close()
      db.close()
    },
  }
}
