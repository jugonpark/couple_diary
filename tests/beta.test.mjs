import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { mkdtempSync, rmSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createPairService } from '../server/pair.ts'
import { createPhotoStorage } from '../server/database/photoStorage.ts'
import { betaKey, invites, image } from './betaFixtures.mjs'

const origin = 'https://diary.example'
async function setup(t, allowed) {
  const dir = mkdtempSync(join(tmpdir(), 'diary-beta-'))
  process.env.PUBLIC_ORIGIN = origin
  if (allowed) process.env.DIARY_BETA_INVITES = invites('tester')
  else delete process.env.DIARY_BETA_INVITES
  process.env.DIARY_PHOTO_BUDGET_BYTES = '42'
  const fixture = process.env.DIARY_TEST_OWNER
    ? await (await import('./postgresOnline.mjs')).postgresOnline(dir)
    : null
  const postgres = fixture && JSON.parse(readFileSync(join(dir, 'postgres.json'), 'utf8'))
  const service = createPairService(join(dir, 'pair.sqlite'), { postgres })
  const app = createServer((req, res) => service.handle(req, res, () => res.writeHead(404).end()))
  app.listen(0, '127.0.0.1')
  await once(app, 'listening')
  t.after(async () => {
    app.close()
    service.close()
    await fixture?.close()
    rmSync(dir, { recursive: true, force: true })
    for (const k of ['PUBLIC_ORIGIN', 'DIARY_BETA_INVITES', 'DIARY_PHOTO_BUDGET_BYTES']) delete process.env[k]
  })
  async function post(body, cookie = '', path = 'account') {
    const r = await fetch('http://127.0.0.1:' + app.address().port + '/api/' + path, {
      method: 'POST',
      headers: { origin, cookie, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    return { status: r.status, data: await r.json(), cookie: r.headers.get('set-cookie')?.split(';')[0] }
  }
  return { post, dir }
}
const registration = {
  action: 'register',
  name: 'tester',
  password: 'local-test-231!',
  betaKey: betaKey('tester'),
}
test('solo account sync: session binding, retry, version conflict, private photo and deletion', async t => {
  const { post, dir } = await setup(t,true)
  const first = await post(registration)
  const second = await post({...registration,action:'login'})
  const userId = first.data.user.id
  const send = (body,cookie=first.cookie) => post({userId,...body},cookie,'space')
  const list = {action:'syncPrivate'}
  assert.equal((await send({...list,userId:'other'})).status,401)
  const initial = await send(list,second.cookie)
  assert.deepEqual(initial.data.entries,[])
  const entry = {day:'2026.12.20',text:'private',time:'',kind:'사진',image}
  const create = {action:'createPrivate',entry,requestId:crypto.randomUUID()}
  assert.equal((await send({...create,userId:'other'})).status,401)
  assert.equal((await send(create)).status,200)
  assert.equal((await send(create)).status,200)
  const saved = (await send({...list,cursor:initial.data.cursor},second.cookie)).data
  assert.equal(saved.entries.length,1)
  const photo = saved.entries[0]
  assert.equal(photo.image,'/api/photo/'+photo.id)
  assert.equal(photo.visibility,'private')
  assert.equal((await send({...list,cursor:saved.cursor})).data.entries,undefined)
  const edit = {action:'updatePrivate',entry:{...photo,text:'new'},requestId:crypto.randomUUID()}
  assert.equal((await send(edit,second.cookie)).status,200)
  assert.equal((await send(edit,second.cookie)).status,200)
  assert.equal((await send({...edit,requestId:crypto.randomUUID()})).status,409)
  const remove = {action:'deletePrivate',entry:photo,requestId:crypto.randomUUID()}
  assert.equal((await send(remove)).status,409)
  const changed = (await send({...list,cursor:saved.cursor})).data.entries[0]
  assert.equal(changed.version,1)
  assert.equal(changed.text,'new')
  assert.equal(changed.image,photo.image)
  remove.entry = changed
  assert.equal((await send(remove)).status,200)
  assert.equal((await send(remove)).status,200)
  assert.deepEqual((await send(list,second.cookie)).data.entries,[])
  assert.deepEqual(readdirSync(join(dir,'uploads')),[])
  assert.equal((await send(create)).status,409)
})
test('public registration defaults closed without a configured invitation', async (t) => {
  const { post } = await setup(t, false)
  assert.equal((await post(registration)).status, 403)
})
test('beta invitations bind to one login, existing logins survive restrictions', async (t) => {
  const { post } = await setup(t, true)
  for (const fields of [
    { name: 'outsider' },
    { betaKey: '' },
    { betaKey: 'bad', code: registration.betaKey },
  ]) {
    const r = await post({ ...registration, ...fields })
    assert.equal(r.status, 403)
    assert.ok(!r.cookie)
  }
  const user = await post({ ...registration, name: 'TESTER' })
  assert.equal(user.status, 200)
  assert.equal((await post(registration)).status, 400)
  delete process.env.DIARY_BETA_INVITES
  const login = await post({ action: 'login', name: 'tester', password: registration.password })
  assert.equal(login.status, 200)
})
test('concurrent private uploads share the final slot without losing the winning photo', async (t) => {
  const { post, dir } = await setup(t, true)
  const user = await post(registration)
  const body = {
    action: 'writePrivateEntry',
    entry: { kind: '사진', day: '2026.12.19', time: '', text: 'test', image },
  }
  const send = () => post(body, user.cookie, 'space')
  const result = await Promise.all([send(), send()])
  assert.deepEqual(result.map((r) => r.status).sort(), [200, 413])
  assert.match(result.find((r) => r.status === 413).data.error, /공간/)
  const files = readdirSync(join(dir, 'uploads'))
  assert.equal(files.length, 1)
  assert.equal(readFileSync(join(dir, 'uploads', files[0])).toString('base64'), image.split(',')[1])
  assert.equal((await post({ action: 'listEntries' }, user.cookie, 'space')).data.entries.length, 1)
})
test('photo boundaries, malformed data, restart and deletion accounting', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'diary-quota-'))
  t.after(() => {
    delete process.env.DIARY_PHOTO_BUDGET_BYTES
    rmSync(dir, { recursive: true, force: true })
  })
  process.env.DIARY_PHOTO_BUDGET_BYTES = '84'
  const open = () => createPhotoStorage(':memory:', dir)
  const p = open()
  for (const bad of [
    'file:other.webp',
    'data:image/webp;base64,UklGRg==',
    image + 'AAA=',
    'https://example.org',
    image + 'a'.repeat(240000),
  ])
    assert.throws(() => p.save(bad))
  const a = p.save(image),
    b = p.save(image)
  const again = open()
  assert.throws(() => again.save(image))
  again.remove(a)
  again.save(image)
  assert.equal(again.read(b).length, 42)
})

