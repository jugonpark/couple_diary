import { request } from 'node:http'
import { current } from '../server/contentStore.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { once, EventEmitter } from 'node:events'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { adminServer } from '../admin/server.ts'
import { issue, redeem } from '../admin/access.ts'
import { backups, storage } from '../admin/status.ts'
import { recent, trackErrors } from '../server/operationLog.ts'

function folder(t) {
  const dir = mkdtempSync(join(tmpdir(), 'trip-admin-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}
test('codes expire, cannot be reused or assigned an unknown role', (t) => {
  const dir = folder(t)
  assert.throws(() => issue(dir, 'root'))
  const code = issue(dir)
  assert.equal(redeem(dir, code, Date.now() + 301000), null)
  assert.equal(redeem(dir, code, Date.now()), null)
})
test('admin session, origin, role, expiry and logout are enforced at the API', async (t) => {
  const dir = folder(t)
  let now = Date.now()
  const server = adminServer(
    dir,
    () => ({
      root: dir,
      origin: 'http://127.0.0.1:1',
      config() {
        throw Error('private-secret')
      },
    }),
    () => now,
  )
  server.listen(0, '127.0.0.3')
  await once(server, 'listening')
  t.after(() => server.close())
  const origin = 'http://127.0.0.3:' + server.address().port
  let cookie = ''
  const req = async (path, data = {}, from = origin) =>
    fetch(origin + '/api/' + path, {
      method: 'POST',
      headers: { origin: from, cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
  const view = { target: 'dev', page: 'summary' }
  assert.equal((await req('view', view)).status, 401)
  const code = issue(dir, 'viewer')
  assert.equal((await req('login', { code }, 'http://127.0.0.1:5174')).status, 403)
  const login = await req('login', { code })
  assert.equal(login.status, 200)
  assert.match(login.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/)
  cookie = login.headers.get('set-cookie').split(';')[0]
  assert.equal((await req('login', { code })).status, 401)
  assert.equal(
    (
      await req('publish', {
        target: 'dev',
        version: 0,
        values: { 'wear.beret.price': 12 },
        confirm: '개발 앱 적용',
      })
    ).status,
    403,
  )
  assert.equal((await req('reply', { target: 'dev' })).status, 403)
  const alerts = await (await req('health', { target: 'dev' })).json()
  assert.ok(alerts.warnings.includes('DB 연결 실패'))
  for (const page of ['people', 'couples', 'events', 'content', 'metrics', 'support'])
    assert.equal((await req('view', { ...view, page, role: 'admin' })).status, 403)
  for (const change of [{ target: '../' }, { page: 'delete' }, { index: -1 }])
    assert.equal((await req('view', { ...view, ...change })).status, 400)
  const report = await (await req('view', view)).json()
  assert.equal(report.role, 'viewer')
  assert.equal(report.db, null)
  assert.equal(report.app, null)
  assert.doesNotMatch(JSON.stringify(report), /private-secret/)
  assert.equal((await fetch(origin + '/.diary/postgres.json')).status, 404)
  now += 901000
  assert.equal((await req('view', view)).status, 401)
  now = Date.now()
  const owner = await req('login', { code: issue(dir) })
  cookie = owner.headers.get('set-cookie').split(';')[0]
  const change = { target: 'dev', version: 0, values: { 'wear.beret.price': 70 } }
  assert.equal((await req('publish', { ...change, confirm: '기존 앱 적용' })).status, 403)
  assert.equal((await req('view', { ...view, page: 'events' })).status, 200)
  assert.equal((await req('logout')).status, 200)
  assert.equal((await req('view', view)).status, 401)
  const log = readFileSync(join(dir, 'events.jsonl'), 'utf8')
  assert.ok(!log.includes(code) && !log.includes(cookie.split('=')[1]))
  assert.ok(recent(dir).some((e) => e.status === 403))
  for (let i = 0; i < 8; i++) await req('login', { code: 'bad' })
  assert.equal((await req('login', { code: 'bad' })).status, 429)
})
test('storage and published dump metadata exclude pending directories and non-photo files', async (t) => {
  const root = folder(t)
  mkdirSync(join(root, 'uploads'))
  writeFileSync(join(root, 'uploads', 'demo.webp'), 'binary')
  writeFileSync(join(root, 'uploads', 'private.txt'), 'not a photo')
  assert.equal((await storage(root)).used, 6)
  for (const name of ['.pending-part', 'postgres-good', 'postgres-missing'])
    mkdirSync(join(root, 'backups', name), { recursive: true })
  writeFileSync(join(root, 'backups/postgres-good/pair.dump'), 'dump')
  const all = await backups(root)
  assert.equal(all.length, 2)
  assert.equal(all.filter((b) => b.ok).length, 1)
  assert.ok(!JSON.stringify(all).includes('postgres-good'))
})
test('API error log omits paths, query values and successful requests', (t) => {
  const dir = folder(t)
  for (const statusCode of [200, 403, 503]) {
    const res = Object.assign(new EventEmitter(), { statusCode })
    trackErrors(dir, '/api/photo/private-id?secret', res)
    res.emit('finish')
  }
  const rows = recent(join(dir, 'operations'))
  assert.deepEqual(
    rows.map((r) => r.status),
    [503, 403],
  )
  assert.doesNotMatch(JSON.stringify(rows), /private-id|secret/)
})

test('split Korean and emoji survive publish, invalid bytes fail and audit failure preserves success', async (t) => {
  const root = folder(t),
    dir = join(root, 'audit')
  const server = adminServer(dir, () => ({
    root,
    origin: 'http://127.0.0.1:1',
    config() {
      throw Error()
    },
  }))
  server.listen(0, '127.0.0.3')
  await once(server, 'listening')
  t.after(() => server.close())
  const origin = 'http://127.0.0.3:' + server.address().port
  const headers = { origin, 'Content-Type': 'application/json' }
  const login = await fetch(origin + '/api/login', {
    method: 'POST',
    headers,
    body: JSON.stringify({ code: issue(dir) }),
  })
  headers.cookie = login.headers.get('set-cookie').split(';')[0]
  const payload = (version, name) =>
    Buffer.from(
      JSON.stringify({
        version,
        target: 'dev',
        confirm: '개발 앱 적용',
        values: { 'wear.beret.name': name },
      }),
    )
  const post = (body) => fetch(origin + '/api/publish', { method: 'POST', headers, body })
  const bytes = payload(0, '모자🌸')
  await new Promise((resolve, reject) => {
    const req = request(origin + '/api/publish', { method: 'POST', headers }, (res) => {
      res.resume()
      res.on('end', resolve)
    })
    req.on('error', reject)
    const a = bytes.indexOf('모') + 1,
      b = bytes.indexOf('🌸') + 1
    req.write(bytes.subarray(0, a))
    setTimeout(() => req.write(bytes.subarray(a, b)), 40)
    setTimeout(() => req.end(bytes.subarray(b)), 80)
  })
  assert.equal(current(root).values['wear.beret.name'], '모자🌸')
  const bad = payload(1, '모자')
  bad[bad.indexOf('모')] = 255
  assert.equal((await post(bad)).status, 400)
  assert.equal((await post(payload(1, '가'.repeat(22000)))).status, 413)
  const file = join(dir, 'events.jsonl')
  rmSync(file)
  mkdirSync(file)
  const res = await post(payload(1, '두번째'))
  assert.equal(res.status, 200)
  assert.equal((await res.json()).auditPending, true)
  assert.equal(current(root).version, 2)
  rmSync(file, { recursive: true })
  assert.equal((await post(payload(2, '세번째'))).status, 200)
  const changes = recent(dir).filter((e) => e.event === 'publish')
  assert.equal(changes.length, 2)
  assert.deepEqual(changes[0].keys, ['wear.beret.name'])
  assert.equal(changes[0].version, 3)
  assert.ok(changes[0].operation)
  assert.ok(!JSON.stringify(changes).includes('세번째'))
})

test('server monitor coalesces checks and records only incident transitions without a browser', async (t) => {
  const { monitor } = await import('../admin/monitor.ts')
  const events = []
  let calls = 0,
    warnings = ['DB 연결 실패']
  const m = monitor(
    async () => {
      calls++
      return warnings
    },
    (...args) => events.push(args),
  )
  await Promise.all([m.check('dev'), m.check('dev')])
  assert.equal(calls, 1)
  await m.check('dev', true)
  warnings = []
  await m.check('dev', true)
  assert.deepEqual(
    events.map((e) => e[0]),
    ['incident', 'recovery'],
  )
})

test('activity uses KST, unique users, matured registration cohorts and request denominators', async (t) => {
  const { activityStore, usage } = await import('../server/activity.ts')
  const dir = folder(t)
  const today = Date.parse('2026-12-20T00:01:00+09:00')
  assert.equal(usage(dir, today), null)
  const store = activityStore(dir)
  const log = (days, user, feature) => store.add(200, user, feature, today - days * 86400000)
  try {
    log(31, 'private-user', 'signup')
    log(30, 'private-user', 'visit')
    log(24, 'private-user', 'visit')
    log(1, 'private-user', 'diary')
    log(1, 'private-user', 'diary')
    log(1, 'second', 'signup')
    log(0, 'private-user', 'photo')
    store.add(503, undefined, undefined, today)
    const m = usage(dir, today)
    assert.deepEqual([m.daily, m.weekly, m.monthly, m.requests, m.errors], [1, 2, 2, 5, 1])
    assert.deepEqual(
      m.retention.map((r) => [r.eligible, r.retained]),
      [
        [1, 1],
        [1, 1],
        [1, 1],
      ],
    )
    assert.equal(m.features.diary, 1)
    assert.equal(m.features.photo, 1)
    assert.ok(!JSON.stringify(m).includes('private-user'))
  } finally {
    store.close()
  }
})

test('cached upload totals share work, reconcile additions and deletions and separate roots', async (t) => {
  const { fileCache } = await import('../admin/status.ts')
  const a = folder(t),
    b = folder(t)
  let now = 0
  const files = fileCache(() => now)
  const used = async (root) => (await files(root))[0].value.used
  mkdirSync(join(a, 'uploads'))
  const path = join(a, 'uploads', 'a.webp')
  writeFileSync(path, 'abc')
  assert.equal(files(a), files(a))
  assert.equal(await used(a), 3)
  assert.equal(await used(b), 0)
  rmSync(path)
  now += 31000
  assert.equal(await used(a), 0)
  writeFileSync(path, 'abcd')
  now += 31000
  assert.equal(await used(a), 4)
})

test('activity classifies private and shared saves, casting, cooking and garden actions', async () => {
  const { featureOf } = await import('../server/activity.ts')
  assert.equal(featureOf({ action: 'writePrivateEntry', entry: { kind: '일기' } }), 'diary')
  assert.equal(featureOf({ action: 'write', entry: { kind: '사진' } }), 'photo')
  assert.equal(featureOf({ action: 'house', houseChange: { type: 'cast' } }), 'fish')
  assert.equal(featureOf({ action: 'campCookFinish' }), 'cook')
  assert.equal(featureOf({ action: 'water' }), 'garden')
  assert.equal(featureOf({ action: 'sync', entry: { kind: '사진' } }), 'visit')
})
