import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, appendFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import pg from 'pg'
import { Postgres, databaseConfig } from '../server/database/postgres.ts'

test('local PostgreSQL starts on demand and preserves data across a second stop', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'diary-start-'))
  const run = (name, ...args) =>
    spawnSync(join(process.env.PG_BIN || 'C:/Program Files/PostgreSQL/18/bin', name), args, {
      cwd: dir,
      windowsHide: true,
      encoding: 'utf8',
      timeout: 120000,
      stdio: name === 'pg_ctl' ? 'ignore' : 'pipe',
    })
  const ctl = (action) => run('pg_ctl', action, '-D', 'pg18', '-w', '-l', 'pg18.log')
  const probe = createServer()
  await new Promise((resolve) => probe.listen(0, '127.0.0.1', resolve))
  const config = {
    host: '127.0.0.1',
    port: probe.address().port,
    database: 'postgres',
    user: 'test_owner',
    password: randomUUID(),
  }
  await new Promise((resolve) => probe.close(resolve))
  let db
  try {
    writeFileSync(join(dir, 'password'), config.password)
    const init = run(
      'initdb',
      '-D',
      'pg18',
      '-U',
      config.user,
      '-A',
      'scram-sha-256',
      '--pwfile=password',
      '--no-locale',
      '-E',
      'UTF8',
    )
    assert.equal(init.status, 0, init.stderr)
    appendFileSync(
      join(dir, 'pg18', 'postgresql.conf'),
      "\nlisten_addresses='127.0.0.1'\nport=" + config.port + '\n',
    )
    const file = join(dir, 'postgres.json')
    writeFileSync(file, JSON.stringify(config))
    assert.equal(ctl('start').status, 0)
    const setup = new pg.Client(config)
    await setup.connect()
    try {
      await setup.query("CREATE TABLE rooms(id text); INSERT INTO rooms VALUES ('original')")
    } finally {
      await setup.end()
    }
    assert.equal(ctl('stop').status, 0)
    process.env.DIARY_PG_CONFIG = file
    assert.throws(() => new Postgres(databaseConfig(dir)))
    assert.equal(ctl('status').status, 3)
    delete process.env.DIARY_PG_CONFIG
    db = new Postgres(databaseConfig(dir))
    const read = db.prepare('SELECT id FROM rooms ORDER BY id')
    assert.deepEqual(read.all(), [{ id: 'original' }])
    db.prepare("INSERT INTO rooms VALUES ('saved')").run()
    assert.equal(ctl('stop').status, 0)
    await wait(500)
    assert.deepEqual(read.all(), [{ id: 'original' }, { id: 'saved' }])
  } finally {
    db?.close()
    if (ctl('status').status === 0) assert.equal(ctl('stop').status, 0)
    if (ctl('status').status === 3) rmSync(dir, { recursive: true, force: true })
  }
})
