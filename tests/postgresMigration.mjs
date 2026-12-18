import { image as testWebp } from './betaFixtures.mjs'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
import { createPairService } from '../server/pair.ts'
import pg from 'pg'

const admin = JSON.parse(readFileSync(process.env.DIARY_TEST_OWNER, 'utf8'))
const app = JSON.parse(readFileSync(process.env.DIARY_TEST_CONFIG, 'utf8'))
assert.equal(admin.database, 'diary_test')
assert.equal(app.database, 'diary_test')
assert.equal(admin.host, '127.0.0.1')
assert.equal(app.host, admin.host)
assert.equal(app.port, admin.port)
const path = mkdtempSync(join(tmpdir(), 'diary-migrate-'))
const owner = join(path, 'owner.json')
const control = new pg.Client(admin)
await control.connect()
const database = 'diary_migration_' + randomBytes(8).toString('hex')
const config = { ...app, database }
await control.query('CREATE DATABASE ' + database)
writeFileSync(owner, JSON.stringify({ ...admin, database }), { mode: 0o600 })
const file = join(path, 'pair.sqlite')
let service = createPairService(file)
try {
  const token = service.execute({ action: 'create', role: 0 }).token
  const code = service.execute({ action: 'sync', token }).invite
  const other = service.execute({ action: 'join', code }).token
  const entry = { day: '2026.12.18', time: '', text: '함께한 날 🌷', kind: '일기' }
  service.execute({ action: 'write', token, entry })
  service.execute({
    action: 'write',
    token,
    entry: { ...entry, kind: '사진', image: testWebp },
  })
  const original = service.execute({ action: 'sync', token: other })
  service.close()
  service = null
  const sqlite = new DatabaseSync(file)
  sqlite.exec(
    "INSERT INTO sessions VALUES('test','test',123); INSERT INTO space_mail SELECT 77,id,1,1800000000000,'편지',0 FROM rooms",
  )
  sqlite.close()
  execFileSync(process.execPath, ['server/migratePostgres.mjs', file, owner, config.user], {
    stdio: 'inherit',
  })
  service = createPairService(file, { postgres: config })
  const result = service.execute({ action: 'sync', token: other })
  assert.deepEqual(result.entries, structuredClone(original.entries))
  assert.deepEqual(result.profiles, structuredClone(original.profiles))
  const client = new pg.Client(config)
  await client.connect()
  try {
    assert.equal((await client.query('SELECT * FROM sessions')).rowCount, 0)
    const inserted = await client.query(
      "INSERT INTO space_mail(room,recipient,sent,text,gift) SELECT id,1,1800000000001,'다음',0 FROM rooms RETURNING id",
    )
    assert.equal(inserted.rows[0].id, '78')
  } finally {
    await client.end()
  }
  console.log('migration: tokens, profiles, photo, text, ordering, session exclusion and identity passed')
} finally {
  service?.close()
  await control.query('DROP DATABASE ' + database + ' WITH (FORCE)')
  await control.end()
  rmSync(path, { recursive: true, force: true })
}
