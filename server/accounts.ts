import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import type { GameDB } from './database/postgres.ts'
import {rememberCharacter} from './personalCharacter.ts'
import {starStore} from './stars.ts'
import type { IncomingMessage, ServerResponse } from 'node:http'

export const digest = (s: string) => createHash('sha256').update(s).digest('hex')

export class HttpError extends Error {
  status: number
  constructor(message: string, status = 400) {
    super(message)
    this.status = status
  }
}

export const COMMON_PASSWORDS = new Set([
  '12345678',
  '123456789',
  '1234567890',
  '00000000',
  '11111111',
  'password',
  'password1',
  'password123',
  'qwerty123',
  'qwertyui',
  'qwertyuiop',
  'asdfghjk',
  'zxcvbnm1',
  'iloveyou',
  'admin123',
  'admin1234',
  'welcome1',
  'letmein1',
  'abcd1234',
  'abcdef12',
  'abcdefgh',
  'qwer1234',
  '1q2w3e4r',
  '1qaz2wsx',
  'passw0rd',
  'test1234',
])

export function isWeakPassword(pass: string, username = ''): boolean {
  const lower = pass.toLowerCase()
  if (COMMON_PASSWORDS.has(lower)) return true
  if (username && lower === username.toLowerCase()) return true
  if (/^(.)\1+$/.test(pass)) return true
  if ('01234567890123456789'.includes(pass) || '98765432109876543210'.includes(pass)) return true
  return false
}

export function clientIp(req: IncomingMessage): string {
  const trustProxy = process.env.TRUST_PROXY === '1' || process.env.TRUST_PROXY === 'true'
  if (trustProxy) {
    const header = req.headers['x-real-ip']
    if (typeof header === 'string' && header.trim()) return header.trim()
  }
  return req.socket.remoteAddress ?? 'unknown'
}

export type Account = {
  id: string
  name: string
  member: string | null
  password: string
  recovery: string
  created_at: number
  last_login_at: number
}

const ttl = 30 * 86400
function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(password, salt, 64, { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key),
    ),
  )
}

