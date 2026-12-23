import { image as testWebp } from './betaFixtures.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { WebSocket } from 'ws'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createPairService } from '../server/pair.ts'
import { newHome } from '../src/home/home.ts'
import { execFileSync } from 'node:child_process'
import { dirname } from 'node:path'
import { betaKey, invites } from './betaFixtures.mjs'

test('public origin, account ownership, photo isolation, recovery and leaving', async (t) => {
  const origin = 'https://diary.example'
  process.env.PUBLIC_ORIGIN = origin
  process.env.DIARY_BETA_INVITES = invites('abc1', 'abc2', 'abc3', 'abc4', 'abc5')
  const dir = mkdtempSync(join(tmpdir(), 'diary-access-'))
  const fixture = process.env.DIARY_TEST_OWNER
    ? await (await import('./postgresOnline.mjs')).postgresOnline(dir)
    : null
  const postgres = fixture && JSON.parse(readFileSync(join(dir, 'postgres.json'), 'utf8'))
  const service = createPairService(':memory:', { postgres, uploadsDir: join(dir, 'uploads') })
  const app = createServer((req, res) => service.handle(req, res, () => res.writeHead(404).end()))
  service.attach(app)
  app.listen(0, '127.0.0.1')
  await once(app, 'listening')
  t.after(async () => {
    app.close()
    service.close()
    await fixture?.close()
    rmSync(dir, { recursive: true, force: true })
    delete process.env.PUBLIC_ORIGIN
    delete process.env.DIARY_BETA_INVITES
  })
  const base = 'http://127.0.0.1:' + app.address().port
  const password = 'test-password-only'
  async function post(endpoint, body, cookie = '', status = 200, source = origin) {
    const response = await fetch(base + '/api/' + endpoint, {
      method: 'POST',
      headers: { origin: source, cookie, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = await response.json()
    assert.equal(response.status, status, body.action + ' ' + (data.error ?? ''))
    return { ...data, cookie: response.headers.get('set-cookie') }
  }
  async function register(name) {
    const { user, cookie, recovery } = await post('account', {
      action: 'register',
      name,
      password,
      betaKey: betaKey(name),
    })
    assert.match(cookie, /HttpOnly; SameSite=Strict; Max-Age=2592000; Secure/)
    return { ...user, cookie: 'other=x; ' + cookie.split(';')[0], recovery }
  }
  const pair = async (u, action, fields = {}, status = 200) => {
    const result = await post('pair', { userId: u.id, room: u.room, action, ...fields }, u.cookie, status)
    if (result.linked) u.room = result.room
    return result
  }
  await post('account', { action: 'me' }, '', 403, 'https://elsewhere.example')
  await post('pair', { action: 'create', role: 0 }, '', 400)
  const a = await register('abc1'),
    b = await register('abc2'),
    c = await register('abc3')
  const ticket = { action: 'support', userId: a.id, message: '접속 문의' }
  await post('account', ticket, '', 400)
  await post('account', ticket, b.cookie, 400)
  await post('account', { ...ticket, message: 'x'.repeat(301) }, a.cookie, 400)
  for (let i = 0; i < 2; i++) assert.equal((await post('account', ticket, a.cookie)).tickets.length, 1)
  await post('account', { ...ticket, message: '두 번째 문의' }, a.cookie, 400)
  assert.deepEqual((await post('account', { action: 'support', userId: b.id }, b.cookie)).tickets, [])
  await pair(a, 'create', { role: 0 })
  const { invite } = await pair(a, 'sync')
  await pair(b, 'join', { code: invite })
  await pair(c, 'join', { code: invite }, 400)
  await pair(c, 'create', { role: 1 })
  const d = await register('abc4')
  await pair(d, 'join', { code: (await pair(c, 'sync')).invite })
  await pair(c, 'sync', { room: a.room, userId: a.id }, 401)
  const entry = {
    kind: '사진',
    text: 'one',
    time: '',
    id: 'abc',
    day: '2026.12.15',
    image: testWebp,
  }
  await pair(a, 'copyEntry', { entry })
  await pair(a, 'copyEntry', { entry }, 400)
  const { entries } = await pair(b, 'sync')
  assert.equal(entries.length, 1)
  const photo = (u) => fetch(base + entries[0].image, { headers: { cookie: u.cookie } }).then((r) => r.status)
  assert.equal(await photo(b), 200)
  assert.equal(await photo(c), 404)
  assert.equal(await photo(d), 404)
  assert.equal(await photo({ cookie: '' }), 404)
  await post('space', { action: 'getEntry', id: entries[0].id }, d.cookie, 403)
  await post('space', { action: 'getEntry', id: entries[0].id }, '', 401)
  const beforePrivate = await pair(b, 'sync')
  const request = { action: 'writePrivateEntry', entry, requestId: crypto.randomUUID() }
  const personal = await post('space', request, b.cookie)
  const sync = user => post('space', {action:'syncPrivate',userId:user.id},user.cookie)
  assert.equal((await sync(a)).entries.length,0)
  const privatePhoto = (await sync(b)).entries[0]
  assert.equal(privatePhoto.id,personal.id)
  await post('space',{action:'deletePrivate',entry:privatePhoto,userId:a.id,requestId:crypto.randomUUID()},a.cookie,409)
  assert.equal((await fetch(base+privatePhoto.image,{headers:{cookie:a.cookie}})).status,403)
  const changed = await pair(b, 'sync', { revision: beforePrivate.revision })
  assert.ok(changed.entries?.some((e) => e.id === personal.id))
  assert.equal((await post('space', request, b.cookie)).id, personal.id)
  await post('space', { ...request, entry: { ...entry, text: 'different' } }, b.cookie, 400)
  assert.equal((await pair(b, 'sync')).revision, changed.revision)
  assert.ok(!(await pair(a, 'sync')).entries.some((e) => e.id === personal.id))
  await pair(b, 'space', { space: { kind: 'publish', view: newHome() } })
  await pair(a, 'space', {
    requestId: crypto.randomUUID(),
    space: { kind: 'mail', gift: 0, text: 'old-mail' },
  })
  assert.equal((await pair(b, 'sync')).spaces.mail.length, 1)
  await post('space', { action: 'getEntry', id: personal.id }, a.cookie, 403)
  await pair(a, 'delete', { id: personal.id }, 400)
  assert.equal((await post('space', { action: 'getEntry', id: personal.id }, b.cookie)).entry.id, personal.id)
  await pair(b, 'copyEntry', { entry: { ...entry, id: 'mine', text: 'old-room' } })
  const owned = (await pair(a, 'sync')).entries.find((e) => e.text === 'old-room')
  const other = await post('account', { action: 'login', name: b.name, password })
  const second = { ...b, cookie: other.cookie.split(';')[0] }
  const added = await pair(b, 'write', {
    entry: { kind: '일기', day: '2026.12.19', time: '', text: 'temporary-version-check' },
  })
  const old = added.entries.find((row) => row.text === 'temporary-version-check')
  const updated = await pair(second, 'write', { id: old.id, entry: { ...old, text: 'second device' } })
  const latest = updated.entries.find((row) => row.id === old.id)
  await pair(b, 'delete', { id: old.id, entry: old }, 400)
  assert.equal((await pair(b, 'sync')).entries.find((row) => row.id === old.id).text, 'second device')
  await pair(b, 'delete', { id: old.id, entry: latest })
  const ws = new WebSocket(base.replace('http:', 'ws:') + '/api/live', {
    origin,
    headers: { cookie: second.cookie },
  })
  await once(ws, 'message')
  await pair(c, 'delete', { id: entries[0].id }, 400)
  const leave = { action: 'leave', userId: b.id, name: b.name, password, room: b.room }
  let verify
  if (fixture) {
    const { checkRestore } = await import('../server/checkRestore.mjs')
    const saved = await pair(b, 'write', {
      entry: { kind: '일기', day: '2026.12.19', time: '', text: 'remove-after-backup' },
    })
    const id = saved.entries.find((e) => e.text === 'remove-after-backup').id
    const settings = join(dir, 'content.json')
    writeFileSync(settings, JSON.stringify([{ version: 1, values: { 'wear.beret.price': 60 } }]))
    const dump = execFileSync(process.execPath, ['server/backup.mjs'], {
      encoding: 'utf8',
      windowsHide: true,
      env: { ...process.env, DATA_DIR: dir, DIARY_PG_CONFIG: '' },
    }).trim()
    await fixture.restore(dump, false)
    verify = () => checkRestore(dir, dirname(dump))
    const report = await verify()
    assert.equal(report.counts.space_mail, 1)
    assert.ok(report.counts.entries >= 3)
    assert.deepEqual(report.differences, [])
    const savedContent = join(dirname(dump), 'content.json')
    assert.deepEqual(readFileSync(savedContent), readFileSync(settings))
    rmSync(savedContent)
    assert.deepEqual((await verify()).differences, ['content'])
    await pair(b, 'delete', { id })
    assert.ok((await verify()).differences.includes('entries'))
  }
  await post('account', { ...leave, password: 'wrong-password' }, b.cookie, 400)
  assert.equal(await photo(second), 200)
  const closed = once(ws, 'close')
  await post('account', leave, b.cookie)
  const solo = await post('account',{action:'login',name:b.name,password})
  assert.equal((await sync({...b,cookie:solo.cookie.split(';')[0]})).entries[0].id,personal.id)
  if (verify) {
    const { differences } = await verify()
    for (const name of ['accounts', 'rooms', 'entries']) assert.ok(differences.includes(name))
    console.log('restore comparison blocked stale membership and deleted journal')
  }
  await pair(second, 'sync', {}, 401)
  await pair(second, 'delete', { id: owned.id }, 401)
  assert.equal(await photo(second), 404)
  assert.equal((await closed)[0], 4001)
  await pair(b, 'sync', {}, 401)
  const again = await post('account', { action: 'login', name: b.name, password })
  b.cookie = again.cookie.split(';')[0]
  b.room = again.user.room
  assert.equal(b.room, null)
  const mine = async () => (await post('space', { action: 'listEntries' }, b.cookie)).entries.map((e) => e.id)
  assert.deepEqual(await mine(), [personal.id])
  await post('space', { action: 'getEntry', id: owned.id }, b.cookie, 403)
  assert.equal((await post('space', { action: 'getEntry', id: owned.id }, a.cookie)).entry.text, 'old-room')
  await pair(b, 'create', { role: 1 })
  const next = await register('abc5')
  await pair(next, 'join', { code: (await pair(b, 'sync')).invite })
  assert.equal(await photo(next), 404)
  assert.deepEqual((await pair(next, 'sync')).spaces.mail, [])
  assert.deepEqual((await pair(b, 'sync')).spaces.mail, [])
  assert.deepEqual((await pair(next, 'sync')).entries, [])
  await post('space', { action: 'getEntry', id: owned.id }, next.cookie, 403)
  assert.deepEqual(await mine(), [personal.id])
  assert.equal(await photo(b), 404)
  assert.deepEqual(
    (await pair(b, 'sync')).entries.map((e) => e.id),
    [personal.id],
  )
  assert.equal((await pair(a, 'sync')).departed, true)
  assert.equal(await photo(a), 200)
  const recover = { action: 'recover', name: a.name, code: a.recovery, password: password + 'new' }
  await post('account', recover)
  await post('account', recover, '', 400)
  await pair(a, 'sync', {}, 401)
  assert.equal(await photo(a), 404)
})