test('WebP payloads immediately below, at and beyond the data URL ceiling', () => {
  const storage = createPhotoStorage(':memory:')
  const padded = (size) => {
    const data = Buffer.alloc(size)
    Buffer.from(image.split(',')[1], 'base64').copy(data)
    data.writeUInt32LE(size - 8, 4)
    data.write('EXIF', 42)
    data.writeUInt32LE(size - 50, 46)
    return 'data:image/webp;base64,' + data.toString('base64')
  }
  for (const size of [179980, 179982]) assert.equal(storage.read(storage.save(padded(size))).length, size)
  assert.throws(() => storage.save(padded(179984)), { status: 413 })
})

test('shared writes and copies use one quota, while a duplicate consumes nothing', (t) => {
  process.env.DIARY_PHOTO_BUDGET_BYTES = '42'
  const service = createPairService(':memory:')
  t.after(() => {
    service.close()
    delete process.env.DIARY_PHOTO_BUDGET_BYTES
  })
  const { token } = service.execute({ action: 'create', role: 0 })
  const sync = () => service.execute({ action: 'sync', token })
  service.execute({ action: 'join', code: sync().invite })
  const entry = { kind: '사진', day: '2026.12.19', time: '', text: 'photo', image, id: 'local' }
  const save = { action: 'write', token, entry, requestId: crypto.randomUUID() }
  service.execute(save)
  service.execute(save)
  const copy = { action: 'copyEntry', token, entry, requestId: crypto.randomUUID() }
  assert.throws(() => service.execute(copy), { status: 413 })
  const original = sync().entries
  assert.equal(original.length, 1)
  service.execute({ action: 'delete', token, id: original[0].id })
  service.execute(copy)
  assert.equal(sync().entries[0].image, image)
})
