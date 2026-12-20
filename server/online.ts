import { featureOf, mark } from './activity.ts'
import type { Connect } from 'vite'
import type { GameDB } from './database/postgres.ts'
import type { IncomingMessage, Server } from 'node:http'
import { randomUUID } from 'node:crypto'
import { WebSocketServer, type WebSocket } from 'ws'
import { accounts, clientIp, digest, HttpError, type Account } from './accounts.ts'
import type { PhotoStorage } from './database/photoStorage.ts'
import { withPhotoTransaction } from './database/saveOnce.ts'
import { validEntry, type RequestData } from '../src/pair.ts'

type PairCall = (
  input: RequestData & { token?: string; revision?: number },
  member?: string,
  accountId?: string,
) => any

type SpaceRow = {
  owner_id: string
  home_data: string
  yard_data: string
  visit_consent: number
  updated_at: number
}

export function online(db: GameDB, execute: PairCall, photos: PhotoStorage, content: () => import('../src/content.ts').Edition) {
  const auth = accounts(db)
  const site = process.env.PUBLIC_ORIGIN
  const originOk = (req: IncomingMessage) => {
    const origin = req.headers.origin
    return (
      !!origin && (site ? origin === site : URL.canParse(origin) && new URL(origin).host === req.headers.host)
    )
  }
  const roomFor = db.prepare('SELECT id, first, second FROM rooms WHERE first=? OR second=?')
  const accountById = db.prepare('SELECT id, name, member FROM accounts WHERE id=?')
  const readSpace = db.prepare(
    'SELECT owner_id,home_data,yard_data,visit_consent,updated_at FROM user_spaces WHERE owner_id=?',
  )
  const upsertSpace = db.prepare(
    'INSERT INTO user_spaces(owner_id,home_data,yard_data,visit_consent,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(owner_id) DO UPDATE SET home_data=excluded.home_data,yard_data=excluded.yard_data,visit_consent=excluded.visit_consent,updated_at=excluded.updated_at',
  )

  function ensureSpace(ownerId: string): SpaceRow {
    const existing = readSpace.get(ownerId) as SpaceRow | undefined
    if (existing) return existing
    const now = Date.now()
    upsertSpace.run(ownerId, '{}', '{}', 0, now)
    return { owner_id: ownerId, home_data: '{}', yard_data: '{}', visit_consent: 0, updated_at: now }
  }

  function canVisitSpace(viewer: Account, targetOwnerId: string): { allowed: boolean; targetName: string } {
    if (viewer.id === targetOwnerId) return { allowed: true, targetName: viewer.name }
    const target = accountById.get(targetOwnerId) as
      | { id: string; name: string; member: string | null }
      | undefined
    if (!target) return { allowed: false, targetName: '' }
    // Currently 1:1 pair membership; structured via helper so future multi-friend permissions table can plug in here.
    if (!viewer.member || !target.member) return { allowed: false, targetName: target.name }
    const viewerRoom = roomFor.get(viewer.member, viewer.member) as
      | { id: string; first: string; second: string | null }
      | undefined
    const targetRoom = roomFor.get(target.member, target.member) as
      | { id: string; first: string; second: string | null }
      | undefined
    const sameActiveRoom =
      !!viewerRoom &&
      !!targetRoom &&
      viewerRoom.id === targetRoom.id &&
      !viewerRoom.first.startsWith('left:') &&
      !viewerRoom.second?.startsWith('left:')
    return { allowed: sameActiveRoom, targetName: target.name }
  }

  function handleSpace(user: Account, input: Record<string, unknown>) {
    const action = input.action
    const currentRoom = user.member
      ? ((roomFor.get(user.member, user.member) as { id: string } | undefined)?.id ?? null)
      : null

    if (action === 'getMine') {
      const space = ensureSpace(user.id)
      const privateEntries = db
        .prepare(
          "SELECT id,day,kind,time,author,text,CASE WHEN image IS NOT NULL THEN '/api/photo/'||id END AS image,mood,visibility FROM entries WHERE owner_id=? AND visibility='private' ORDER BY rowid DESC",
        )
        .all(user.id)
      return {
        space: {
          ownerId: space.owner_id,
          homeData: JSON.parse(space.home_data),
          yardData: JSON.parse(space.yard_data),
          visitConsent: space.visit_consent === 1,
          updatedAt: space.updated_at,
        },
        privateEntries,
      }
    }

    if (action === 'update') {
      if (input.ownerId !== undefined && input.ownerId !== user.id) {
        throw new HttpError('본인의 공간만 편집할 수 있어요.', 403)
      }
      const prev = ensureSpace(user.id)
      const homeData =
        input.homeData && typeof input.homeData === 'object'
          ? JSON.stringify(input.homeData)
          : prev.home_data
      const yardData =
        input.yardData && typeof input.yardData === 'object'
          ? JSON.stringify(input.yardData)
          : prev.yard_data
      const visitConsent =
        typeof input.visitConsent === 'boolean' ? (input.visitConsent ? 1 : 0) : prev.visit_consent
      const now = Date.now()
      upsertSpace.run(user.id, homeData, yardData, visitConsent, now)
      return {
        space: {
          ownerId: user.id,
          homeData: JSON.parse(homeData),
          yardData: JSON.parse(yardData),
          visitConsent: visitConsent === 1,
          updatedAt: now,
        },
      }
    }

    if (action === 'visit') {
      const targetOwnerId = typeof input.targetOwnerId === 'string' ? input.targetOwnerId : ''
      if (!targetOwnerId) throw new HttpError('방문할 공간을 확인해 주세요.', 400)
      const { allowed, targetName } = canVisitSpace(user, targetOwnerId)
      if (!allowed) throw new HttpError('방문할 수 없는 공간이에요.', 403)
      const space = ensureSpace(targetOwnerId)
      if (targetOwnerId !== user.id && space.visit_consent !== 1) {
        throw new HttpError('상대가 공간 방문 공개에 동의하지 않았어요.', 403)
      }
      // Strictly read-only DTO: personal diary entries are never included in visit responses.
      return {
        space: {
          ownerId: space.owner_id,
          ownerName: targetName,
          homeData: JSON.parse(space.home_data),
          yardData: JSON.parse(space.yard_data),
          visitConsent: space.visit_consent === 1,
          readOnly: targetOwnerId !== user.id,
          updatedAt: space.updated_at,
        },
      }
    }

    if (action === 'writePrivateEntry') {
      const entry = input.entry as Record<string, unknown> | undefined
      if (!entry || !validEntry(entry as never)) throw new HttpError('기록의 날짜와 내용을 확인해 주세요.', 400)
      const id = randomUUID()
      return withPhotoTransaction(db,photos,save=>{
      const storedImage = save(typeof entry.image === 'string' ? entry.image : null)
      db.prepare(
        'INSERT INTO entries(id,room,day,kind,time,author,text,image,mood,owner_id,visibility) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
      ).run(
        id,
        currentRoom,
        entry.day as string,
        entry.kind as string,
        entry.time as string,
        0,
        entry.text as string,
        storedImage,
        typeof entry.mood === 'string' ? entry.mood : null,
        user.id,
        'private',
      )
      return {
        id,
        image: storedImage ? '/api/photo/' + id : null,
        visibility: 'private',
      }
      })
    }

    if (action === 'listEntries') {
      const rows = db.prepare(
        "SELECT id,room,day,kind,time,author,owner_id,visibility,text,CASE WHEN image IS NOT NULL THEN '/api/photo/'||id END AS image,mood,reply FROM entries WHERE (owner_id=? AND visibility='private') OR (room=? AND visibility='shared') ORDER BY rowid DESC",
      ).all(user.id, currentRoom ?? null)
      return { entries: rows }
    }

    if (action === 'getEntry') {
      const id = typeof input.id === 'string' ? input.id : ''
      const row = db
        .prepare(
          "SELECT id,room,day,kind,time,author,owner_id,visibility,text,CASE WHEN image IS NOT NULL THEN '/api/photo/'||id END AS image,mood,reply FROM entries WHERE id=?",
        )
        .get(id) as
        | { id: string; room: string | null; owner_id: string | null; visibility: string }
        | undefined
      if (!row) throw new HttpError('기록을 찾을 수 없어요.', 404)
      if (row.visibility === 'private' && row.owner_id !== user.id) {
        throw new HttpError('비공개 개인 일기는 작성자 본인만 볼 수 있어요.', 403)
      }
      if (row.visibility === 'shared' && (!currentRoom || row.room !== currentRoom)) {
        throw new HttpError('접근할 수 없는 기록이에요.', 403)
      }
      return { entry: row }
    }

    throw new HttpError('지원하지 않는 공간 요청이에요.', 400)
  }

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
        res.setHeader('Cache-Control','no-store')
        res.setHeader('Content-Type','application/json; charset=utf-8')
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
      res.statusCode = e instanceof HttpError ? e.status :
        e instanceof Error && e.message.startsWith('PostgreSQL') ? 503 : 400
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
      clearInterval(timer)
      for (const socket of sockets.keys()) socket.terminate()
      ws.close()
      db.close()
    },
  }
}
