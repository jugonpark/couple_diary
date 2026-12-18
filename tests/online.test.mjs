import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { createPairService } from '../server/pair.ts'

test('public origin, account ownership, photo isolation, recovery and leaving', async (t) => {
  const origin = 'https://diary.example'
  process.env.PUBLIC_ORIGIN = origin
  const service = createPairService(':memory:')
  const app = createServer((req, res) => service.handle(req, res, () => res.writeHead(404).end()))
  app.listen(0, '127.0.0.1')
  await once(app, 'listening')
  t.after(() => {
    app.close()
    service.close()
    delete process.env.PUBLIC_ORIGIN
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
    const { user, cookie, recovery } = await post('account', { action: 'register', name, password })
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
  await pair(a, 'create', { role: 0 })
  const { invite } = await pair(a, 'sync')
  await pair(b, 'join', { code: invite })
  await pair(c, 'join', { code: invite }, 400)
  await pair(c, 'create', { role: 1 })
  await pair(c, 'sync', { room: a.room, userId: a.id }, 401)
  const entry = {
    kind: '사진',
    text: 'one',
    time: '',
    id: 'abc',
    day: '2026.12.15',
    image: 'data:image/webp;base64,UklGRg==',
  }
  await pair(a, 'copyEntry', { entry })
  await pair(a, 'copyEntry', { entry }, 400)
  const { entries } = await pair(b, 'sync')
  assert.equal(entries.length, 1)
  const photo = (u) => fetch(base + entries[0].image, { headers: { cookie: u.cookie } }).then((r) => r.status)
  assert.equal(await photo(b), 200)
  assert.equal(await photo(c), 404)
  await pair(c, 'delete', { id: entries[0].id }, 400)
  const leave = { action: 'leave', userId: b.id, name: b.name, password, room: b.room }
  await post('account', { ...leave, password: 'wrong-password' }, b.cookie, 400)
  await post('account', leave, b.cookie)
  await pair(b, 'sync', {}, 401)
  const again = await post('account', { action: 'login', name: b.name, password })
  b.cookie = again.cookie.split(';')[0]
  b.room = again.user.room
  assert.equal(b.room, null)
  await pair(b, 'create', { role: 1 })
  assert.equal(await photo(b), 404)
  assert.equal((await pair(b, 'sync')).entries.length, 0)
  assert.equal((await pair(a, 'sync')).departed, true)
  assert.equal(await photo(a), 200)
  const recover = { action: 'recover', name: a.name, code: a.recovery, password: password + 'new' }
  await post('account', recover)
  await post('account', recover, '', 400)
  await pair(a, 'sync', {}, 401)
  assert.equal(await photo(a), 404)
})
