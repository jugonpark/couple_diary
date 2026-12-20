import assert from 'node:assert/strict'
import { createPairService } from '../server/pair.ts'
import { postgresOnline } from './postgresOnline.mjs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { readFileSync, mkdtempSync, rmSync } from 'node:fs'
import pg from 'pg'
import { randomUUID } from 'node:crypto'
import { newHome } from '../src/home/home.ts'

const dir = process.env.DIARY_TEST_OWNER ? mkdtempSync(join(tmpdir(), 'diary-pg-')) : null
const fixture = dir ? await postgresOnline(dir) : null
const config = JSON.parse(
  readFileSync(dir ? join(dir, 'postgres.json') : process.env.DIARY_TEST_CONFIG, 'utf8'),
)
if (dir) assert.match(config.database, /^diary_e2e_[a-f0-9]{16}$/)
else assert.equal(config.database, 'diary_test')
const db = new pg.Client(config)
try {
  await db.connect()
  const before = await db.query('SELECT count(*) FROM rooms')
  const app = createPairService(':memory:', { postgres: config })
  try {
    const a = app.execute({ action: 'create', role: 0 }).token
    const code = app.execute({ action: 'sync', token: a }).invite
    const b = app.execute({ action: 'join', code }).token
    const write = {
      action: 'write',
      requestId: randomUUID(),
      token: a,
      entry: { kind: '일기', text: '이전 확인 🌿', day: '2026.12.18', time: '' },
    }
    const first = app.execute(write)
    assert.equal(app.execute(write).revision, first.revision)
    assert.equal(first.entries.length, 1)
    assert.equal(app.execute({ action: 'sync', token: b }).entries[0].text, '이전 확인 🌿')
    const saved = first.entries[0]
    const edit = { ...write, requestId: randomUUID(), id: saved.id, entry: { ...saved, text: '기기 A' } }
    assert.equal(app.execute(edit).entries[0].version, 1)
    assert.equal(app.execute(edit).entries[0].version, 1)
    assert.throws(
      () => app.execute({ ...edit, requestId: randomUUID(), entry: { ...saved, text: '기기 B' } }),
      /수정/,
    )
    assert.equal(app.execute({ action: 'sync', token: a }).entries[0].text, '기기 A')
    app.execute({ action: 'space', token: b, space: { kind: 'publish', view: newHome() } })
    const mail = {
      action: 'space',
      token: a,
      requestId: randomUUID(),
      space: { kind: 'mail', gift: 0, text: '오늘도 안녕' },
    }
    app.execute(mail)
    app.execute(mail)
    assert.equal(app.execute({ action: 'sync', token: b }).spaces.mail.length, 1)
    assert.throws(() => app.execute({ ...mail, space: { ...mail.space, gift: 1 } }))
    app.execute({ ...mail, requestId: randomUUID() })
    assert.equal(app.execute({ action: 'sync', token: b }).spaces.mail.length, 2)
    assert.equal(
      Number((await db.query('SELECT count(*) FROM rooms')).rows[0].count),
      Number(before.rows[0].count) + 1,
    )
  } finally {
    app.close()
  }
} finally {
  await db.end()
  await fixture?.close()
  if (dir) rmSync(dir, { recursive: true, force: true })
}
