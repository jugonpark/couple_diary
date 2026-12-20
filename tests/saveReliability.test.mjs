import { image as testWebp } from './betaFixtures.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, rmSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createPairService } from '../server/pair.ts'
import { newHome } from '../src/home/home.ts'

const entry = { day: '2026.12.18', kind: '일기', time: '', text: '오늘의 기록' }
const image = testWebp
function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), 'diary-save-'))
  const file = join(dir, 'pair.sqlite')
  let app = createPairService(file)
  const db = new DatabaseSync(file)
  t.after(() => {
    app.close()
    db.close()
    rmSync(dir, { recursive: true, force: true })
  })
  const send = (data) => app.execute(structuredClone(data))
  const token = send({ action: 'create', role: 0 }).token
  const other = send({ action: 'join', code: send({ action: 'sync', token }).invite }).token
  send({ action: 'space', token: other, space: { kind: 'publish', view: newHome() } })
  return {
    db,
    token,
    other,
    send,
    images: () => readdirSync(join(dir, 'uploads')),
    restart() {
      app.close()
      app = createPairService(file)
    },
  }
}

test('one mail per request after restart, distinct sends and mismatched payloads', (t) => {
  const { db, token, send, restart } = setup(t)
  const data = {
    action: 'space',
    token,
    requestId: randomUUID(),
    space: { kind: 'mail', text: '안녕', gift: 1 },
  }
  send(data)
  const before = db.prepare('SELECT * FROM space_news').all()
  restart()
  send(data)
  assert.equal(db.prepare('SELECT count(*) n FROM space_mail').get().n, 1)
  assert.deepEqual(db.prepare('SELECT * FROM space_news').all(), before)
  assert.throws(() => send({ ...data, space: { ...data.space, gift: 2 } }))
  send({ ...data, requestId: randomUUID() })
  assert.equal(db.prepare('SELECT count(*) n FROM space_mail').get().n, 2)
  db.exec("CREATE TRIGGER fail_news BEFORE INSERT ON space_news BEGIN SELECT RAISE(ABORT,'news failed'); END")
  const retry = { ...data, requestId: randomUUID() }
  assert.throws(() => send(retry))
  assert.equal(db.prepare('SELECT count(*) n FROM space_mail').get().n, 2)
  db.exec('DROP TRIGGER fail_news')
  send(retry)
  assert.equal(db.prepare('SELECT count(*) n FROM space_mail').get().n, 3)
})

test('retry preserves revision, room and author boundaries, stale edit never overwrites', (t) => {
  const { token, other, send } = setup(t)
  const data = { action: 'write', entry, token, requestId: randomUUID() }
  const first = send(data)
  assert.equal(send(data).revision, first.revision)
  assert.throws(() => send({ ...data, token: other }))
  const third = send({ action: 'create', role: 0 }).token
  assert.throws(() => send({ ...data, token: third }))
  const saved = first.entries[0]
  const edit = { ...data, requestId: randomUUID(), id: saved.id, entry: { ...saved, text: '기기 A' } }
  send(edit)
  assert.equal(send(edit).entries[0].version, 1)
  assert.throws(() => send({ ...edit, requestId: randomUUID(), entry: { ...saved, text: '기기 B' } }), /수정/)
  assert.equal(send({ token, action: 'sync' }).entries[0].text, '기기 A')
})

test('failed photo insert rolls back receipt and only removes the new file', (t) => {
  const { db, token, send, images } = setup(t)
  const data = { action: 'write', entry: { ...entry, kind: '사진', image }, token, requestId: randomUUID() }
  send(data)
  const before = images()
  assert.equal(before.length, 1)
  db.exec("CREATE TRIGGER fail_photo BEFORE INSERT ON entries BEGIN SELECT RAISE(ABORT,'photo failed'); END")
  const retry = { ...data, requestId: randomUUID() }
  assert.throws(() => send(retry))
  assert.deepEqual(images(), before)
  db.exec('DROP TRIGGER fail_photo')
  send(retry)
  assert.equal(send(retry).entries.length, 2)
  assert.equal(images().length, 2)
})
