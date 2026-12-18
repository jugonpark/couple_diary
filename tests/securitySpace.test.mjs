import { image as testWebp } from './betaFixtures.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import { createPairService } from '../server/pair.ts'
import { clientIp, isWeakPassword } from '../server/accounts.ts'

test('password policy (8+ chars, common password block) and TRUST_PROXY IP handling', () => {
  assert.equal(isWeakPassword('12345678'), true)
  assert.equal(isWeakPassword('password'), true)
  assert.equal(isWeakPassword('aaaaaaaa'), true)
  assert.equal(isWeakPassword('myuser01', 'myuser01'), true)
  assert.equal(isWeakPassword('gambas99', 'bear01'), false)

  const fakeReq = {
    headers: { 'x-real-ip': '203.0.113.42' },
    socket: { remoteAddress: '127.0.0.1' },
  }
  delete process.env.TRUST_PROXY
  assert.equal(clientIp(fakeReq), '127.0.0.1')
  process.env.TRUST_PROXY = '1'
  assert.equal(clientIp(fakeReq), '203.0.113.42')
  delete process.env.TRUST_PROXY
})

test('DB schema migration, WAL PRAGMAs, /uploads photo storage, authorization 403s, async souvenir, and leave preservation', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'trip-sec-'))
  const dbPath = join(dir, 'pair.sqlite')

  // 1. Seed a legacy SQLite DB missing new columns/tables to verify safe migration
  const legacyDb = new DatabaseSync(dbPath)
  legacyDb.exec(`
    CREATE TABLE accounts(id TEXT PRIMARY KEY,name TEXT UNIQUE NOT NULL,password TEXT NOT NULL,recovery TEXT NOT NULL,member TEXT UNIQUE);
    CREATE TABLE rooms(id TEXT PRIMARY KEY, first TEXT UNIQUE, second TEXT UNIQUE, invite TEXT UNIQUE, role INTEGER NOT NULL, stage INTEGER NOT NULL, revision INTEGER DEFAULT 0);
    CREATE TABLE entries(id TEXT PRIMARY KEY,room TEXT,day TEXT,kind TEXT,time TEXT,author INTEGER,text TEXT,image TEXT);
  `)
  legacyDb.close()

  const origin = 'https://diary.example'
  process.env.PUBLIC_ORIGIN = origin
  process.env.DIARY_BETA_INVITES=invites('bear01','raccoon02','stranger03')
  const service = createPairService(dbPath)
  const app = createServer((req, res) => service.handle(req, res, () => res.writeHead(404).end()))
  app.listen(0, '127.0.0.1')
  await once(app, 'listening')
  t.after(() => {
    app.close()
    service.close()
    delete process.env.PUBLIC_ORIGIN
    delete process.env.DIARY_BETA_INVITES
    rmSync(dir, { recursive: true, force: true })
  })

  // Verify SQLite PRAGMAs on file-backed DB
  const checkDb = new DatabaseSync(dbPath)
  assert.equal(String(checkDb.prepare('PRAGMA journal_mode').get().journal_mode).toLowerCase(), 'wal')
  const accCols = checkDb.prepare('PRAGMA table_info(accounts)').all().map((c) => c.name)
  assert.ok(accCols.includes('created_at'))
  assert.ok(accCols.includes('last_login_at'))
  const entryCols = checkDb.prepare('PRAGMA table_info(entries)').all().map((c) => c.name)
  assert.ok(entryCols.includes('owner_id'))
  assert.ok(entryCols.includes('visibility'))
  checkDb.close()

  const base = 'http://127.0.0.1:' + app.address().port
  async function post(endpoint, body, cookie = '', status = 200) {
    const response = await fetch(base + '/api/' + endpoint, {
      method: 'POST',
      headers: { origin, cookie, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = await response.json()
    assert.equal(response.status, status, `${endpoint}:${body.action} -> ${data.error ?? ''}`)
    return { ...data, cookie: response.headers.get('set-cookie') }
  }

  // 2. Weak password rejected, strong 8-char password accepted
  await post('account', { action: 'register', name: 'bear01', password: '12345678' }, '', 400)
  await post('account', { action: 'register', name: 'bear01', password: 'short77' }, '', 400)

  async function register(name, pass = 'cozytrip9') {
    const res = await post('account', { action: 'register', name, password: pass,betaKey:betaKey(name) })
    assert.ok(res.user.createdAt > 0)
    assert.ok(res.user.lastLoginAt > 0)
    return { ...res.user, cookie: res.cookie.split(';')[0], password: pass }
  }

  const a = await register('bear01')
  const b = await register('raccoon02')
  const c = await register('stranger03')

  const pair = async (u, action, fields = {}, status = 200) => {
    const res = await post('pair', { userId: u.id, room: u.room, action, ...fields }, u.cookie, status)
    if (res.linked) u.room = res.room
    return res
  }

  // Pair A and B
  await pair(a, 'create', { role: 0 })
  const { invite } = await pair(a, 'sync')
  await pair(b, 'join', { code: invite })

  // 3. Personal space update & visitor edit blocked (403)
  await post(
    'space',
    { action: 'update', homeData: { wallpaper: 'mint' }, yardData: { flower: true }, visitConsent: false },
    a.cookie,
  )
  await post(
    'space',
    { action: 'update', ownerId: a.id, homeData: { wallpaper: 'hacked' } },
    b.cookie,
    403,
  )

  // 4. Unconsented visit blocked (403), stranger blocked (403), consented visit returns read-only DTO with NO diary
  await post('space', { action: 'visit', targetOwnerId: a.id }, b.cookie, 403)
  await post('space', { action: 'update', visitConsent: true }, a.cookie)
  await post('space', { action: 'visit', targetOwnerId: a.id }, c.cookie, 403)

  const visited = await post('space', { action: 'visit', targetOwnerId: a.id }, b.cookie, 200)
  assert.equal(visited.space.readOnly, true)
  assert.equal(visited.space.homeData.wallpaper, 'mint')
  assert.equal('entries' in visited, false)
  assert.equal('privateEntries' in visited, false)

  // 5. Private diary & private photo isolation (403 / omitted from partner) + /uploads storage
  const privEntry = await post(
    'space',
    {
      action: 'writePrivateEntry',
      entry: {
        kind: '사진',
        day: '2026.12.15',
        time: '21:00',
        text: '나만 보는 비밀 일기',
        image: testWebp,
      },
    },
    a.cookie,
  )
  // Verify photo was saved on disk under /uploads and DB holds file:<uuid>.webp (not Base64)
  const uploadFiles = readdirSync(join(dir, 'uploads'))
  assert.equal(uploadFiles.length, 1)
  assert.match(uploadFiles[0], /\.webp$/)

  const dbVerify = new DatabaseSync(dbPath)
  const storedRow = dbVerify.prepare('SELECT image, owner_id, visibility FROM entries WHERE id=?').get(privEntry.id)
  assert.match(String(storedRow.image), /^file:[a-zA-Z0-9_-]+\.webp$/)
  assert.equal(storedRow.owner_id, a.id)
  assert.equal(storedRow.visibility, 'private')
  dbVerify.close()

  // Owner A can view private photo (200) and private entry (200)
  assert.equal((await fetch(base + privEntry.image, { headers: { cookie: a.cookie } })).status, 200)
  await post('space', { action: 'getEntry', id: privEntry.id }, a.cookie, 200)

  // Partner B is blocked from A's private entry (403) and private photo (403), and it's omitted from lists
  await post('space', { action: 'getEntry', id: privEntry.id }, b.cookie, 403)
  assert.equal((await fetch(base + privEntry.image, { headers: { cookie: b.cookie } })).status, 403)

  const bList = await post('space', { action: 'listEntries' }, b.cookie)
  assert.equal(bList.entries.some((e) => e.id === privEntry.id), false)
  const bSync = await pair(b, 'sync')
  assert.equal((bSync.entries ?? []).some((e) => e.id === privEntry.id), false)

  // 6. Asynchronous combined souvenir (shared_souvenirs)
  await pair(a, 'souvenirPick', { spotId: 'beach', pick: 'coral-shell' })
  const mid = await pair(b, 'souvenirPick', { spotId: 'beach', pick: 'cork-letter' })
  assert.equal(mid.souvenirs.length, 1)
  assert.equal(mid.souvenirs[0].resultId, 'coral-shell+cork-letter')

  // 7. Leaving couple preserves B's personal space & private diary
  await post(
    'space',
    { action: 'update', homeData: { wallpaper: 'sky' }, yardData: { bench: true } },
    b.cookie,
  )
  const bPriv = await post(
    'space',
    {
      action: 'writePrivateEntry',
      entry: { kind: '일기', day: '2026.12.15', time: '22:00', text: '라쿤의 개인 일기' },
    },
    b.cookie,
  )
  await post(
    'account',
    { action: 'leave', userId: b.id, name: b.name, password: b.password, room: b.room },
    b.cookie,
  )
  const bAgain = await post('account', { action: 'login', name: b.name, password: b.password })
  b.cookie = bAgain.cookie.split(';')[0]
  assert.equal(bAgain.user.room, null)

  const bAfterLeave = await post('space', { action: 'getMine' }, b.cookie)
  assert.equal(bAfterLeave.space.homeData.wallpaper, 'sky')
  assert.equal(bAfterLeave.privateEntries.some((e) => e.id === bPriv.id), true)
})
import { betaKey, invites } from './betaFixtures.mjs'