export function accounts(db: GameDB) {
  if (!('postgres' in db)) {
    db.exec(`CREATE TABLE IF NOT EXISTS accounts(
      id TEXT PRIMARY KEY,
      name TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      recovery TEXT NOT NULL,
      member TEXT UNIQUE,
      created_at INTEGER NOT NULL DEFAULT 0,
      last_login_at INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS support_tickets(id TEXT PRIMARY KEY, account TEXT NOT NULL, message TEXT NOT NULL, created BIGINT NOT NULL, reply TEXT, closed BIGINT NOT NULL DEFAULT 0, UNIQUE(account,closed));
    CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,account TEXT NOT NULL,expires INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS account_sessions ON sessions(account);`)

    // Safe migration for existing SQLite databases created before created_at / last_login_at
    const accountCols = new Set(
      (db.prepare('PRAGMA table_info(accounts)').all() as { name: string }[]).map((c) => c.name),
    )
    if (!accountCols.has('created_at')) {
      db.exec('ALTER TABLE accounts ADD COLUMN created_at INTEGER NOT NULL DEFAULT 0')
    }
    if (!accountCols.has('last_login_at')) {
      db.exec('ALTER TABLE accounts ADD COLUMN last_login_at INTEGER NOT NULL DEFAULT 0')
    }
  }
  const lookup = db.prepare('SELECT * FROM accounts WHERE name=?')
  const find = db.prepare(
    'SELECT a.* FROM accounts a JOIN sessions s ON s.account=a.id WHERE s.hash=? AND s.expires>?',
  )
  const cookie = (req: IncomingMessage) =>
    digest(req.headers.cookie?.match(/(?:^|;\s*)trip_sid=([a-f0-9]{64})(?:;|$)/)?.[1] ?? '')
  const current = (req: IncomingMessage) => find.get(cookie(req), Date.now()) as Account | undefined
  const owner = db.prepare('SELECT id FROM accounts WHERE member=?')
  const room = db.prepare('SELECT id FROM rooms WHERE first=? OR second=?')
  const attempts = new Map<string, { n: number; until: number }>()
  let hashing = 0

  function limit(key: string, max: number) {
    const now = Date.now()
    if (attempts.size > 1000) for (const [id, a] of attempts) if (a.until < now) attempts.delete(id)
    let a = attempts.get(key)
    if (!a || a.until < now) {
      a = { n: 0, until: now + 600000 }
      attempts.set(key, a)
    }
    if (++a.n > max) throw Error('시도가 많아요. 10분 뒤 다시 시도해 주세요.')
  }

  function setCookie(res: ServerResponse, value: string) {
    res.setHeader(
      'Set-Cookie',
      'trip_sid=' +
        value +
        '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' +
        (value ? ttl : 0) +
        (process.env.PUBLIC_ORIGIN?.startsWith('https://') ? '; Secure' : ''),
    )
  }

  const info = (u?: Account) =>
    u
      ? {
          id: u.id,
          name: u.name,
          linked: !!u.member,
          room: u.member ? room.get(u.member, u.member)?.id : null,
          createdAt: u.created_at,
          lastLoginAt: u.last_login_at,
        }
      : null

  async function handle(req: IncomingMessage, res: ServerResponse, input: Record<string, unknown>) {
    const u = current(req),
      action = input.action
    const invites = process.env.DIARY_BETA_INVITES
    const inviteRequired = !!process.env.PUBLIC_ORIGIN || invites !== undefined
    if (action === 'me') return { user: info(u), requireLogin: !!process.env.PUBLIC_ORIGIN, inviteRequired }
    if (action === 'support') {
      if (!u || input.userId !== u.id) throw Error('로그인 상태를 다시 확인해 주세요.')
      if (input.message !== undefined) {
        const message = typeof input.message === 'string' ? input.message.trim() : ''
        if (!message || message.length > 300 || /[\x00-\x08\x0b-\x1f]/.test(message))
          throw Error('문의 내용을 300자 이내로 입력해 주세요.')
        db.prepare('INSERT INTO support_tickets(id,account,message,created) VALUES(?,?,?,?) ON CONFLICT DO NOTHING')
          .run(randomUUID(),u.id,message,Date.now())
      }
      const tickets = db.prepare('SELECT message,created,reply,closed FROM support_tickets WHERE account=? ORDER BY closed=0 DESC, created DESC LIMIT 5').all(u.id)
      if(input.message !== undefined && tickets[0]?.message !== String(input.message).trim())
        throw Error('기존 문의에 답변이 도착한 후 다시 보내 주세요.')
      return { tickets }
    }
    if (action === 'logout') {
      db.prepare('DELETE FROM sessions WHERE hash=?').run(cookie(req))
      setCookie(res, '')
      return { user: null }
    }
    const leaving = action === 'leave'
    if (leaving && (!u?.member || info(u)?.room !== input.room || u.id !== input.userId))
      throw Error('연결된 방을 다시 확인해 주세요.')
    if (u && !leaving) throw Error('이미 로그인했어요. 화면을 새로고침해 주세요.')
    if (action !== 'register' && action !== 'login' && action !== 'recover' && !leaving)
      throw Error('계정 요청을 확인해 주세요.')
    const name = typeof input.name === 'string' ? input.name.trim().toLowerCase() : ''
    const pass = input.password
    if (!/^[a-z0-9_]{4,24}$/.test(name) || typeof pass !== 'string' || pass.length < 8 || pass.length > 128)
      throw Error('아이디는 영문·숫자·밑줄 4~24자, 비밀번호는 8~128자로 입력해 주세요.')
    if ((action === 'register' || action === 'recover') && isWeakPassword(pass, name))
      throw Error('너무 흔하거나 단순한 비밀번호는 사용할 수 없어요. 다른 비밀번호를 입력해 주세요.')
    const ip = clientIp(req)
    limit('ip:' + ip, 40)
    limit('name:' + name, 12)
    if (action === 'register' && inviteRequired) {
      const key = typeof input.betaKey === 'string' ? input.betaKey.trim() : ''
      const allowed = (invites ?? '').split(',').map(value => value.trim())
      if (key.length < 16 || key.length > 128 || !allowed.includes(digest(name + ':' + key)))
        throw new HttpError('베타 가입용 아이디와 초대키를 확인해 주세요.', 403)
    }
    const old = lookup.get(name) as Account | undefined
    const invalid = '아이디와 로그인 정보를 다시 확인해 주세요.'
    if (
      action === 'recover' &&
      (!old || typeof input.code !== 'string' || digest(input.code.trim()) !== old.recovery)
    )
      throw Error(invalid)
    const salt =
      (action === 'login' || leaving) && old ? old.password.split(':')[0] : randomBytes(16).toString('hex')
    if (hashing >= 2) throw Error('다른 요청을 처리하고 있어요. 잠시 후 다시 시도해 주세요.')
    hashing++
    let key: Buffer
    try {
      key = await derive(pass, salt)
    } finally {
      hashing--
    }
    const hash = salt + ':' + key.toString('hex')
    const secret = randomBytes(32).toString('hex')
    const code = action === 'login' ? undefined : randomBytes(18).toString('base64url')
    const now = Date.now()
    db.exec('BEGIN IMMEDIATE')
    try {
      const live = lookup.get(name) as Account | undefined
      if (action === 'register') {
        if (live) throw Error('다른 아이디를 선택해 주세요.')
        const member =
          typeof input.legacy === 'string' && /^[a-f0-9]{64}$/.test(input.legacy)
            ? digest(input.legacy)
            : null
        if (input.legacy && (!member || !room.get(member, member) || owner.get(member)))
          throw Error('기존 방을 확인할 수 없어요. 원래 서버 또는 연결된 계정을 확인해 주세요.')
        const newId = randomUUID()
        db.prepare(
          'INSERT INTO accounts(id,name,password,recovery,member,created_at,last_login_at) VALUES(?,?,?,?,?,?,?)',
        ).run(newId, name, hash, digest(code!), member, now, now)
      } else if (action === 'recover') {
        if (!live || live.recovery !== old?.recovery) throw Error(invalid)
        db.prepare('UPDATE accounts SET password=?,recovery=?,last_login_at=? WHERE id=?').run(
          hash,
          digest(code!),
          now,
          live.id,
        )
        db.prepare('DELETE FROM sessions WHERE account=?').run(live.id)
      } else {
        const expected = live ? Buffer.from(live.password) : null
        const actual = Buffer.from(hash)
        if (!live || !expected || expected.length !== actual.length || !timingSafeEqual(actual, expected))
          throw Error(invalid)
        if (!leaving) {
          db.prepare('UPDATE accounts SET last_login_at=? WHERE id=?').run(now, live.id)
        }
      }
      if (leaving) {
        if (!u?.member || live?.id !== u.id || current(req)?.member !== u.member) throw Error(invalid)
        starStore(db).account(u)
        rememberCharacter(db,u.id,u.member,input.room as string)
        // Never reuse the old seat or expose a previous couple's diary to a new invitee.
        // Personal user_spaces and private entries (owner_id = u.id, visibility = 'private') stay preserved.
        db.prepare(
          "UPDATE rooms SET first=CASE WHEN first=? THEN 'left:'||id ELSE first END, second=CASE WHEN second=? THEN 'left:'||id ELSE second END,invite=NULL WHERE id=?",
        ).run(u.member, u.member, input.room as string)
        db.prepare('UPDATE accounts SET member=NULL WHERE id=?').run(u.id)
        db.prepare('DELETE FROM sessions WHERE account=?').run(u.id)
        db.exec('COMMIT')
        setCookie(res, '')
        return { user: null }
      }
      const account = lookup.get(name) as Account
      db.prepare('DELETE FROM sessions WHERE expires<=?').run(now)
      db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(secret), account.id, now + ttl * 1000)
      db.exec('COMMIT')
      setCookie(res, secret)
      return { user: info(account), recovery: code }
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
  }
  return {
    handle,
    current,
    claimed: (hash: string) => !!owner.get(hash),
    limit,
    attach: (id: string, member: string) => {
      if (!db.prepare('UPDATE accounts SET member=? WHERE id=? AND member IS NULL').run(member, id).changes)
        throw Error('이미 연결된 방이 있어요.')
    },
  }
}
