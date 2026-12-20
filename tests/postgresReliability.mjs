import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { Postgres } from '../server/database/postgres.ts'
import { postgresOnline } from './postgresOnline.mjs'

async function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), 'diary-reliability-'))
  const fixture = await postgresOnline(dir)
  const db = new Postgres(JSON.parse(readFileSync(join(dir, 'postgres.json'), 'utf8')))
  t.after(async () => {
    db.close()
    await fixture.close()
    rmSync(dir, { recursive: true, force: true })
  })
  return { db, dir }
}

test('idle expiry reconnects automatically and prepared calls still work', async (t) => {
  const { db } = await setup(t)
  const pid = db.prepare('SELECT pg_backend_pid() AS pid')
  const first = pid.get().pid
  db.exec("SET idle_session_timeout='300ms'")
  await wait(1200)
  assert.notEqual(pid.get().pid, first)
  assert.equal(db.prepare('SELECT 1 AS ok').get().ok, 1)
})

test('lost transaction cannot continue on another connection or silently commit', async (t) => {
  const { db } = await setup(t)
  db.exec('BEGIN IMMEDIATE')
  db.exec("SET LOCAL idle_in_transaction_session_timeout='300ms'")
  assert.equal(db.isTransaction, true)
  const insert = db.prepare('INSERT INTO save_receipts VALUES(?,?)')
  insert.run('before', 'before')
  await wait(1200)
  assert.throws(() => insert.run('after', 'after'))
  assert.throws(() => db.exec('COMMIT'))
  db.exec('ROLLBACK')
  assert.equal(db.isTransaction, false)
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM save_receipts').get().n, 0)
  db.exec('BEGIN IMMEDIATE')
  insert.run('next', 'next')
  db.exec('COMMIT')
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM save_receipts').get().n, 1)
})

test('backup rejects missing and empty photos, publishes only verified referenced files', async (t) => {
  const { db, dir } = await setup(t)
  const run = () =>
    spawnSync(process.execPath, ['server/backup.mjs'], {
      windowsHide: true,
      encoding: 'utf8',
      env: { ...process.env, DATA_DIR: dir, DIARY_PG_CONFIG: '' },
    })
  const insert = db.prepare("INSERT INTO entries(id,kind,image) VALUES(?,'사진',?)")
  insert.run('first', 'file:required.webp')
  insert.run('second', 'file:required.webp')
  const missing = run()
  assert.notEqual(missing.status, 0)
  assert.match(missing.stderr, /사진/)
  const uploads = join(dir, 'uploads')
  mkdirSync(uploads)
  assert.notEqual(run().status, 0)
  writeFileSync(join(uploads, 'required.webp'), '')
  assert.notEqual(run().status, 0)
  assert.deepEqual(readdirSync(join(dir, 'backups')), [])
  const bytes = Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA', 'base64')
  writeFileSync(join(uploads, 'required.webp'), bytes)
  writeFileSync(join(uploads, 'unreferenced.webp'), bytes)
  const ok = run()
  assert.equal(ok.status, 0, ok.stderr)
  const file = ok.stdout.trim()
  assert.ok(readFileSync(file).length > 0)
  const copied = join(dirname(file), 'uploads')
  assert.deepEqual(readdirSync(copied), ['required.webp'])
  assert.deepEqual(readFileSync(join(copied, 'required.webp')), bytes)
  insert.run('unsafe', 'file:../required.webp')
  assert.notEqual(run().status, 0)
  assert.deepEqual(readdirSync(join(dir, 'backups')), [dirname(file).split(/[\\/]/).pop()])
})
